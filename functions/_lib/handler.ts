// Core of POST /api/recipes/generate, dependency-injectable for integration tests.
// Pipeline: size/JSON/schema checks -> sanitise -> context -> optional Turnstile -> quota reserve ->
// failover chain -> commit (keep reservation) on success / refund on failure. Typed errors only.
import { runChain } from './chain';
import { generateRequestSchema, buildContext, type GenerateResponse, type Context, type Recipe } from './engine';
import { apiError, corsHeaders, json, log, newRequestId } from './http';
import { buildProviders } from './providers';
import { ensureDevice, deviceCookie, signDevice, ipHash, burstGate, libraryBurstGate, ipBurstGate, quotaInfo, reserve, utcDayKey } from './quota';
import { finalOrder, spreadFamilies, serveSeed, closestLibrary, dishNameLibrary, haveSet, looksLikeDishName, multiLibrary, intakeLibrary, loadClosestDishes, loadLibraryDish, loadLibraryIndex, matchLibrary, thinLibrary, libraryHasMore } from './library';
import { fitsPrefs, type LibraryIndexEntry } from '../../src/contract/library';
import { customNameOk, sanitizeRequest } from './sanitize';
import { ProviderHealth } from './state';
import { t } from '../../src/lib/strings';
import { getById, resolveInput, WEAK_IDS } from '../../src/lib/ingredients/taxonomy';
import type { AiProvider, Env } from './types';
import { haramHit } from './enrich';

const MAX_BODY = 16 * 1024;

export interface HandleDeps {
  providers?: AiProvider[];
  health?: ProviderHealth;
  budgets?: { perProviderMs: number; overallMs: number };
  maxAttempts?: number;
  now?: () => number;
  /** Test hook: replaces the static (ASSETS) library index. */
  libraryIndex?: LibraryIndexEntry[];
  /** Test hook: library dish records by id, replacing KV/ASSETS dish reads. */
  libraryDishes?: Record<string, unknown>;
}

// 'ok' valid token; 'fail' missing/invalid token; 'unavailable' siteverify itself unreachable (Cloudflare outage).
async function verifyTurnstile(env: Env, request: Request): Promise<'ok' | 'fail' | 'unavailable'> {
  const token = request.headers.get('x-turnstile-token');
  if (!token || token.length > 2048) return 'fail';
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET!, response: token });
    const ip = request.headers.get('cf-connecting-ip');
    if (ip) body.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(5_000) });
    const out = (await res.json()) as { success?: boolean };
    return out.success === true ? 'ok' : 'fail';
  } catch {
    return 'unavailable';
  }
}

// Daily challenge-failure counter (KV, 3-day TTL, read via CF API; no user data) so false positives are visible.
// Auditor R2 (2026-12-04): a stranger could burn the whole free KV write budget with ~500 rejected requests, because every
// rejected request bumped a counter and the client-supplied x-turnstile-diag created a fresh key per distinct suffix. Now:
// the counter lives in isolate memory and is flushed at most once per 10 minutes (one write per kind per flush), and the
// diag value is bucketed into a fixed, small set of kinds. An isolate that recycles loses the unflushed counts: a slight
// undercount, which is the right trade for a diagnostic counter nobody bills against.
const CHAL_FLUSH_MS = 10 * 60_000;
const chalPending = new Map<string, number>();
let chalLastFlush = 0;
/** Fixed bucket for the client's Turnstile error code: unknown values all collapse into «other», so a caller can never
 *  invent new keys. Turnstile codes are 110xxx / 300xxx / 600xxx, plus the words the client reports itself. */
const DIAG_WORDS = new Set(['timeout', 'render', 'unavailable', 'invalid', 'expired']);
export function diagBucket(diag: string): string {
  const d = diag.replace(/[^0-9A-Za-z_-]/g, '').slice(0, 16).toLowerCase();
  if (!d) return 'none';
  if (DIAG_WORDS.has(d)) return d;
  if (/^110\d{3}$/.test(d)) return '110xxx';
  if (/^300\d{3}$/.test(d)) return '300xxx';
  if (/^600\d{3}$/.test(d)) return '600xxx';
  return 'other';
}
async function bumpChallengeFailure(env: Env, ts: number, kind: string): Promise<void> {
  try {
    const k = kind.startsWith('code-') ? `code-${diagBucket(kind.slice(5))}` : kind;
    chalPending.set(k, (chalPending.get(k) ?? 0) + 1);
    if (ts - chalLastFlush < CHAL_FLUSH_MS) return;
    chalLastFlush = ts;
    const day = new Date(ts + 2 * 3600_000).toISOString().slice(0, 10);
    const entries = [...chalPending.entries()];
    chalPending.clear();
    for (const [kind2, n] of entries) {
      const key = `m:chal:${kind2}:${day}`;
      const cur = Number(await (globalThis as any).__wrapKV(env.QUOTA_KV)?.get(key)) || 0;
      await (globalThis as any).__wrapKV(env.QUOTA_KV)?.put(key, String(cur + n), { expirationTtl: 3 * 86400 });
    }
  } catch {
    /* metric must never break the response */
  }
}


