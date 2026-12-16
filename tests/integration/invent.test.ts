// Handler-level invent coverage («فاجئني», owner 2026-12-02): the flag gates the mode (dark by default),
// and the shamshon tag rides the response AND the intake-stored dish so the badge survives future serves.
// main 2026-12-16 (chatevent-01M9Y5B0XW0000000000000000, Ibrahim): the library answers first now. An invention is the
// fallback for an empty library, and only then does it cost one of the 5/day.
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import type { Env } from '../../functions/_lib/types';
import type { GenerateResponse, ApiError } from '../../src/lib/recipe-engine/schema';
import { LIBRARY_KV_INDEX_KEY, libraryIndexSchema } from '../../src/contract/library';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { recipe } from '../helpers/fixtures';

// The deterministic mock emits zero ingredients for an empty selection (by design), which the schema rejects —
// a real provider always returns full dishes, so the stub answers with a realistic invention fixture.
const invention = () =>
  recipe({
    name: 'باذنجان مقلي بالدقة',
    ingredients: [
      { name: 'باذنجان', quantity: 200, unit: 'g', ingredientType: 'selected', core: true, optional: false },
      { name: 'ملح', quantity: null, unit: null, ingredientType: 'pantry', core: false, optional: false },
    ],
  });

const makeEnv = (over: Record<string, unknown> = {}): Env => ({
  APP_ENV: 'test',
  DEVICE_SECRET: 'test-secret',
  IP_SALT: 'test-salt',
  ALLOWED_ORIGIN: 'https://loqma.pages.dev',
  QUOTA_KV: memKv(),
  ...over,
});

const okProvider = () => new StubProvider('stub', 'm-ok', [
  (input) => ({ recipes: mockValidRecipes(input.request, input.count) }),
]);
const inventProvider = () => new StubProvider('stub', 'm-invent', [() => ({ recipes: [invention()] })]);

const inventBody = () => validBody({ ingredients: [], mode: 'invent', count: 1 });

describe('invent mode', () => {
  it('is refused when the server flag is off (dark by default)', async () => {
    const res = await handleGenerate(postGenerate(inventBody()), makeEnv(), { providers: [okProvider()] });
    expect(res.status).toBe(503);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('AI_UNAVAILABLE');
  });

  it('invents with zero selection, costs one generation, carries the shamshon tag into response and storage', async () => {
    const kv = memKv();
    const res = await handleGenerate(postGenerate(inventBody()), makeEnv({ INVENT_ENABLED: '1', LIBRARY_ENABLED: '1', QUOTA_KV: kv }), {
      providers: [inventProvider()], libraryIndex: [], libraryDishes: {},
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.recipes).toHaveLength(1);
    expect(body.recipes[0]!.inventedBy).toBe('shamshon');
    expect(body.quota.used).toBe(1);
    expect(body.metadata.model).not.toBe('library');

    // intake stored the dish WITH the tag, so every future serve of it keeps the «من خيال شمشون» badge
    const rawIndex = await kv.get(LIBRARY_KV_INDEX_KEY);
    expect(rawIndex).toBeTruthy();
    const index = libraryIndexSchema.parse(JSON.parse(rawIndex!));
    expect(index).toHaveLength(1);
    expect(index[0]!.id.startsWith('live:')).toBe(true);
    // the generation's dishes live in ONE batch key (free-tier write budget), still carrying the tag
    const rawBatch = await kv.get(`lib:batch:${index[0]!.batch}`);
    expect(rawBatch).toBeTruthy();
    expect(JSON.parse(rawBatch!)[index[0]!.id].recipe.inventedBy).toBe('shamshon');
  });

  // main 2026-12-16: reversed on Ibrahim's word. «فاجئني» serves a library dish first (model 'library', no quota spent);
  // the AI invention is the fallback for when the library has nothing to give. This test used to assert the opposite.
  it('serves a library dish in invent mode, without spending a generation', async () => {
    const entry = { id: 'eg-059', name: 'بيض بالسجق', coreIds: ['eggs', 'sujuk'], reviewed: true, hasContent: true };
    const libRecipe = mockValidRecipes(validBody({ ingredients: [{ name: 'بيض' }] }) as never, 1)[0]!;
    const res = await handleGenerate(
      postGenerate(validBody({ ingredients: [{ name: 'بيض' }, { name: 'سجق' }], mode: 'invent', count: 1 })),
      makeEnv({ INVENT_ENABLED: '1', LIBRARY_ENABLED: '1' }),
      { providers: [inventProvider()], libraryIndex: [entry], libraryDishes: { 'eg-059': { id: 'eg-059', name: 'بيض بالسجق', recipe: libRecipe, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00.000Z' } } },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.metadata.model).toBe('library');
    expect(body.recipes).toHaveLength(1);
    expect(body.recipes[0]!.inventedBy).toBeUndefined(); // a real reviewed dish, not an invention
    expect(body.quota.used).toBe(0); // the library never spends one of the 5/day
  });
});
