// MANUAL live A/B (RUN_LIVE_PROBE=1): same inputs, baseline prompt vs PROMPT_COMPACT, one provider. Logs per-recipe shape metrics only
// (dish name, step count, mean step length, tips, optional count, ingredient count), never anything beyond that.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { describe, it } from 'vitest';
import { buildProviders } from '../../functions/_lib/providers';
import { runChain } from '../../functions/_lib/chain';
import { ProviderHealth } from '../../functions/_lib/state';
import { buildContext } from '@/lib/recipe-engine/index';
import type { GenerateRequest } from '@/lib/recipe-engine/schema';
import type { Env } from '../../functions/_lib/types';
const run = process.env.RUN_LIVE_PROBE === '1' ? it : it.skip;
const SETS = [['فراخ', 'بطاطس', 'طماطم'], ['بيض', 'طماطم', 'بصل'], ['مكرونة', 'لبن', 'جبنة'], ['عدس', 'بصل', 'ثوم'], ['رز', 'فراخ', 'جزر'], ['بطاطس', 'بيض', 'جبنة'], ['كوسة', 'لحمة مفرومة', 'طماطم'], ['باذنجان', 'طماطم', 'ثوم'], ['سمك', 'ليمون', 'بطاطس'], ['فول', 'طماطم', 'بصل']];
describe('A/B quality', () => {
  run('baseline vs compact', async () => {
    const base: Record<string, string> = { APP_ENV: 'production', CF_ACCOUNT_ID: 'd6a3743e50da5ad2035ca05fbd449d4e' };
    for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !line.trim().startsWith('#')) base[m[1]!] = m[2]!; }
    for (const k of ['GROQ_MODEL', 'GEMINI_MODEL', 'GEMINI_EXTRA_MODELS', 'GROQ_MAX_TOKENS_ONE']) if (process.env[k]) base[k] = process.env[k]!;
    const want = (process.env.PROVIDERS ?? 'groq').split(',');
    for (const mode of (process.env.MODES ?? '0,1').split(',')) {
      const env = { ...base, PROMPT_COMPACT: mode === '1' ? want.join(',') : '' } as unknown as Env;
      const prov = buildProviders(env).filter((p) => want.includes(p.name));
      for (const names of SETS.slice(Number(process.env.FROM ?? 0), Number(process.env.N ?? 3))) {
        const request: GenerateRequest = { ingredients: names.map((name) => ({ name })), pantryIngredients: ['ملح', 'فلفل أسود', 'زيت', 'بصل', 'ثوم'], mealType: 'lunch', servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1 };
        const r = await runChain(prov, { request, ctx: buildContext(request), count: 1, env, health: new ProviderHealth(undefined), budgets: { perProviderMs: 20000, overallMs: 20000 } });
        if (r.ok) {
          const x = r.recipes[0]!;
          const idx = SETS.indexOf(names) + 1;
          mkdirSync((process.env.OUTDIR ?? '/downloads/ab'), { recursive: true });
          writeFileSync(`${process.env.OUTDIR ?? '/downloads/ab'}/${String(idx).padStart(2, '0')}-${mode === '1' ? 'compact' : 'normal'}.txt`, `INPUT: ${names.join(' + ')}\nMODE: ${mode === '1' ? 'compact' : 'normal'}\n\n` + JSON.stringify(x, null, 2));
          const len = x.steps.map((s) => s.instruction.length);
          console.log('AB', 'compact=' + mode, names.join('+'), '|', x.name, '| steps', x.steps.length, 'meanStepChars', Math.round(len.reduce((a, b) => a + b, 0) / len.length), 'ingr', x.ingredients.length, 'tips', x.tips.length, 'descChars', x.description.length, 'total', x.totalTimeMinutes, 'opt', x.optionalAdditions.length);
        } else console.log('AB', 'compact=' + mode, names.join('+'), 'FAILED', (r as { code: string }).code);
        await new Promise((res) => setTimeout(res, Number(process.env.GAP ?? 22000)));
      }
    }
  }, 600000);
});