// Real KV write counter (free KV allows 1,000 writes/day): every put through the wrapped namespace is counted in
// isolate memory and flushed to m:kvw:<cairo-day> once per 20 writes (so the counter costs about 5% extra writes).
// An isolate that is recycled can lose up to 19 counts: treat the figure as a slight undercount.
let kvwPending = 0;
function countKvWrites(env: Env, ts: number): Env {
  const kv = (globalThis as any).__wrapKV(env.QUOTA_KV);
  if (!kv) return env;
  const key = `m:kvw:${new Date(ts + 2 * 3600_000).toISOString().slice(0, 10)}`;
  return {
    ...env,
    QUOTA_KV: {
      __kvwrapped: true,
      get: (k: string) => kv.get(k),
      delete: (k: string) => kv.delete(k),
      put: async (k: string, v: string, o?: { expirationTtl?: number }) => {
        kvwPending += 1;
        if (kvwPending >= 20 && k !== key) {
          const add = kvwPending + 1; kvwPending = 0;
          try { await kv.put(key, String((Number(await kv.get(key)) || 0) + add), { expirationTtl: 3 * 86400 }); } catch { /* metric only */ }
        }
        return kv.put(k, v, o);
      },
    },
  } as unknown as Env;
}

export async function handleGenerate(request: Request, rawEnv: Env, deps: HandleDeps = {}): Promise<Response> {
  const requestId = newRequestId();
  const now = deps.now ?? Date.now;
  const env = countKvWrites(rawEnv, now());
  const started = now();
  const device = await ensureDevice(request, env);
  const headers: Record<string, string> = {
    ...corsHeaders(env, request),
    ...(device.isNew ? { 'set-cookie': deviceCookie(device, env, await signDevice(device.id, env)) } : {}),
  };
  const fail = (code: Parameters<typeof apiError>[0], status: number, extra: Parameters<typeof apiError>[3] = {}) => {
    log('generate', { requestId, outcome: code, ms: now() - started });
    return apiError(code, requestId, status, { ...extra, headers });
  };

  const len = Number(request.headers.get('content-length')) || 0;
  if (len > MAX_BODY) return fail('INVALID_REQUEST', 400, { hint: t.api.invalidHint });
  const ctype = request.headers.get('content-type') ?? '';
  if (!ctype.toLowerCase().includes('application/json')) return fail('INVALID_REQUEST', 415, { hint: t.api.invalidHint });
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return fail('INVALID_REQUEST', 400, { hint: t.api.invalidHint });
  }
  const parsed = generateRequestSchema.safeParse(raw);
  if (!parsed.success) return fail('INVALID_REQUEST', 400, { hint: t.api.invalidHint });
  const clean = sanitizeRequest(parsed.data);
  const dishMode = clean.mode === 'dish';
  /** preferences the library had to widen away from to find dishes (R4); reported back so the screen can say so. */
  let prefsDropped: string[] = [];
  const invent = clean.mode === 'invent' || dishMode; // both skip the library and ask the provider for exactly one dish
  if (clean.mode === 'invent' && env.INVENT_ENABLED !== '1') return fail('AI_UNAVAILABLE', 503, { hint: t.api.retryHint });
  // Dish-by-name AI (main 2026-12-03 9:25, default OFF): a name that carries a haram term never reaches a provider or the quota.
  if (dishMode && env.DISH_AI_ENABLED !== '1') return fail('AI_UNAVAILABLE', 503, { hint: t.api.retryHint });
  if (dishMode && haramHit(clean.dishName ?? '')) return fail('INVALID_REQUEST', 400, { hint: t.api.invalidHint });
  // The index is read before the names are resolved: a typed name that IS a dish name must not be "corrected" into a
  // different ingredient by the typo matcher (كشري -> كاري, audit 2026-12-04). Same read the library block used later.
  let libraryIndex: LibraryIndexEntry[] = [];
  if (!invent && env.LIBRARY_ENABLED === '1') {
    try { libraryIndex = await loadLibraryIndex(env, deps.libraryIndex); } catch { libraryIndex = []; }
  }
  // Contract v1.1: a known catalog id wins over the name, so providers and the validator see the canonical name.
  // M2: a typed-in name is corrected to the catalog when it is a near miss (طمطم → طماطم) and refused when it is mash
  // («asdf», «!!!», «فراخ bxb»): junk never reaches the library, a provider or the quota. Nothing is charged here.
  clean.ingredients = clean.ingredients.flatMap((i) => {
    const hit = i.id ? getById(i.id) : undefined;
    if (hit) return [{ ...i, name: hit.nameAr }];
    // A dish name goes to dishNameLibrary as typed: no typo correction, no provider invention.
    const r = resolveInput(i.name, { strict: looksLikeDishName(i.name, libraryIndex) });
    if (r.kind === 'catalog') return [{ ...i, id: r.ingredient.id, name: r.ingredient.nameAr }];
    if (r.kind === 'custom' && customNameOk(r.nameAr)) return [{ ...i, name: r.nameAr }];
    console.warn('ingredient refused: not a usable ingredient name');
    return [];
  });
  const ctx: Context = buildContext(clean);
  // A pantry item on its own (garlic, salt, oil) is assumed present everywhere, so it can never be the whole request:
  // the honest answer is to ask for a second ingredient instead of "nothing in our kitchen".
  const pantryOnly = ctx.selected.every((s) => s.role === 'pantry');
  // Weak picks alone (owner ruling 2026-12-04, via main): a fridge of salad vegetables gets the library's own salads
  // instead of the old immediate 422 (خيار + طماطم has salads in the library, hm-032 first). The refusal only stays as a
  // last resort, after the library has had its turn and before any AI generation, so a single salad vegetable never
  // spends one of the 3/day on an invented plate. Pantry items keep their own hint below.
  const weakOnly = ctx.selected.some((s) => s.role !== 'pantry') && ctx.selected.every((s) => s.role === 'pantry' || WEAK_IDS.has(s.key));
  // «فاجئني» invent mode (owner 2026-12-02): server flag gates it (dark everywhere until the owner approves after
  // his phone test). Invent never matches or falls back to the library server-side — the client falls back instead.
  if (ctx.selected.length === 0 && !invent) return fail('INVALID_REQUEST', 400, { hint: t.api.noIngredientsHint });
  // A pantry item on its own (garlic, salt, oil) is not a request for a dish: answered right beside weakOnly, before any
  // library read, burst gate, challenge or reservation, so it costs zero KV writes (auditor R8). It used to sit after them, so ثوم alone
  // got a Turnstile challenge instead of the pantry hint (audit 2026-12-04: 403 CHALLENGE_REQUIRED).
  if (pantryOnly && !invent) {
    log('generate', { requestId, outcome: 'pantry-only', ms: now() - started });
    return fail('NO_VALID_RECIPES', 422, { hint: t.api.pantryOnlyHint });
  }

  // Fail closed: production must never sign devices or hash IPs with the dev fallback secret, because then every
  // device shares one key and the per-device quota becomes forgeable. Refuse to serve generate instead.
  if (env.APP_ENV === 'production' && (!env.DEVICE_SECRET || !env.IP_SALT)) {
    console.error('misconfigured: DEVICE_SECRET and IP_SALT are both required in production');
    // no device cookie on this path: it would be signed with the dev fallback key and make the quota forgeable
    const bare: Record<string, string> = { ...headers }; delete bare['set-cookie'];
    log('generate', { requestId, outcome: 'MISCONFIG', ms: now() - started });
    return apiError('AI_UNAVAILABLE', requestId, 503, { hint: t.api.retryHint, headers: bare });
  }
  const ip = await ipHash(request, env);
  // The library path can answer without ever touching reserve(), so the burst limit has to be checked here too.
  // The device burst is applied below, after the library decision: a pure library serve has its own higher cap.
  // …and per IP: a client that never keeps its cookie gets a fresh device id on every call, so the device burst above
  // never trips. Memory-only, ~30/min per hashed IP.
  if (device.isNew && !ipBurstGate(ip, env, now())) return fail('RATE_LIMITED', 429, { reason: 'BURST', hint: t.api.burstHint });
  // Recipe library (owner 2026-12-02, default OFF): a strong core match serves a stored dish before any
  // provider call. Whether a library serve uses one of the device's 5/day is owner decision (a), flag-gated.
  let libraryHit: Recipe | null = null;
  let libraryMore: Recipe[] = [];
  if (!invent && env.LIBRARY_ENABLED === '1') {
    try {
      // A chip is a filter on every library path, the strong hit included (QA 2026-12-05: كبدة + «اقتصادي» served a dish
      // that is neither). A dish that fails a selected chip is not a candidate at all.
      const fitsChip = (e: Parameters<typeof fitsPrefs>[0]) => !clean.preferences || fitsPrefs(e, clean.preferences);
      const entry = matchLibrary(ctx, libraryIndex, env.LIBRARY_SERVE_UNREVIEWED === '1');
      if (entry && fitsChip(entry)) libraryHit = await loadLibraryDish(env, entry.id, deps.libraryDishes, entry);
      if (env.LIBRARY_MULTI === '1') {
        // first page: 8 ready + 6 near (unchanged). A «غيّرهم» press (names already shown are excluded) walks the REST of the ordered list:
        // whatever is still ready first, then missing 1-2. The 3+ tier is cancelled (owner ruling 2026-12-04): past that, the next press is Sundus.
        const paging = (clean.excludedRecipeNames?.length ?? 0) > 0;
        const nearLimit = paging ? 14 : 6;
        // exactOrder (main 2026-12-08): the whole deduped near set comes back, because the cut belongs AFTER the final order,
        // not before it - a dish cut inside the library could never rise to the place the comparator gives it.
        const m = multiLibrary(ctx, libraryIndex, env.LIBRARY_SERVE_UNREVIEWED === '1', paging ? 14 : 9, nearLimit, clean.preferences, true);
        if (m.dropped.length) prefsDropped = m.dropped;
        // Ibrahim via main 2026-12-08: ONE comparator for the final order, replacing the zoneSort assembly and settle():
        // mealRankOf, then the missing count (0, then 1, then 2), then mealFitScore (finalOrder, library.ts): three keys.
        // No day rotation: «غيّرهم» is what variety is for.
        const have = haveSet(ctx);
        // the day's seed for the gentle rotation (serveSeed, library.ts): same day + same picks = same order
        const seedToday = serveSeed(ctx.mealType, ctx.selected.map((s) => s.key), new Date(now()));
        const missOf = (e: LibraryIndexEntry): number => e.coreIds.filter((id) => !have.has(id)).length;
        const strongIds = new Set(m.strong.map((e) => e.id));
        const served: LibraryIndexEntry[] = [];
        let nearKept = 0;
        for (const e of finalOrder([...m.strong, ...m.near], ctx.mealType, have)) {
          if (strongIds.has(e.id)) { served.push(e); continue; }
          if (nearKept < nearLimit) { served.push(e); nearKept++; }
        }
        // main 2026-12-08 (Ibrahim, via main): on a thin ready level (under ten ready dishes) ONE near miss joins the first
        // five, picked by the day's seed, so a fixed fridge is not stuck with the same ready dishes for ever. Exactly one,
        // and the level order resumes after it. A full lift of the level was the wrong design (it broke the level order).
        const readyOnPage = served.filter((e) => missOf(e) === 0).length;
        if (readyOnPage < 10) {
          const nearIdx = served.findIndex((e) => missOf(e) === 1);
          if (nearIdx >= 5) {
            const [near] = served.splice(nearIdx, 1);
            served.splice(Math.min(1 + (seedToday % 4), 4), 0, near!);
          }
        }
        // item 4: the first three cards come from three different families; everything after them keeps the order above
        const servedOrder = spreadFamilies(served);
        const strongDishes = (await Promise.all(servedOrder.filter((e) => strongIds.has(e.id)).map((e) => loadLibraryDish(env, e.id, deps.libraryDishes, e)))).filter((x): x is Recipe => !!x);
        const nearDishes = await loadClosestDishes(env, servedOrder.filter((e) => !strongIds.has(e.id)), ctx, deps.libraryDishes);
        // the served order is the order the cook reads: the first page and the «غيّرهم» pages alike
        const byId = new Map([...strongDishes, ...nearDishes].map((r) => [r.id, r] as const));
        const orderedAll = servedOrder.map((e) => byId.get(e.id)).filter((r): r is Recipe => !!r);
        const all = orderedAll.length ? orderedAll : [...strongDishes, ...nearDishes];
        if (all.length) { libraryHit = all[0]!; libraryMore = all.slice(1); } else libraryHit = null; // nothing fits the chips (or «سفرة»): no lighter or unfit dish sneaks in // nothing fits the chips (or «سفرة»): no lighter or unfit dish sneaks in
      }
      // Nothing matched on ingredients: the cook may have typed a DISH name («سمبوسه», «سمبوسك», «محشى»). Answer with
      // the reviewed dish of that name before any provider is asked, so a typo can never become a fabricated plate.
      if (!libraryHit) {
        const named = dishNameLibrary(ctx, libraryIndex, env.LIBRARY_SERVE_UNREVIEWED === '1', 6).filter(fitsChip);
        if (named.length) {
          const dishes = (await Promise.all(named.map((e) => loadLibraryDish(env, e.id, deps.libraryDishes, e)))).filter((x): x is Recipe => !!x);
          if (dishes.length) { libraryHit = dishes[0]!; libraryMore = dishes.slice(1); }
        }
      }
    } catch { /* a library failure must never block generation: fall through to the chain */ }
  }
  const libraryCountsQuota = env.LIBRARY_COUNTS_QUOTA === '1';

  /** Honest signal for the stove's «غيّرهم» (main 2026-12-04): with every dish the cook has already been shown
   *  excluded, can the library answer again? When it cannot, the next press is a real AI generation (one of the 5/day),
   *  and the client relabels the button from THIS answer - never from a guess. */
  const libraryDry = (served: Recipe[]): boolean => {
    if (env.LIBRARY_ENABLED !== '1' || env.LIBRARY_MULTI !== '1') return true;
    try {
      const seen = [...(clean.excludedRecipeNames ?? []), ...served.map((r) => r.name)];
      return !libraryHasMore(ctx, libraryIndex, env.LIBRARY_SERVE_UNREVIEWED === '1', seen, true, clean.preferences);
    } catch { return false; }
  };

  // Closest-options fallback (owner 2026-12-02): when no strong match exists and the AI chain cannot serve
  // (quota used or chain failure), the library offers its closest dishes instead of a bare error.
  const serveClosest = async (): Promise<Recipe[] | null> => {
    if (env.LIBRARY_ENABLED !== '1' || libraryIndex.length === 0) return null;
    try {
      const relaxed = clean.preferences?.hearty ? { ...clean.preferences, hearty: false } : clean.preferences;
      const gather = (prefs: typeof clean.preferences) => {
        let entries = closestLibrary(ctx, libraryIndex, env.LIBRARY_SERVE_UNREVIEWED === '1', 3, undefined, prefs);
        // a thin pick (one or two items) still gets a full list: top up with the dishes whose core is one of the picks,
        // because the closest fallback drops anything missing more than two core items
        if (entries.length < 3) {
          const seen = new Set(entries.map((e) => e.id));
          entries = [...entries, ...thinLibrary(ctx, libraryIndex, env.LIBRARY_SERVE_UNREVIEWED === '1', 3, prefs).filter((e) => !seen.has(e.id))].slice(0, 3);
        }
        return entries;
      };
      let entries = gather(clean.preferences);
      // «سفرة» with nothing hearty to answer: serve the closest anyway and say so (owner-approved 2026-12-05)
      if (!entries.length && relaxed !== clean.preferences) { entries = gather(relaxed); if (entries.length) prefsDropped = ['hearty']; }
      const dishes = await loadClosestDishes(env, entries, ctx, deps.libraryDishes);
      return dishes.length ? dishes : null;
    } catch { return null; }
  };

  /** A challenge must never end the round while the library can still feed her (main 2026-12-04): a phone that cannot
   *  mint a token gets real reviewed dishes instead of «التحقق مكمّلش». A library dish served for a typed name is served
   *  AS ITSELF (model 'library-dish', no invented or AI tag), never dressed up as something سندس made. */
  const challengeFallback = async (): Promise<Response | null> => {
    if (env.LIBRARY_ENABLED !== '1') return null;
    try {
      // dish mode never reads the library, so its index is still empty here: the fallback reads it itself
      const index = libraryIndex.length ? libraryIndex : await loadLibraryIndex(env, deps.libraryIndex);
      if (index.length === 0) return null;
      let dishes: Recipe[] | null = null;
      let model = 'library-closest';
      let dishNotInLibrary = false;
      if (dishMode) {
        // main 2026-12-06 (Ibrahim typed «كعك» in the name and «سبانخ حمراء» in the description box and got the كعك): when the
        // cook wrote a description, that is what she asked for. The challenge fallback cannot cook it, so it must not answer with
        // the name dish instead and pretend it is the request - the screen says honestly that it could not prepare it.
        if ((clean.dishDescription ?? '').trim()) return null;
        const typed = (clean.dishName ?? '').trim();
        if (!typed) return null;
        // the typed name goes through the same resolver a typed ingredient does, so «كشري» can never become «كاري»
        const nameCtx = buildContext({ ...clean, ingredients: [{ name: typed }] });
        const named = dishNameLibrary(nameCtx, index, env.LIBRARY_SERVE_UNREVIEWED === '1', 6);
        if (named.length) {
          const found = (await Promise.all(named.map((e) => loadLibraryDish(env, e.id, deps.libraryDishes, e)))).filter((x): x is Recipe => !!x);
          if (found.length) { dishes = found; model = 'library-dish'; }
        }
        // No library dish carries her name: never substitute unrelated dishes for a named dish (QA 3 B1b). Honest failure instead.
      } else {
        dishes = await serveClosest();
      }
      if (!dishes || !dishes.length) return null;
      if (!libraryBurstGate(device.id, env, now())) return fail('RATE_LIMITED', 429, { reason: 'BURST', hint: t.api.burstHint });
      const body: GenerateResponse = { recipes: dishes, metadata: { model, attempts: 0, requestId, challengeFallback: true, ...(dishNotInLibrary ? { dishNotInLibrary: true } : {}) }, quota: await quotaInfo((globalThis as any).__wrapKV(env.QUOTA_KV), device.id, env, now()) };
      log('generate', { requestId, outcome: 'ok', provider: model, reason: 'challenge-fallback', ms: now() - started });
      return json(body, 200, headers);
    } catch (e) {
      console.warn('challenge fallback failed', e);
      return null; // the fallback must never turn a challenge into a crash
    }
  };

  const pureLibrary = !!libraryHit && !libraryCountsQuota;
  // «غيّرهم» pages through near/closest dishes once the strong matches are used up. Those serves never call a provider and
  // never keep a reservation (the old path reserved, then refunded: 2 KV writes and the strict AI burst for nothing), so they
  // answer here under the library gate with zero KV writes. Same dishes, same quota result (refunded = unchanged).
  // No closest-dish shortcut here (owner ruling 2026-12-04: «شلت منطقة ٣+»): when the library has nothing ready or
  // missing 1-2, the agreed next step is a real generation, not a page of dishes missing 3+. serveClosest remains
  // below for the two cases where the AI genuinely cannot serve (quota/counters down, chain failure).
  if (!(pureLibrary ? libraryBurstGate(device.id, env, now()) : burstGate(device.id, env, now()))) return fail('RATE_LIMITED', 429, { reason: 'BURST', hint: t.api.burstHint });
  // Turnstile guards only what costs something: the AI path (main 2026-12-03 9:49). A library answer is a public static asset anyway,
  // and a phone whose challenge widget times out must still get dishes. Called right before reserve(), after the library decision.
  const challenge = async (): Promise<Response | null> => {
  // Fail closed (auditor R6): in production the AI path needs TURNSTILE_SECRET whatever the site key says; a missing
  // secret must never silently turn the challenge off. Tests/dev run with APP_ENV != production and no secret.
    if (env.APP_ENV === 'production' && !env.TURNSTILE_SECRET) {
    await bumpChallengeFailure(env, now(), 'misconfig');
    const localMis = await challengeFallback();
    if (localMis) return localMis;
    return fail('CHALLENGE_REQUIRED', 403, { hint: t.api.turnstileHint });
  }
  if (env.TURNSTILE_SECRET) {
    const v = await verifyTurnstile(env, request);
    // Optional fail-open ONLY when Cloudflare's verifier is unreachable (env TURNSTILE_FAIL_OPEN=1, default off):
    // device/IP/burst limits below still apply. A missing or invalid token always fails closed.
    const open = v === 'unavailable' && env.TURNSTILE_FAIL_OPEN === '1';
    if (v !== 'ok' && !open) {
      await bumpChallengeFailure(env, now(), v);
      // the client reports why its last mint failed (Turnstile error code, timeout, render): a counter only, no user data
      const diag = (request.headers.get('x-turnstile-diag') ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
      if (diag) await bumpChallengeFailure(env, now(), `code-${diag}`);
      const local = await challengeFallback();
      if (local) return local;
      // main 2026-12-08 (Ibrahim, via main): a failed check buys nothing - no generation, no write. This used to return null
      // when DISH_AI_ENABLED !== '1', so a request with a wrong or missing token walked on to reserve() (3 KV writes, one of
      // the device's day) and then to the provider chain. It is a 403 in every configuration now; the library fallback above
      // is still tried first, and that path costs no quota and no writes.
      return fail('CHALLENGE_REQUIRED', 403, { hint: t.api.turnstileHint });
    }
  }
    return null;
  };
  if (!(libraryHit && !libraryCountsQuota)) { const denied = await challenge(); if (denied) return denied; }
  const r = libraryHit && !libraryCountsQuota
    ? { ok: true as const, quota: await quotaInfo((globalThis as any).__wrapKV(env.QUOTA_KV), device.id, env, now()), refund: async () => {} }
    : await reserve((globalThis as any).__wrapKV(env.QUOTA_KV), device.id, ip, env, now(), { burstCounted: true });
  if (!r.ok) {
    const closest = invent ? null : await serveClosest();
    if (closest) {
      const body: GenerateResponse = { recipes: closest, metadata: { model: 'library-closest', attempts: 0, requestId, libraryExhausted: libraryDry(closest) }, quota: { ...r.quota } };
      log('generate', { requestId, outcome: 'ok', provider: 'library-closest', reason: r.reason, ms: now() - started });
      return json(body, 200, headers);
    }
    // The counters could not be written (KV write budget gone or KV down): refuse the AI path with a friendly typed
    // message instead of spending a provider call with no cap behind it (auditor R6). The library already answered above.
    const swapSession = !invent && (clean.excludedRecipeNames?.length ?? 0) > 0 && env.LIBRARY_ENABLED === '1' && env.LIBRARY_MULTI === '1';
    if (r.reason === 'unmetered' && swapSession) return fail('NO_VALID_RECIPES', 422, { hint: t.api.noValidHint }); // end of a swap session: same expected "nothing left" as below
    if (r.reason === 'unmetered') return fail('AI_UNAVAILABLE', 503, { hint: t.api.busyHint });
    return fail('RATE_LIMITED', 429, {
      quota: r.quota,
      reason: r.reason === 'device' ? 'DEVICE_DAILY' : r.reason === 'ip' ? 'IP_DAILY' : r.reason === 'burst' ? 'BURST' : 'GLOBAL_DAILY',
      hint: r.reason === 'burst' ? t.api.burstHint : r.reason === 'global' ? t.api.globalHint : t.api.quotaHint,
    });
  }

  if (libraryHit) {
    const body: GenerateResponse = { recipes: [libraryHit, ...libraryMore], metadata: { model: 'library', attempts: 0, requestId, libraryExhausted: libraryDry([libraryHit, ...libraryMore]), ...(prefsDropped.length ? { prefsDropped } : {}) }, quota: { ...r.quota } };
    log('generate', { requestId, outcome: 'ok', provider: 'library', ms: now() - started });
    return json(body, 200, headers);
  }

  // Library first (design agreed with the owner via main): strong match, then missing 1-2. When the library has
  // nothing usable the request goes to AI and costs one of the 3/day - the 3+ «needs shopping» tier is cancelled
  // (owner ruling 2026-12-04), so there is no closest-dish exit on the normal path.
  // A chip is a filter, not a hint (QA 2026-12-05): with «اقتصادي» on, a liver-only fridge was answered with كفتة داوود باشا
  // and تشيلي باللحمة - dishes that are neither liver nor economy - because the empty library fell through to the AI, which
  // knows nothing about the tag. Nothing fits the chip is the honest answer: say it, show no dish, and refund the generation.
  const chipOn = !!(clean.preferences?.healthy || clean.preferences?.quick || clean.preferences?.economy);
  if (chipOn && !invent && env.LIBRARY_ENABLED === '1') {
    await r.refund();
    // one chip names itself; two or three name the combination, so the screen never blames a filter that is not the cause
    const chipsOn = [clean.preferences?.healthy, clean.preferences?.quick, clean.preferences?.economy].filter(Boolean).length;
    const hint = chipsOn > 1 ? t.api.chipsNoneHint : clean.preferences?.economy ? t.api.economyNoneHint : clean.preferences?.quick ? t.api.quickNoneHint : t.api.healthyNoneHint;
    log('generate', { requestId, outcome: 'chip-empty', ms: now() - started });
    return fail('NO_VALID_RECIPES', 422, { hint });
  }
  if (!invent && env.LIBRARY_ENABLED === '1' && env.LIBRARY_MULTI === '1') {
    // nothing in the library: fall through to the chain. The reservation stays counted - this is a real generation.
    log('generate', { requestId, outcome: 'library-empty-ai', ms: now() - started });
  }
  // Salad vegetables alone with no library answer (multi on or off): ask for a main ingredient instead of spending a
  // generation on a plate the cook never asked for. Owner ruling 2026-12-04 keeps the hint, it just no longer comes
  // before the library has had its turn.
  if (weakOnly && !invent) {
    await r.refund();
    log('generate', { requestId, outcome: 'weak-only', ms: now() - started });
    return fail('NO_VALID_RECIPES', 422, { hint: t.api.weakOnlyHint });
  }

  const providers = deps.providers ?? buildProviders(env);
  const health = deps.health ?? new ProviderHealth((globalThis as any).__wrapKV(env.QUOTA_KV), now);
  const chainEvents: Record<string, unknown>[] = [];
  // main 2026-12-08 (Ibrahim, via main): a failed generation costs 9 KV writes and is NOT charged to the generation cap,
  // so a provider outage can spend the day's budget on failures alone. After FAIL_DAILY_CAP failures in a UTC day the app
  // stops calling providers and answers from the library only (the closest path below); the counter is bumped on every
  // chain failure. Default 30: at 9 writes each that is 270 of the 1,000, which keeps a bad day inside the budget.
  const failKey = `f:g:${utcDayKey(now())}`;
  const failCap = Math.max(0, Number(env.FAIL_DAILY_CAP ?? 30) || 30);
  const failsToday = Number((await env.QUOTA_KV?.get(failKey)) ?? 0) || 0;
  const failCapped = !invent && failsToday >= failCap;
  if (failCapped) console.warn(JSON.stringify({ event: 'generate_fail_cap', requestId, fails: failsToday, cap: failCap }));
  const chainResult = failCapped
    ? { ok: false as const, code: 'AI_UNAVAILABLE' as const, attempts: 0 }
    : await runChain(providers, { request: clean, ctx, count: invent ? 1 : clean.count, env, health, now, budgets: deps.budgets ?? (dishMode ? { perProviderMs: 7_000, overallMs: 14_000 } : undefined), maxAttempts: deps.maxAttempts, onEvent: (e) => chainEvents.push(e) });
  if (!chainResult.ok && !failCapped && !invent) {
    try { await env.QUOTA_KV?.put(failKey, String(failsToday + 1), { expirationTtl: 2 * 86400 }); } catch { /* counting must never break a request */ }
  }
  // Belt and braces for the mock: even if some path built one, a fabricated dish never reaches a cook outside test/dev.
  const mockLeak = chainResult.ok && chainResult.model === 'mock-fixtures' && env.APP_ENV !== 'test' && env.APP_ENV !== 'dev';
  if (mockLeak) console.error('refusing mock recipes outside test/dev: library only');
  const result = mockLeak ? ({ ok: false as const, code: 'NO_VALID_RECIPES' as const, attempts: chainResult.attempts }) : chainResult;

  // Persist chain evidence for post-hoc debugging (console logs are not retained on Pages free).
  // Internal-only: readable via the Cloudflare KV API, never exposed by a public route. No user data:
  // provider/model/attempt/timing/rejection-path codes only.
  const chainEvidence = { ts: now(), requestId, outcome: result.ok ? 'ok' : result.code, ingredients: clean.ingredients.length, events: chainEvents };
  try {
    // lean KV mode: a successful single-attempt run is logged about 1 time in 20 (free KV: 1,000 writes/day); failures and retries always
    const skipLog = env.QUOTA_LEAN === '1' && result.ok && result.attempts <= 1 && Math.random() > 0.05;
    if (!skipLog) await (globalThis as any).__wrapKV(env.QUOTA_KV)?.put(result.ok ? 'chainlog:lastok' : 'chainlog:lastfail', JSON.stringify(chainEvidence), { expirationTtl: 86400 });
  } catch {
    // KV out of daily writes or unbound: the evidence still has to reach the logs. Staging hit 1,428 writes on
    // 2026-12-03 (free tier: 1,000/day) and every chainlog put failed silently, so two live chain failures left no
    // trace at all. Chain debugging must never depend on KV quota.
    console.error(JSON.stringify({ event: 'chain_evidence_unpersisted', ...chainEvidence }));
  }

  if (!result.ok) {
    await r.refund();
    const closest = dishMode ? null : await serveClosest();
    if (closest) {
      const body: GenerateResponse = { recipes: closest, metadata: { model: 'library-closest', attempts: result.attempts, requestId, libraryExhausted: libraryDry(closest) }, quota: { ...r.quota } };
      log('generate', { requestId, outcome: 'ok', provider: 'library-closest', chainCode: result.code, ms: now() - started });
      return json(body, 200, headers);
    }
    // A name the catalog does not know, with nothing in the library and no provider answer, is an honest «مفيش أكلة
    // بالمكونات دي» (422 + hint), never a bare 503/504 the cook reads as a server error (QA round 9).
    const unknownOnly = ctx.selected.length > 0 && ctx.selected.every((s) => s.key.startsWith('custom:'));
    if (unknownOnly) return fail('NO_VALID_RECIPES', 422, { hint: t.api.noValidHint });
    // End of a swap session (the cook already holds dishes, the library is dry and the AI cannot add one): an expected
    // "nothing left", a 422 like every other empty answer, so monitoring does not count the end of the pool as a 5xx.
    if (!invent && (clean.excludedRecipeNames?.length ?? 0) > 0 && env.LIBRARY_ENABLED === '1' && env.LIBRARY_MULTI === '1') return fail('NO_VALID_RECIPES', 422, { hint: t.api.noValidHint });
    // main 2026-12-08 (Ibrahim, via main): two different problems, two different messages. A library that holds nothing for
    // these ingredients is «مفيش أكلة بالمكونات دي» (NO_VALID_RECIPES, 422) - even when there is no provider around to try,
    // because the emptiness is the library's answer, not a failure. A provider that was really TRIED and failed is a busy
    // service (AI_UNAVAILABLE, 503). The cook must not read "no dish" as a server error, nor a down service as "no dish".
    const libraryAnswered = env.LIBRARY_ENABLED === '1' && libraryIndex.length > 0;
    if (libraryAnswered && result.attempts === 0) return fail('NO_VALID_RECIPES', 422, { hint: t.api.noValidHint });
    const status = result.code === 'NO_VALID_RECIPES' ? 422 : result.code === 'AI_TIMEOUT' ? 504 : 503;
    return fail(result.code, status, { hint: result.code === 'NO_VALID_RECIPES' ? t.api.noValidHint : t.api.retryHint });
  }

  // Library intake (owner rule: generations are stored back so the library grows). Never breaks the response.
  // Invent-mode dishes carry the shamshon badge («من خيال شمشون») into storage and every future serve (owner 2026-12-02).
  if (invent) for (const rec of result.recipes) { if (dishMode) rec.aiPrepared = true; else rec.inventedBy = 'shamshon'; }
  // LIBRARY_INTAKE (R5) is the intake's own switch. Unset keeps the old behaviour (on only when LIBRARY_MULTI is off), so production
  // with LIBRARY_MULTI=1 writes nothing; "1" forces it on, "0" forces it off. Each stored dish costs 1 KV write plus 1 for the index.
  const intakeOn = env.LIBRARY_INTAKE !== undefined ? env.LIBRARY_INTAKE === '1' : env.LIBRARY_MULTI !== '1';
  if (!dishMode && env.LIBRARY_ENABLED === '1' && intakeOn) {
    try { await intakeLibrary((globalThis as any).__wrapKV(env.QUOTA_KV), libraryIndex, result.recipes, now()); } catch { /* intake is best-effort */ }
  }

  const quota = { ...r.quota };
  const body: GenerateResponse = {
    recipes: result.recipes,
    metadata: { model: result.model, attempts: result.attempts, requestId, libraryExhausted: libraryDry(result.recipes), ...(prefsDropped.length ? { prefsDropped } : {}) },
    quota,
  };
  log('generate', { requestId, outcome: 'ok', provider: result.provider, model: result.model, attempts: result.attempts, kept: result.recipes.length, ms: now() - started });
  return json(body, 200, headers);
}
