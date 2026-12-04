import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import type { Env } from '../../functions/_lib/types';
import type { GenerateResponse } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';

/** QA step 3, dinner live path: a dinner request the library has nothing for (empty index) reaches the provider chain,
 *  the provider is asked for DINNER, and its dish comes back served as the live answer. */
const env = (): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' } as unknown as Env);

describe('dinner live path', () => {
  it('library has nothing -> provider is asked for dinner -> its dish is served', async () => {
    const p = new StubProvider('stub', 'm', [(input) => ({ recipes: mockValidRecipes(input.request, input.count) })]);
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'باذنجان' }], mealType: 'dinner', count: 1 })), env(), { providers: [p], libraryIndex: [] });
    expect(res.status).toBe(200);
    const b = (await res.json()) as GenerateResponse;
    expect(b.recipes.length).toBeGreaterThan(0);
    expect(b.metadata?.model).not.toMatch(/^library/);
    expect(p.calls).toBe(1);
    expect(p.inputs[0]!.request.mealType).toBe('dinner');
  });
});
