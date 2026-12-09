// Failover chain: Groq first (same model, ~4x faster), then Workers AI, Gemini last.
// Failover rules:
//  - EXHAUSTED / CONFIG / RATE_LIMIT (and providers parked in KV) -> skip straight to the next provider.
//  - Transient failure (UNAVAILABLE / TIMEOUT / BAD_OUTPUT) -> ONE retry on the same provider, then the next.
//  - A short circuit breaker opens in KV only after repeated consecutive failures (see state.ts).
// Outcome mapping:
//  - >= 1 valid recipe -> success with the valid subset.
//  - AI answers properly but everything fails validation -> retry with reason-code feedback (max 3 AI calls
//    per request overall); still nothing -> NO_VALID_RECIPES with a generic hint.
//  - AI returns an empty list with a reason -> NO_VALID_RECIPES, no retry.
//  - Every provider failing on infrastructure -> AI_UNAVAILABLE.
//  - Overall deadline reached with no result -> AI_TIMEOUT.
// Typed errors only: provider messages and stack traces never reach the response.
import { compactQualityCodes, contentMismatchCodes, lightQaCodes, pruneGenericTips, unifyRecipeDigits } from './quality';
import { aiOutputSchema, aiJsonSchema, type Context, validateRecipes, reasonsSummary, normalizeAiOutput, type GenerateRequest, type Recipe } from './engine';
import { ProviderError } from './errors';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import { dishQualityCodes, languageCodes } from './dish-quality';
import { enrichFilter, enrichOn, haramHit, haramText } from './enrich';
import type { ProviderHealth } from './state';
import type { AiInput, AiProvider, Env } from './types';

export interface ChainOptions {
  request: GenerateRequest;
  ctx: Context;
  count: number;
  env: Env;
  health: ProviderHealth;
  now?: () => number;
  budgets?: { perProviderMs: number; overallMs: number };
  /** Receives every chain event object (also console.info'd). Used to persist failure evidence to KV. */
  onEvent?: (e: Record<string, unknown>) => void;
  maxAttempts?: number;
}

export type ChainResult =
  | { ok: true; recipes: Recipe[]; provider: string; model: string; attempts: number }
  | { ok: false; code: 'AI_UNAVAILABLE' | 'AI_TIMEOUT' | 'NO_VALID_RECIPES'; attempts: number; parked?: string[] };

const MIN_BUDGET_MS = 300;

/** Logs must never carry secrets or user text: strip URL query strings (keys ride in them), key-shaped tokens and the request's own ingredient names. */
const redactForLog = (msg: string, req: GenerateRequest): string => {
  let out = msg.replace(/\?\S+/g, '?…'); // drop query strings
  out = out.replace(/[A-Za-z0-9_-]{24,}/g, '[token]'); // API-key-shaped runs
  for (const i of req.ingredients) if (i.name && out.includes(i.name)) out = out.split(i.name).join('[مكون]');
  for (const n of req.pantryIngredients) if (n && out.includes(n)) out = out.split(n).join('[مكون]');
  return out.slice(0, 160);
}; // below this remaining budget we do not start another AI call

