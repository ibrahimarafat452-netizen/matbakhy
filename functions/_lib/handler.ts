// Core of POST /api/recipes/generate, dependency-injectable for integration tests.
// Pipeline: size/JSON/schema checks -> sanitise -> context -> optional Turnstile -> quota reserve ->
// failover chain -> commit (keep reservation) on success / refund on failure. Typed errors only.
import { runChain } from './chain';
import { generateRequestSchema, buildContext, type GenerateResponse, type Context } from './engine';
import { apiError, corsHeaders, json, log, newRequestId } from './http';
import { buildProviders } from './providers';
import { ensureDevice, deviceCookie, signDevice, ipHash, reserve } from './quota';
import { sanitizeRequest } from './sanitize';
import { ProviderHealth } from './state';
import { t } from '../../src/lib/strings';
import { getById } from '../../src/lib/ingredients/taxonomy';
import type { AiProvider, Env } from './types';

const MAX_BODY = 16 * 1024;

export interface HandleDeps {
  providers?: AiProvider[];
  health?: ProviderHealth;
  budgets?: { perProviderMs: number; overallMs: number };
  maxAttempts?: number;
  now?: () => number;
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
async function bumpChallengeFailure(env: Env, ts: number, kind: string): Promise<void> {
  try {
    const key = `m:chal:${kind}:${new Date(ts + 2 * 3600_000).toISOString().slice(0, 10)}`;
    const n = Number(await env.QUOTA_KV?.get(key)) || 0;
    await env.QUOTA_KV?.put(key, String(n + 1), { expirationTtl: 3 * 86400 });
  } catch {
    /* metric must never break the response */
  }
}


// Real KV write counter (free KV allows 1,000 writes/day): every put through the wrapped namespace is counted in
// isolate memory and flushed to m:kvw:<cairo-day> once per 20 writes (so the counter costs about 5% extra writes).
// An isolate that is recycled can lose up to 19 counts: treat the figure as a slight undercount.
let kvwPending = 0;
function countKvWrites(env: Env, ts: number): Env {
  const kv = env.QUOTA_KV;
  if (!kv) return env;
  const key = `m:kvw:${new Date(ts + 2 * 3600_000).toISOString().slice(0, 10)}`;
  return {
    ...env,
    QUOTA_KV: {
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
  };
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
  // Contract v1.1: a known catalog id wins over the name, so providers and the validator see the canonical name.
  clean.ingredients = clean.ingredients.map((i) => {
    const hit = i.id ? getById(i.id) : undefined;
    return hit ? { ...i, name: hit.nameAr } : i;
  });
  const ctx: Context = buildContext(clean);
  if (ctx.selected.length === 0) return fail('INVALID_REQUEST', 400, { hint: t.api.noIngredientsHint });

  // Fail closed: in production a missing secret must never silently turn the challenge off.
  // (Tests/dev run with APP_ENV != production and no secret; the site key is only configured where the challenge is expected.)
  if (env.APP_ENV === 'production' && env.TURNSTILE_SITEKEY && !env.TURNSTILE_SECRET) {
    await bumpChallengeFailure(env, now(), 'misconfig');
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
      return fail('CHALLENGE_REQUIRED', 403, { hint: t.api.turnstileHint });
    }
  }

  const ip = await ipHash(request, env);
  const r = await reserve(env.QUOTA_KV, device.id, ip, env, now());
  if (!r.ok) {
    return fail('RATE_LIMITED', 429, {
      quota: r.quota,
      reason: r.reason === 'device' ? 'DEVICE_DAILY' : r.reason === 'ip' ? 'IP_DAILY' : r.reason === 'burst' ? 'BURST' : 'GLOBAL_DAILY',
      hint: r.reason === 'burst' ? t.api.burstHint : r.reason === 'global' ? t.api.globalHint : t.api.quotaHint,
    });
  }

  const providers = deps.providers ?? buildProviders(env);
  const health = deps.health ?? new ProviderHealth(env.QUOTA_KV, now);
  const chainEvents: Record<string, unknown>[] = [];
  const result = await runChain(providers, { request: clean, ctx, count: clean.count, env, health, now, budgets: deps.budgets, maxAttempts: deps.maxAttempts, onEvent: (e) => chainEvents.push(e) });

  // Persist chain evidence for post-hoc debugging (console logs are not retained on Pages free).
  // Internal-only: readable via the Cloudflare KV API, never exposed by a public route. No user data:
  // provider/model/attempt/timing/rejection-path codes only.
  try {
    // lean KV mode: a successful single-attempt run is logged about 1 time in 20 (free KV: 1,000 writes/day); failures and retries always
    const skipLog = env.QUOTA_LEAN === '1' && result.ok && result.attempts <= 1 && Math.random() > 0.05;
    if (!skipLog) await env.QUOTA_KV?.put(
      result.ok ? 'chainlog:lastok' : 'chainlog:lastfail',
      JSON.stringify({ ts: now(), requestId, outcome: result.ok ? 'ok' : result.code, ingredients: clean.ingredients.length, events: chainEvents }),
      { expirationTtl: 86400 },
    );
  } catch { /* evidence must never break the response */ }

  if (!result.ok) {
    await r.refund();
    const status = result.code === 'NO_VALID_RECIPES' ? 422 : result.code === 'AI_TIMEOUT' ? 504 : 503;
    return fail(result.code, status, { hint: result.code === 'NO_VALID_RECIPES' ? t.api.noValidHint : t.api.retryHint });
  }

  const quota = { ...r.quota };
  const body: GenerateResponse = {
    recipes: result.recipes,
    metadata: { model: result.model, attempts: result.attempts, requestId },
    quota,
  };
  log('generate', { requestId, outcome: 'ok', provider: result.provider, model: result.model, attempts: result.attempts, kept: result.recipes.length, ms: now() - started });
  return json(body, 200, headers);
}
