// MANUAL live yield probe: RUN_LIVE_PROBE=1. Runs the real chain over varied ingredient sets, logs valid count + reject codes (never model text).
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
  return env as Env;
}
const SETS: string[][] = [
  ['فراخ', 'بطاطس', 'طماطم'], ['فراخ', 'رز'], ['بيض', 'طماطم', 'بصل'], ['مكرونة', 'لبن', 'جبنة'], ['عدس', 'بصل', 'ثوم'],
  ['كوسة', 'لحمة مفرومة', 'رز'], ['سمك', 'ليمون', 'بطاطس'], ['بطاطس', 'بيض'], ['فول', 'طماطم', 'بصل', 'ثوم'], ['باذنجان', 'طماطم', 'جبنة'],
];
describe('yield probe', () => {
  run('10 sets', async () => {
    const env = loadEnv(); const providers = buildProviders(env); const health = new ProviderHealth(undefined);
    let total = 0; const hist: Record<number, number> = {}; const codes: Record<string, number> = {};
    for (const names of SETS.slice(Number(process.env.S0 ?? 0), Number(process.env.S1 ?? 10))) {
      const request: GenerateRequest = { ingredients: names.map((name) => ({ name })), pantryIngredients: ['ملح', 'فلفل أسود', 'زيت', 'بصل', 'ثوم'], mealType: 'lunch', servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3 };
      const ev: Record<string, unknown>[] = [];
      const r = await runChain(providers, { request, ctx: buildContext(request), count: 3, env, health, budgets: { perProviderMs: 12000, overallMs: 30000 }, onEvent: (e) => ev.push(e) });
      const n = r.ok ? r.recipes.length : 0; total += n; hist[n] = (hist[n] ?? 0) + 1;
      for (const e of ev) for (const c of (e.codes as string[] | undefined) ?? []) { const k = c.split(':')[0]!; codes[k] = (codes[k] ?? 0) + 1; }
      console.log('SET', names.join('+'), 'valid', n, r.ok ? r.provider : (r as { code: string }).code, JSON.stringify(ev.map((e) => ({ r: e.result, v: e.valid, rej: e.rejected, c: ((e.codes as string[]) ?? []).map((x) => x.split(':')[0]) }))));
      await new Promise((res) => setTimeout(res, 4000));
    }
    console.log('YIELD avg', (total / SETS.length).toFixed(2), 'hist', JSON.stringify(hist), 'codes', JSON.stringify(codes));
  }, 600000);
});