const asProviderError = (e: unknown): ProviderError => {
  if (e instanceof ProviderError) return e;
  if (e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError')) return new ProviderError('TIMEOUT', 'provider call aborted');
  return new ProviderError('UNAVAILABLE', `provider call failed: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`.slice(0, 160));
};

/** Daily counter (KV, 3-day TTL, no user data): m:hedge:<day>. A hedged request can use 2 provider calls, so watch the rate. */
async function bumpDaily(env: Env, ts: number, kind: string): Promise<void> {
  try {
    const key = `m:${kind}:${new Date(ts + 2 * 3600_000).toISOString().slice(0, 10)}`;
    const n = Number(await (globalThis as any).__wrapKV(env.QUOTA_KV)?.get(key)) || 0;
    await (globalThis as any).__wrapKV(env.QUOTA_KV)?.put(key, String(n + 1), { expirationTtl: 3 * 86400 });
  } catch { /* metric must never break the chain */ }
}

function emit(opts: ChainOptions, e: Record<string, unknown>): void {
  console.info(JSON.stringify(e));
  try { opts.onEvent?.(e); } catch { /* evidence collection must never break the chain */ }
}


/**
 * Hedged call: start `p`; if it has not answered after `hedgeAfterMs` and a usable fallback exists, start the fallback too
 * and take whichever answers first (a slow but valid answer is never thrown away). The loser is aborted.
 * Both calls share the overall budget (`remaining`). If both fail, the first provider's error is thrown.
 */
function hedgedCall(p: AiProvider, fb: AiProvider | undefined, inputFor: (q: AiProvider) => AiInput, budgetMs: number, hedgeAfterMs: number, shareMs: number, onWinner: (q: AiProvider) => void, onHedge: (q: AiProvider) => void, onFail: (q: AiProvider, e: unknown) => void): Promise<unknown> {
  const input = inputFor(p);
  const ca = new AbortController();
  const stopA = setTimeout(() => ca.abort(new DOMException('provider call aborted', 'TimeoutError')), budgetMs);
  if (!fb) return p.generateRecipes(input, { signal: ca.signal }).finally(() => clearTimeout(stopA));
  return new Promise((resolve, reject) => {
    let done = false, aDone = false, bDone = false, hedged = false;
    let aErr: unknown;
    let cb: AbortController | undefined;
    let winner: 'a' | 'b' | undefined;
    // eslint-disable-next-line prefer-const -- read by cleanup() before the timer is armed below
    let timerB: ReturnType<typeof setTimeout> | undefined;
    let stopA2: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => { clearTimeout(stopA); clearTimeout(stopA2); clearTimeout(timerB); };
    const win = (v: unknown, who: 'a' | 'b') => {
      if (done) return;
      done = true; winner = who; cleanup();
      if (who === 'a') cb?.abort(); else { ca.abort(); onWinner(fb); }
      resolve(v);
    };
    const maybeFail = () => {
      if (done || !aDone || (hedged && !bDone)) return;
      done = true; cleanup(); reject(aErr);
    };
    p.generateRecipes(input, { signal: ca.signal }).then((v) => win(v, 'a'), (e) => { aErr = e; aDone = true; if (winner === 'b' && asProviderError(e).code !== 'TIMEOUT') onFail(p, e); /* our own abort of the loser is not a failure */ maybeFail(); }); // late error of the first provider after the hedge won
    timerB = setTimeout(() => {
      if (done || aDone) return;
      hedged = true; onHedge(fb);
      // Once hedged, the primary gets at most ONE more share. Without this, two hung providers (primary + hedged)
      // run to the full remaining budget and a healthy third provider never gets a turn.
      clearTimeout(stopA);
      stopA2 = setTimeout(() => ca.abort(new DOMException('provider call aborted', 'TimeoutError')), shareMs);
      cb = new AbortController();
      const stopB = setTimeout(() => cb?.abort(new DOMException('provider call aborted', 'TimeoutError')), shareMs);
      fb.generateRecipes(inputFor(fb), { signal: cb.signal }).then((v) => { clearTimeout(stopB); win(v, 'b'); }, (e) => { clearTimeout(stopB); bDone = true; if (!(done && asProviderError(e).code === 'TIMEOUT')) onFail(fb, e); maybeFail(); });
    }, hedgeAfterMs);
  });
}

export async function runChain(providers: AiProvider[], opts: ChainOptions): Promise<ChainResult> {
  const now = opts.now ?? Date.now;
  // Workers AI's real latency is ~8s; below ~12s per provider it dies at the budget edge (production UNAVAILABLE).
  // wrangler.toml values win verbatim; the defaults only apply when no env value is set.
  const per = opts.budgets?.perProviderMs ?? (Number(opts.env.PROVIDER_TIMEOUT_MS) || 12_000);
  const overall = opts.budgets?.overallMs ?? (Number(opts.env.OVERALL_TIMEOUT_MS) || 30_000);
  // All six providers must be reachable inside the 15s budget, so the default is one attempt per provider (6), not 3.
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 6);
  const deadline = now() + overall;
  // PROMPT_COMPACT: empty/unset = off; comma list of provider names = on only for those (a hedged pair must both be listed).
  const compactList = (opts.env?.PROMPT_COMPACT ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const compactOk = (n: string) => compactList.includes(n);
  const systemLong = buildSystemPrompt(false);
  const systemCompact = buildSystemPrompt(true);
  const schema = aiJsonSchema();

  let attempts = 0;
  let feedback: string | undefined;
  const parked: string[] = [];
  const hedgedOut = new Set<string>();

  for (const [pi, p] of providers.entries()) {
    if (hedgedOut.has(p.name)) continue; // already raced as a hedge and failed in this request
    let fallback: AiProvider | undefined; // first later provider that is currently usable (parked ones do not count)
    for (const q of providers.slice(pi + 1)) if (!hedgedOut.has(q.name) && (await opts.health.allowed(q.name)).ok) { fallback = q; break; }
    const isLast = !fallback;
    if (attempts >= maxAttempts) break;
    const allowed = await opts.health.allowed(p.name);
    if (!allowed.ok) {
      parked.push(p.name);
      continue;
    }
    let transientRetried = false;
    let validationRetried = false; // a provider gets at most ONE same-provider retry with feedback
    let providerFailed = false;
    while (attempts < maxAttempts) {
      const remaining = deadline - now();
      if (remaining <= MIN_BUDGET_MS) return { ok: false, code: 'AI_TIMEOUT', attempts, parked };
      // Cascade, not one long wait: each provider gets at most its share of what is left, so providers 3-6 are always
      // reached. A configured PROVIDER_TIMEOUT_MS still caps the share (it never extends it).
      const providersLeft = Math.max(1, providers.length - pi);
      const perShare = Math.max(MIN_BUDGET_MS, Math.floor(remaining / providersLeft));
      // Hedge at the provider's share: with a healthy budget that is the configured timeout (unchanged behaviour);
      // when the budget is tight it shortens, so providers 3-6 are still reached inside the overall deadline.
      const hedgeMs = Math.min(per, perShare);
      attempts += 1;
      let answeredBy: AiProvider = p;
      try {
        const t0 = now();
        const raw = await hedgedCall(
          p, fallback,
          (q) => ({ system: compactOk(q.name) ? systemCompact : systemLong, user: buildUserPrompt({ request: opts.request, count: opts.count, attempt: attempts, feedback, enrich: enrichOn(opts.env) }, compactOk(q.name)), schema, request: opts.request, count: opts.count, attempt: attempts }),
          remaining, hedgeMs, perShare,
          (q) => { answeredBy = q; },
          (q) => { emit(opts, { event: 'chain_hedge', provider: q.name, after_ms: per }); void bumpDaily(opts.env, now(), 'hedge'); },
          // a hedge only burns its fallback slot when it actually FAILED; an aborted loser stays available as the next provider
          (q, e) => { const pe = asProviderError(e); if (q !== p) hedgedOut.add(q.name); void opts.health.reportFail(q.name, pe.code, pe.retryAfterMs); },
        );
        const out = aiOutputSchema.safeParse(normalizeAiOutput(raw, { mealType: opts.request.mealType, selectedNames: opts.request.ingredients.map((i) => i.name), pantryNames: opts.request.pantryIngredients }));
        if (!out.success) throw new ProviderError('BAD_OUTPUT', 'output did not match the envelope schema');
        const checked = validateRecipes(out.data.recipes, opts.ctx);
        const rejected = checked.rejected;
        // Halal gate on the live path: every provider answer, whatever LIBRARY_ENRICH says, is checked in its name,
        // ingredients and steps. A hit is rejected like any other invalid recipe.
        const haramFree = (r: Recipe) => !haramHit(haramText(r));
        const haramBad = checked.valid.filter((r) => !haramFree(r));
        if (haramBad.length > 0) {
          haramBad.forEach((r, i) => rejected.push({ index: checked.valid.length + i, name: r.name, reasons: [{ code: 'HARAM' }] }));
          emit(opts, { event: 'chain_attempt', provider: answeredBy.name, model: answeredBy.model, attempt: attempts, ms: now() - t0, result: 'rejected', codes: ['HARAM'] });
        }
        const cleanAll = checked.valid.filter(haramFree);
        // Dish-by-name quality gate: the named dish's technique must be in the steps, plain ingredient names, a plain description.
        // Every AI answer gets the language gate; a dish asked by name also gets the method checks.
        const clean = cleanAll.filter((r, i) => { const q = opts.request.mode === 'dish' ? dishQualityCodes(r, opts.request.dishName ?? '') : languageCodes(r); if (q.length) rejected.push({ index: checked.valid.length + 50 + i, name: r.name, reasons: q.map((code) => ({ code })) } as never); return q.length === 0; });
        // Compact prompt only: extra quality screen. Anything flagged is dropped; if nothing survives this provider failed (BAD_OUTPUT, move on).
        const screenList = (opts.env?.QUALITY_SCREEN ?? '').split(',').map((x) => x.trim()).filter(Boolean);
        const compact = compactOk(answeredBy.name);
        const screen = compact || screenList.includes(answeredBy.name);
        let valid = screen ? clean.filter((x) => (compact ? compactQualityCodes(x).length : 0) + contentMismatchCodes(x).length + lightQaCodes(x).length === 0).map(unifyRecipeDigits) : clean;
        if (screen && clean.length > 0 && valid.length === 0) throw new ProviderError('BAD_OUTPUT', 'output failed quality screen');
        // Dish-specific tips: a tip that names none of the dish's own ingredients is generic and is dropped, never shown.
        const pruned = valid.map((r) => pruneGenericTips(r));
        const droppedTips = pruned.reduce((a, x) => a + x.dropped, 0);
        valid = pruned.map((x) => x.recipe);
        if (droppedTips > 0) emit(opts, { event: 'chain_attempt', provider: answeredBy.name, model: answeredBy.model, attempt: attempts, result: 'ok', codes: [`TIP_GENERIC:${droppedTips}`] });
        let enrichCodes: string[] = [];
        if (enrichOn(opts.env) && valid.length > 0) { const f = enrichFilter(valid, opts.request, opts.ctx.selected.map((x) => x.key)); valid = f.kept; enrichCodes = f.codes; }
        if (valid.length > 0) {
          emit(opts, { event: 'chain_attempt', provider: answeredBy.name, model: answeredBy.model, attempt: attempts, ms: now() - t0, result: 'ok', valid: valid.length, rejected: rejected.length });
          await opts.health.reportOk(answeredBy.name);
          return { ok: true, recipes: valid, provider: answeredBy.name, model: answeredBy.model, attempts };
        }
        emit(opts, { event: 'chain_attempt', provider: answeredBy.name, model: answeredBy.model, attempt: attempts, ms: now() - t0, result: 'rejected', codes: rejected.flatMap((r) => r.reasons.map((x) => (x.detail ? `${x.code}:${x.detail}` : x.code))) });
        if (out.data.recipes.length === 0 && opts.request.mode !== 'dish') return { ok: false, code: 'NO_VALID_RECIPES', attempts, parked }; // AI says insufficient; no retry (dish-by-name has no ingredient list, so an empty answer there is a model slip: the next provider gets its turn)
        feedback = [reasonsSummary(rejected), ...enrichCodes].filter(Boolean).join(' ; '); // reason codes only, never model text
        // Validation retry: ONE more try on the same provider with the reason codes attached, then the next provider
        // gets its turn — a model that cannot satisfy the schema must not burn the whole budget.
        if (validationRetried) { providerFailed = true; break; }
        validationRetried = true;
      } catch (e) {
        const err = asProviderError(e);
        emit(opts, { event: 'chain_attempt', provider: p.name, model: p.model, attempt: attempts, result: err.code, message: redactForLog(String(err.message), opts.request) });
        await opts.health.reportFail(p.name, err.code, err.retryAfterMs);
        if (deadline - now() <= MIN_BUDGET_MS) return { ok: false, code: 'AI_TIMEOUT', attempts, parked };
        if (err.code === 'EXHAUSTED' || err.code === 'CONFIG' || err.code === 'RATE_LIMIT' || err.code === 'BAD_INPUT') {
          providerFailed = true;
          break; // straight to the next provider
        }
        if (!transientRetried && isLast) {
          transientRetried = true; // one same-provider retry for transient failures, only on the last provider; with a fallback behind it we move on (15s budget)
          continue;
        }
        providerFailed = true;
        break;
      }
    }
    if (!providerFailed && attempts >= maxAttempts) break;
  }

  const final: ChainResult = feedback
    ? { ok: false, code: 'NO_VALID_RECIPES', attempts, parked }
    : deadline - now() <= 0 && attempts > 0
      ? { ok: false, code: 'AI_TIMEOUT', attempts, parked }
      : { ok: false, code: 'AI_UNAVAILABLE', attempts, parked };
  emit(opts, { event: 'chain_result', ok: final.ok, ...(final.ok ? {} : { code: final.code }), attempts, parked });
  return final;
}
