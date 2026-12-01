// MANUAL live probe of the real provider chain with real keys (.dev.vars) and the FULL schema.
// Run: RUN_LIVE_PROBE=1 npx vitest run tests/manual/live-chain.probe.test.ts
// Never committed to CI: skipped unless RUN_LIVE_PROBE=1. Never prints key material.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildProviders } from '../../functions/_lib/providers';
import { runChain } from '../../functions/_lib/chain';
import { ProviderHealth } from '../../functions/_lib/state';
import { buildContext } from '@/lib/recipe-engine/index';
import type { GenerateRequest } from '@/lib/recipe-engine/schema';
import type { Env } from '../../functions/_lib/types';

const run = process.env.RUN_LIVE_PROBE === '1' ? it : it.skip;

function loadEnv(): Env {
  const env: Record<string, string> = { APP_ENV: 'production', CF_ACCOUNT_ID: 'd6a3743e50da5ad2035ca05fbd449d4e' };
  for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#')) env[m[1]!] = m[2]!;
  }
  return env as Env;
}

const request: GenerateRequest = {
  ingredients: [{ name: 'فراخ' }, { name: 'بطاطس' }, { name: 'طماطم' }],
  pantryIngredients: ['ملح', 'فلفل أسود', 'زيت', 'بصل', 'ثوم', 'طماطم'],
  mealType: 'lunch',
  servings: 2,
  preferences: { light: false, quick: false, difficulty: 'any' },
  excludedRecipeNames: [],
  count: 3,
};

describe('live chain probe (real keys, full schema)', () => {
  run('produces 3 valid recipes and logs per-provider outcomes', async () => {
    const env = loadEnv();
    const providers = buildProviders(env);
    console.log('CHAIN ORDER:', providers.map((p) => `${p.name}(${p.model})`).join(' -> '));
    const health = new ProviderHealth(undefined);
    const t0 = Date.now();
    const result = await runChain(providers, {
      request,
      ctx: buildContext(request),
      count: 3,
      env,
      health,
      budgets: { perProviderMs: 12_000, overallMs: 25_000 },
    });
    console.log('CHAIN RESULT:', JSON.stringify(result.ok ? { ok: true, provider: result.provider, model: result.model, attempts: result.attempts, recipes: result.recipes.length, names: result.recipes.map((r) => r.name) } : result), 'ms:', Date.now() - t0);
    expect(result.ok).toBe(true);
  }, 120_000);

  run('each provider individually with the full schema (30s each)', async () => {
    const env = loadEnv();
    const { buildSystemPrompt, buildUserPrompt } = await import('../../functions/_lib/prompt');
    const { aiJsonSchema } = await import('@/lib/recipe-engine/index');
    for (const p of buildProviders(env)) {
      const t0 = Date.now();
      try {
        const raw = await p.generateRecipes(
          { system: buildSystemPrompt(), user: buildUserPrompt({ request, count: 3, attempt: 1 }), schema: aiJsonSchema(), request, count: 3, attempt: 1 },
          { signal: AbortSignal.timeout(30_000) },
        );
        const s = JSON.stringify(raw);
        console.log(`PROVIDER ${p.name}: OK ${Date.now() - t0}ms bytes=${s.length} recipes=${(raw as { recipes?: unknown[] })?.recipes?.length ?? '?'}`);
      } catch (e) {
        console.log(`PROVIDER ${p.name}: FAIL ${Date.now() - t0}ms ${(e as Error).name}: ${String((e as Error).message).slice(0, 120)}`);
      }
    }
  }, 150_000);
});
