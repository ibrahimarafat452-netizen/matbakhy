// MANUAL: sample groq outputs until one fails the envelope schema; print the exact issues.
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { buildProviders } from '../../functions/_lib/providers';
import { aiJsonSchema, aiOutputSchema, normalizeAiOutput, validateRecipes, buildContext } from '@/lib/recipe-engine/index';
import type { GenerateRequest } from '@/lib/recipe-engine/schema';
import type { Env } from '../../functions/_lib/types';

const run = process.env.RUN_LIVE_PROBE === '1' ? it : it.skip;
const request = {
  ingredients: [{ name: 'فراخ' }, { name: 'بطاطس' }, { name: 'طماطم' }],
  pantryIngredients: ['ملح', 'زيت'], mealType: 'lunch', servings: 2,
  preferences: { light: false, quick: false, difficulty: 'any' }, excludedRecipeNames: [], count: 3,
} as unknown as GenerateRequest;

describe('groq shape sampler', () => {
  run('samples until a schema failure', async () => {
    const env: Record<string, string> = { APP_ENV: 'production', CF_ACCOUNT_ID: 'd6a3743e50da5ad2035ca05fbd449d4e' };
    for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !line.trim().startsWith('#')) env[m[1]!] = m[2]!;
    }
    const { buildSystemPrompt, buildUserPrompt } = await import('../../functions/_lib/prompt');
    const groq = buildProviders(env as Env).find((p) => p.name === 'groq')!;
    for (let k = 1; k <= 4; k++) {
      try {
        const raw = await groq.generateRecipes(
          { system: buildSystemPrompt(), user: buildUserPrompt({ request, count: 3, attempt: 1 }), schema: aiJsonSchema(), request, count: 3, attempt: 1 },
          { signal: AbortSignal.timeout(20_000) },
        );
        const out = aiOutputSchema.safeParse(normalizeAiOutput(raw));
        console.log(`SAMPLE ${k}: envelope ${out.success ? 'OK' : 'FAIL'}`);
        if (!out.success) {
          for (const i of out.error.issues.slice(0, 8)) console.log('ISSUE', i.path.join('.'), i.code, JSON.stringify(i.message).slice(0, 90));
          const norm = normalizeAiOutput(raw) as { recipes?: unknown[] };
          console.log('RAW SAMPLE:', JSON.stringify(norm.recipes?.[0])?.slice(0, 500));
          return;
        }
        const { valid, rejected } = validateRecipes(out.data.recipes, buildContext(request));
        console.log(`SAMPLE ${k}: validator valid=${valid.length} rejected=${rejected.length}`);
        if (rejected.length) {
          for (const r of rejected) console.log('REJECT', r.index, r.name ?? '', JSON.stringify(r.reasons));
          if (rejected.length === out.data.recipes.length) { console.log('ALL REJECTED - stop'); return; }
        }
      } catch (e) { console.log(`SAMPLE ${k}: THREW ${String((e as Error).message).slice(0, 60)}`); }
      await new Promise((r) => setTimeout(r, 15_000));
    }
  }, 150_000);
});
