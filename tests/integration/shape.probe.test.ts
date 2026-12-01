// MANUAL: inspect Workers AI raw output vs the full schema. RUN_LIVE_PROBE=1 only. No key material printed.
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { buildProviders } from '../../functions/_lib/providers';
import { aiJsonSchema, aiOutputSchema, normalizeAiOutput } from '@/lib/recipe-engine/index';
import type { GenerateRequest } from '@/lib/recipe-engine/schema';
import type { Env } from '../../functions/_lib/types';

const run = process.env.RUN_LIVE_PROBE === '1' ? it : it.skip;
const request = {
  ingredients: [{ name: 'فراخ' }, { name: 'بطاطس' }, { name: 'طماطم' }],
  pantryIngredients: ['ملح', 'زيت'], mealType: 'lunch', servings: 2,
  preferences: { light: false, quick: false, difficulty: 'any' }, excludedRecipeNames: [], count: 3,
} as unknown as GenerateRequest;

describe('shape probe', () => {
  run('workersai full-schema output shape', async () => {
    const env: Record<string, string> = { APP_ENV: 'production', CF_ACCOUNT_ID: 'd6a3743e50da5ad2035ca05fbd449d4e' };
    for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !line.trim().startsWith('#')) env[m[1]!] = m[2]!;
    }
    const { buildSystemPrompt, buildUserPrompt } = await import('../../functions/_lib/prompt');
    for (const p of buildProviders(env as Env)) {
    const t0 = Date.now();
    try {
      const raw = await p.generateRecipes(
        { system: buildSystemPrompt(), user: buildUserPrompt({ request, count: 3, attempt: 1 }), schema: aiJsonSchema(), request, count: 3, attempt: 1 },
        { signal: AbortSignal.timeout(40_000) },
      );
      console.log('PROVIDER', p.name, Date.now() - t0, 'ms');
      const norm = normalizeAiOutput(raw);
      const out = aiOutputSchema.safeParse(norm);
      if (out.success) { console.log('SCHEMA OK', p.name); continue; }
      for (const i of out.error.issues.slice(0, 8)) console.log('ISSUE', p.name, i.path.join('.'), i.code, i.message.slice(0, 80));
      const r0 = (norm as { recipes?: unknown[] })?.recipes?.[0];
      console.log('RECIPE0 KEYS', p.name, ':', r0 && typeof r0 === 'object' ? Object.keys(r0 as object).join(',') : String(typeof r0));
      console.log('RECIPE0 SAMPLE', p.name, ':', JSON.stringify(r0)?.slice(0, 300));
    } catch (e) { console.log('PROVIDER', p.name, 'THREW', Date.now() - t0, 'ms', String((e as Error).message).slice(0, 80)); }
    }
  }, 60_000);
});
