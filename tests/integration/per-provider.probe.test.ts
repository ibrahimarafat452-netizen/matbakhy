// MANUAL live per-provider probe (RUN_LIVE_PROBE=1, PROVIDERS=workersai,gemini, N runs). Logs latency + valid count + reject codes, never model text.
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { buildProviders } from '../../functions/_lib/providers';
import { runChain } from '../../functions/_lib/chain';
import { ProviderHealth } from '../../functions/_lib/state';
import { buildContext } from '@/lib/recipe-engine/index';
import type { GenerateRequest } from '@/lib/recipe-engine/schema';
import type { Env } from '../../functions/_lib/types';
const run = process.env.RUN_LIVE_PROBE === '1' ? it : it.skip;
function loadEnv(): Env {
  const env: Record<string, string> = { APP_ENV: 'production', CF_ACCOUNT_ID: 'd6a3743e50da5ad2035ca05fbd449d4e' };
  for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !line.trim().startsWith('#')) env[m[1]!] = m[2]!; }
  for (const k of ['OPENROUTER_MODEL', 'GROQ_MODEL', 'GEMINI_MODEL', 'WORKERSAI_MODEL', 'GROQ_EXTRA_MODELS', 'GEMINI_EXTRA_MODELS', 'GROQ_MAX_TOKENS_ONE', 'PROMPT_COMPACT']) if (process.env[k]) env[k] = process.env[k]!;
  return env as Env;
}
const SETS: string[][] = [['فراخ', 'بطاطس', 'طماطم'], ['بيض', 'طماطم', 'بصل'], ['مكرونة', 'لبن', 'جبنة'], ['عدس', 'بصل', 'ثوم'], ['سمك', 'ليمون', 'بطاطس'], ['كوسة', 'لحمة مفرومة', 'رز'], ['فول', 'طماطم', 'بصل', 'ثوم'], ['باذنجان', 'طماطم', 'جبنة'], ['بطاطس', 'بيض'], ['فراخ', 'رز']];
describe('per-provider probe', () => {
  run('each provider alone', async () => {
    const env = loadEnv(); const want = (process.env.PROVIDERS ?? 'workersai,gemini').split(','); const n = Number(process.env.N ?? 2);
    const groups = process.env.CHAIN ? [buildProviders(env).filter((x) => want.includes(x.name))] : buildProviders(env).filter((x) => want.includes(x.name)).map((x) => [x]);
    if (process.env.HANG) { const hang = { name: 'hang', model: 'sim', generateRecipes: (_i: unknown, o: { signal: AbortSignal }) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(new Error('aborted')))) }; groups[0] = [hang as never, ...groups[0]!.filter((x) => x.name === 'workersai')]; }
    if (process.env.USAGE === '1') { // G7: log token usage + rate-limit headers per real call (never the body text)
      const orig = globalThis.fetch;
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const t = Date.now(); const res = await orig(input, init);
        const host = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).host;
        const h: Record<string, string> = {}; res.headers.forEach((v, k) => { if (/ratelimit|retry-after/i.test(k)) h[k] = v; });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        res.clone().json().then((j: Record<string, any>) => console.log('USAGE', host, 'status', res.status, 'ms', Date.now() - t, JSON.stringify(j.usage ?? j.usageMetadata ?? (j.error ? { error: String(j.error.message ?? j.error).slice(0, 300) } : null)), JSON.stringify(h))).catch(() => console.log('USAGE', host, 'status', res.status, 'ms', Date.now() - t, 'nojson', JSON.stringify(h)));
        return res;
      }) as typeof fetch;
    }
    const per = Number(process.env.PER_MS ?? 24000), overall = Number(process.env.OVERALL_MS ?? 30000);
    const health = new ProviderHealth(undefined); // shared across runs, like KV in production (parked providers stay parked)
    for (const grp of groups) {
      for (const names of SETS.slice(Number(process.env.S0 ?? 0), Number(process.env.S0 ?? 0) + n)) {
        const request: GenerateRequest = { ingredients: names.map((name) => ({ name })), pantryIngredients: ['ملح', 'فلفل أسود', 'زيت', 'بصل', 'ثوم'], mealType: 'lunch', servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: Number(process.env.COUNT ?? 3) as 1 | 3 };
        const ev: Record<string, unknown>[] = []; const t0 = Date.now();
        const r = await runChain(grp, { request, ctx: buildContext(request), count: request.count, env, health, budgets: { perProviderMs: per, overallMs: overall }, onEvent: (e) => ev.push(e) });
        console.log('PROV', grp.map((g) => g.name).join('>'), names.join('+'), 'ms', Date.now() - t0, 'valid', r.ok ? r.recipes.length : 0, r.ok ? '' : (r as { code: string }).code, JSON.stringify(ev.map((e) => ({ r: e.result, v: e.valid, rej: e.rejected, c: ((e.codes as string[]) ?? []).slice(0,3) }))));
        await new Promise((res) => setTimeout(res, Number(process.env.GAP ?? 20000)));
      }
    }
  }, 600000);
});
