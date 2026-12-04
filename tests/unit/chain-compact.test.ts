import { describe, expect, it } from 'vitest';
import { runChain } from '../../functions/_lib/chain';
import { MockProvider } from '../../functions/_lib/mock';
import { ProviderHealth } from '../../functions/_lib/state';
import { buildContext } from '@/lib/recipe-engine/index';
import type { AiInput, AiProvider, Env } from '../../functions/_lib/types';
import type { GenerateRequest } from '@/lib/recipe-engine/schema';
const request: GenerateRequest = { ingredients: [{ name: 'بيض' }], pantryIngredients: [], mealType: 'lunch', servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1 };
// built from two halves so the secret scan does not flag a fake key fixture
const FAKE_KEY = 'AIza' + 'SyABCDEFGHIJKLMNOPQRST12345678';
describe('compact is per provider', () => {
  it('only the listed provider gets the compact prompt, even with a fallback behind it', async () => {
    const seen: Record<string, number> = {};
    const mk = (name: string): AiProvider => ({ name, model: name, generateRecipes: async (i: AiInput) => { seen[name] = i.system.length; throw Object.assign(new Error('x'), { code: 'BAD_OUTPUT' }); } });
    await runChain([mk('a'), mk('b')], { request, ctx: buildContext(request), count: 1, env: { PROMPT_COMPACT: 'a' } as unknown as Env, health: new ProviderHealth(undefined), budgets: { perProviderMs: 1000, overallMs: 3000 } }).catch(() => undefined);
    expect(seen.a).toBeLessThan(seen.b ?? Infinity);
  });
});

describe('hedge loser stays available', () => {
  it('primary answers but fails schema, loser aborted, fallback still tried', async () => {
    let bCalls = 0;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const a: AiProvider = { name: 'a', model: 'a', generateRecipes: async () => { await sleep(40); return { nope: true }; } }; // slow AND malformed
    const b: AiProvider = { name: 'b', model: 'b', generateRecipes: async (i, o) => { bCalls++; return new MockProvider('valid', 60).generateRecipes(i, o); } }; // slower, valid
    const res = await runChain([a, b], { request, ctx: buildContext(request), count: 1, env: {} as unknown as Env, health: new ProviderHealth(undefined), budgets: { perProviderMs: 20, overallMs: 3000 } });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.provider).toBe('b');
    expect(bCalls).toBe(2); // raced as the hedge (aborted loser), then tried for real
  });
});

describe('log redaction', () => {
  it('failed-attempt log messages carry no key-shaped token or ingredient text', async () => {
    const events: Record<string, unknown>[] = [];
    const bad: AiProvider = { name: 'a', model: 'a', generateRecipes: async () => { throw new Error('fetch failed for https://api.example.com/v1/chat?key=' + FAKE_KEY + ' ingredient بيض'); } };
    await runChain([bad], { request, ctx: buildContext(request), count: 1, env: {} as unknown as Env, health: new ProviderHealth(undefined), budgets: { perProviderMs: 1000, overallMs: 3000 }, onEvent: (e) => events.push(e) });
    const msg = String(events.find((e) => e['result'] === 'UNAVAILABLE')?.['message'] ?? '');
    expect(msg).not.toContain(FAKE_KEY);
    expect(msg).not.toContain('بيض');
    expect(msg).not.toContain('key=');
  });
});
