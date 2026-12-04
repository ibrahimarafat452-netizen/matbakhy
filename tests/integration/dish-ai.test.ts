// Dish-by-name AI on a search miss (main 2026-12-03): dark by default, one generation per tap, library never consulted, haram name refused before any provider.
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import type { Env } from '../../functions/_lib/types';
import type { GenerateResponse, ApiError } from '../../src/lib/recipe-engine/schema';
import { LIBRARY_KV_INDEX_KEY } from '../../src/contract/library';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { recipe } from '../helpers/fixtures';

const dish = () => recipe({ name: 'سوشي بالخضار', ingredients: [
  { name: 'أرز', quantity: 200, unit: 'g', ingredientType: 'selected', core: true, optional: false },
  { name: 'ملح', quantity: null, unit: null, ingredientType: 'pantry', core: false, optional: false },
] });
const env = (over: Record<string, unknown> = {}): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://x.pages.dev', QUOTA_KV: memKv(), ...over });
const prov = () => new StubProvider('stub', 'm', [() => ({ recipes: [dish()] })]);
const body = (name: string) => validBody({ ingredients: [], mode: 'dish', dishName: name, mealType: 'any', count: 1 });

describe('dish mode', () => {
  it('is refused when the flag is off', async () => {
    const res = await handleGenerate(postGenerate(body('سوشي')), env(), { providers: [prov()] });
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiError).error.code).toBe('AI_UNAVAILABLE');
  });
  it('prepares one dish, tags it aiPrepared, costs one generation, stores nothing in the library', async () => {
    const kv = memKv();
    const p = prov();
    const res = await handleGenerate(postGenerate(body('سوشي بالخضار')), env({ DISH_AI_ENABLED: '1', LIBRARY_ENABLED: '1', QUOTA_KV: kv }), { providers: [p], libraryIndex: [], libraryDishes: {} });
    expect(res.status).toBe(200);
    const b = (await res.json()) as GenerateResponse;
    expect(b.recipes).toHaveLength(1);
    expect((b.recipes[0] as { aiPrepared?: boolean }).aiPrepared).toBe(true);
    expect(b.recipes[0]!.inventedBy).toBeUndefined();
    expect(b.quota.used).toBe(1);
    expect(await kv.get(LIBRARY_KV_INDEX_KEY)).toBeNull();
  });
  it('a haram dish name is refused before any provider or quota', async () => {
    const kv = memKv();
    const res = await handleGenerate(postGenerate(body('برجر لحم خنزير')), env({ DISH_AI_ENABLED: '1', QUOTA_KV: kv }), { providers: [prov()] });
    expect(res.status).toBe(400);
  });
  it('a haram dish returned by the provider is rejected', async () => {
    const bad = recipe({ name: 'ستيك بالنبيذ', ingredients: [{ name: 'نبيذ', quantity: 1, unit: 'cup', ingredientType: 'selected', core: true, optional: false }] });
    const res = await handleGenerate(postGenerate(body('ستيك')), env({ DISH_AI_ENABLED: '1' }), { providers: [new StubProvider('stub', 'm', [() => ({ recipes: [bad] })])] });
    expect(res.status).not.toBe(200);
  });
});
