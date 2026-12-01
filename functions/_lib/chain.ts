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
import { aiOutputSchema, aiJsonSchema, type Context, validateRecipes, reasonsSummary, normalizeAiOutput, type GenerateRequest, type Recipe } from './engine';
import { ProviderError } from './errors';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import type { ProviderHealth } from './state';
import type { AiProvider, Env } from './types';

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

const MIN_BUDGET_MS = 300; // below this remaining budget we do not start another AI call

const asProviderError = (e: unknown): ProviderError => {
  if (e instanceof ProviderError) return e;
  if (e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError')) return new ProviderError('TIMEOUT', 'provider call aborted');
  return new ProviderError('UNAVAILABLE', 'provider call failed');
};

function emit(opts: ChainOptions, e: Record<string, unknown>): void {
  console.info(JSON.stringify(e));
  try { opts.onEvent?.(e); } catch { /* evidence collection must never break the chain */ }
}

export async function runChain(providers: AiProvider[], opts: ChainOptions): Promise<ChainResult> {
  const now = opts.now ?? Date.now;
  // Workers AI's real latency is ~8s; below ~12s per provider it dies at the budget edge (production UNAVAILABLE).
  // wrangler.toml values win verbatim; the defaults only apply when no env value is set.
  const per = opts.budgets?.perProviderMs ?? (Number(opts.env.PROVIDER_TIMEOUT_MS) || 12_000);
  const overall = opts.budgets?.overallMs ?? (Number(opts.env.OVERALL_TIMEOUT_MS) || 30_000);
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 3);
  const deadline = now() + overall;
  const system = buildSystemPrompt();
  const schema = aiJsonSchema();

  let attempts = 0;
  let feedback: string | undefined;
  const parked: string[] = [];

  for (const [pi, p] of providers.entries()) {
    let isLast = true; // true when no later provider is currently usable (parked ones do not count)
    for (const q of providers.slice(pi + 1)) if ((await opts.health.allowed(q.name)).ok) { isLast = false; break; }
    if (attempts >= maxAttempts) break;
    const allowed = await opts.health.allowed(p.name);
    if (!allowed.ok) {
      parked.push(p.name);
      continue;
    }
    let transientRetried = false;
    let providerFailed = false;
    while (attempts < maxAttempts) {
      const remaining = deadline - now();
      if (remaining <= MIN_BUDGET_MS) return { ok: false, code: 'AI_TIMEOUT', attempts, parked };
      attempts += 1;
      const signal = AbortSignal.timeout(isLast ? remaining : Math.min(per, remaining)); // the last provider has no fallback behind it: it may use the whole remaining budget
      try {
        const t0 = now();
        const raw = await p.generateRecipes(
          { system, user: buildUserPrompt({ request: opts.request, count: opts.count, attempt: attempts, feedback }), schema, request: opts.request, count: opts.count, attempt: attempts },
          { signal },
        );
        const out = aiOutputSchema.safeParse(normalizeAiOutput(raw, { mealType: opts.request.mealType, selectedNames: opts.request.ingredients.map((i) => i.name), pantryNames: opts.request.pantryIngredients }));
        if (!out.success) throw new ProviderError('BAD_OUTPUT', 'output did not match the envelope schema');
        const { valid, rejected } = validateRecipes(out.data.recipes, opts.ctx);
        if (valid.length > 0) {
          emit(opts, { event: 'chain_attempt', provider: p.name, model: p.model, attempt: attempts, ms: now() - t0, result: 'ok', valid: valid.length, rejected: rejected.length });
          await opts.health.reportOk(p.name);
          return { ok: true, recipes: valid, provider: p.name, model: p.model, attempts };
        }
        emit(opts, { event: 'chain_attempt', provider: p.name, model: p.model, attempt: attempts, ms: now() - t0, result: 'rejected', codes: rejected.flatMap((r) => r.reasons.map((x) => (x.detail ? `${x.code}:${x.detail}` : x.code))) });
        if (out.data.recipes.length === 0) return { ok: false, code: 'NO_VALID_RECIPES', attempts, parked }; // AI says insufficient; no retry
        feedback = reasonsSummary(rejected); // reason codes only, never model text
        // validation retry: same provider, feedback attached (loop continues while attempts remain)
      } catch (e) {
        const err = asProviderError(e);
        emit(opts, { event: 'chain_attempt', provider: p.name, model: p.model, attempt: attempts, result: err.code });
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
