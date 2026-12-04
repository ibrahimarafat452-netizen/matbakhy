// QA ROUND 9 regressions (staging 5b4589c). One case per reported failure, each on the real library data.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { buildProviders } from '../../functions/_lib/providers';
import { MockProvider, mockValidRecipes } from '../../functions/_lib/mock';
import { dishNameLibrary } from '../../functions/_lib/library';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { WEAK_IDS } from '../../src/lib/ingredients/taxonomy';
import { t } from '../../src/lib/strings';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { onRequest as apiNotFound } from '../../functions/api/[[path]]';
import { onRequestGet as generateGet } from '../../functions/api/recipes/generate';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dish = (id: string) => JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8')) as Record<string, unknown>;
const DISHES = { 'eg-097': dish('eg-097'), 'eg-098': dish('eg-098') };
const req = (names: string[], over: Partial<GenerateRequest> = {}): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: 'lunch', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1, ...over,
} as GenerateRequest);
const ctx = (names: string[], over: Partial<GenerateRequest> = {}) => buildContext(req(names, over));
const env = (over: Record<string, unknown> = {}) => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', ...over });
const failing = () => new StubProvider('stub', 'm', [() => Promise.reject(new Error('down'))]);

describe('QA9-1 the mock is unreachable outside test/dev', () => {
  it('buildProviders refuses AI_PROVIDERS=mock on staging and production', () => {
    expect(buildProviders({ APP_ENV: 'staging', AI_PROVIDERS: 'mock' } as never)).toHaveLength(0);
    expect(buildProviders({ APP_ENV: 'production', AI_PROVIDERS: 'mock' } as never)).toHaveLength(0);
    expect(buildProviders({ APP_ENV: 'test', AI_PROVIDERS: 'mock' } as never).map((p) => p.name)).toEqual(['mock']);
  });
  it('a mock provider injected by mistake never answers a staging cook', async () => {
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'سمبوسه' }], count: 1 })), env({ APP_ENV: 'staging' }), { providers: [new MockProvider('valid')], libraryIndex: [], libraryDishes: {} });
    const body = JSON.stringify(await res.clone().json());
    expect(body).not.toContain('mock-fixtures');
    expect([422, 429, 503, 504]).toContain(res.status);
  });
  it('the same injected mock still answers in test (the guard is env-scoped, not a blanket ban)', async () => {
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], count: 1 })), env(), { providers: [new MockProvider('valid')], libraryIndex: [], libraryDishes: {} });
    expect(res.status).toBe(200);
    expect((await res.json()).metadata.model).toBe('mock-fixtures');
  });
});

describe('QA9-2 a dish-name typo answers from the library, never from the chain', () => {
  // Stale expectation fixed 2026-12-04: the reviewed badge no longer gates serving (library.ts allowed(), owner decision
  // via main). What must hold is that the hits are real dishes with content on file.
  it.each(['سمبوسه', 'سمبوسة', 'سمبوسك', 'محشى'])('%s finds dishes with content by name', (name) => {
    const hits = dishNameLibrary(ctx([name]), INDEX, false, 6).map((e) => e.id);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((id) => INDEX.find((e) => e.id === id)!.hasContent === true)).toBe(true);
  });
  it.each(['سمبوسه', 'سمبوسك'])('«%s» is served from the library with no provider call at all', async (name) => {
    const p = new StubProvider('stub', 'm', [() => Promise.reject(new Error('must not be called'))]);
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name }], count: 1 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.metadata.model).toBe('library');
    expect(p.calls).toBe(0);
    expect(body.recipes[0].name).toContain('سمبوسة');
  });
  it('an unknown name with a dead chain is a friendly 422, not a 503/504', async () => {
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'زعفران ملكي' }], count: 1 })), env(), { providers: [failing()], libraryIndex: INDEX, libraryDishes: {} });
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('NO_VALID_RECIPES');
  });
});

describe('QA9-3 weak picks alone are answered by the library (owner ruling 2026-12-04)', () => {
  // It used to be a 422 asking for a main ingredient. Ibrahim ruled: a fridge of salad vegetables shows the library's
  // salads instead of an error, and the salad guarantee (hm-032 first) is what those picks see.
  // The dishes the library would really serve are loaded from the files, so the handler can answer without AI.
  // every dish with content, so whichever page the handler serves has its recipe on hand (real files, no AI)
  const ALL = Object.fromEntries(readdirSync('public/library/dish').filter((f) => f.endsWith('.json')).map((f) => [f.replace('.json', ''), JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8'))]));
  it.each(['طماطم', 'بصل', 'فلفل أخضر', 'جزر'])('%s alone is served from the library, no provider call', async (name) => {
    const p = new StubProvider('stub', 'm', [() => Promise.reject(new Error('must not be called'))]);
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name }], count: 1 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: ALL });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.recipes.length).toBeGreaterThan(0);
    expect(body.metadata.model).toContain('library');
    expect(p.calls).toBe(0);
  });
  it('cucumber alone has no library dish, so it asks for a main ingredient instead of spending a generation', async () => {
    const p = new StubProvider('stub', 'm', [() => Promise.reject(new Error('must not be called'))]);
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'خيار' }], count: 1 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: ALL });
    expect(res.status).toBe(422);
    expect((await res.json()).error.hint).toBe(t.api.weakOnlyHint);
    expect(p.calls).toBe(0);
  });
  it('cucumber + tomato shows the library salads, hm-032 among them', async () => {
    const p = new StubProvider('stub', 'm', [() => Promise.reject(new Error('must not be called'))]);
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'خيار' }, { name: 'طماطم' }], count: 3 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: ALL });
    expect(res.status).toBe(200);
    const body = await res.json();
    const ids = body.recipes.map((r: { id: string }) => r.id);
    expect(ids).toContain('hm-032');
    expect(p.calls).toBe(0);
  });
  it('a weak item next to a real main is still a normal request', async () => {
    const ok = new StubProvider('stub', 'm', [(input) => ({ recipes: mockValidRecipes(input.request, input.count) })]);
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'طماطم' }], count: 1 })), env(), { providers: [ok], libraryIndex: INDEX, libraryDishes: DISHES });
    expect(res.status).toBe(200);
    expect(ok.calls).toBeGreaterThanOrEqual(1);
  });
  it('salt alone keeps its own pantry hint (the weak rule does not swallow it)', async () => {
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'ملح' }], count: 1 })), env(), { providers: [failing()], libraryIndex: INDEX, libraryDishes: DISHES });
    expect(res.status).toBe(422);
    expect((await res.json()).error.hint).toBe(t.api.pantryOnlyHint);
  });
  it('the weak list is exactly the main-role salad vegetables', () => {
    expect([...WEAK_IDS].sort()).toEqual(['carrot', 'cucumber', 'onion', 'pepper', 'tomato']);
  });
});

describe('QA9-4 exhausting the library is a 422, never a 400', () => {
  const chicken = INDEX.filter((e) => e.coreIds.includes('chicken')).map((e) => e.name);
  it(`all ${chicken.length} chicken dishes can be excluded in one request`, async () => {
    expect(chicken.length).toBeGreaterThanOrEqual(21);
    const p = new StubProvider('stub', 'm', [() => ({ recipes: [], reason: 'كل الفراخ اتقدمت' })]);
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], excludedRecipeNames: chicken.slice(0, 21), count: 1 })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES });
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('NO_VALID_RECIPES');
  });
});

describe('QA9-6 unknown api paths and GET generate are typed, not HTML 200', () => {
  const e = { APP_ENV: 'test', ALLOWED_ORIGIN: 'https://loqma.pages.dev' } as never;
  it('an unknown /api path is a JSON 404', async () => {
    const res = apiNotFound({ request: new Request('https://loqma.test/api/nope'), env: e });
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect((await res.json()).error.code).toBe('NOT_FOUND');
  });
  it('GET /api/recipes/generate is a JSON 405 with Allow', async () => {
    const res = generateGet({ request: new Request('https://loqma.test/api/recipes/generate'), env: e });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST, OPTIONS');
    expect((await res.json()).error.code).toBe('METHOD_NOT_ALLOWED');
  });
});
