// Turnstile guards only the AI path (main 2026-12-03 9:49): a phone whose challenge widget timed out sends no token
// (and an x-turnstile-diag: timeout header). Library answers still reach it; anything that would spend a provider call does not.
import { describe, expect, it, vi, afterEach } from 'vitest';
afterEach(() => { vi.unstubAllGlobals(); });
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import type { Env } from '../../functions/_lib/types';
import type { GenerateResponse, ApiError } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';
import { resetIpBurst } from '../../functions/_lib/quota';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, unknown> = {};
for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')); dishes[d.id] = d; }
const prod = (over: Record<string, unknown> = {}): Env => ({ APP_ENV: 'production', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://matbakhy.pages.dev', QUOTA_KV: memKv(), TURNSTILE_SITEKEY: 'k', TURNSTILE_SECRET: 'ts', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', DISH_AI_ENABLED: '1', ...over } as Env);
const spy = () => { const c = { n: 0 }; return { c, p: new StubProvider('stub', 'm', [(i) => { c.n++; return { recipes: mockValidRecipes(i.request, i.count) }; }]) }; };
const timedOut = { 'x-turnstile-diag': 'timeout' };

describe('challenge only guards the AI path', () => {
  it('no token + timed-out widget: a library match is served (200), no provider, no token needed', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], mealType: 'dinner', count: 3 }), timedOut), prod(), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(200);
    expect(((await res.json()) as GenerateResponse).recipes.length).toBeGreaterThan(0);
    expect(c.n).toBe(0);
  });
  it('no token + a request that needs the provider: 403 CHALLENGE_REQUIRED, provider never called', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'لانشون' }], mealType: 'dinner', count: 3 }), timedOut), prod(), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(403);
    expect(((await res.json()) as ApiError).error.code).toBe('CHALLENGE_REQUIRED');
    expect(c.n).toBe(0);
  });
  it('misconfig (site key, no secret) still fails closed for the AI path', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'لانشون' }], mealType: 'dinner' })), prod({ TURNSTILE_SECRET: undefined }), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(403);
    expect(c.n).toBe(0);
  });
  it('library stays open without a token even while KV writes are gone (zero writes)', async () => {
    const base = memKv();
    const kv = { get: base.get.bind(base), put: async () => { throw new Error('limit'); }, delete: async () => { throw new Error('limit'); } };
    const { p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'لحمة' }, { name: 'بصل' }], mealType: 'dinner', count: 3 }), timedOut), prod({ QUOTA_KV: kv as never }), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(200);
  });
  it('KV write budget gone and nothing in the library: the friendly «بعد الساعة 2 بليل» hint, not the generic one', async () => {
    const base = memKv();
    const kv = { get: base.get.bind(base), put: async () => { throw new Error('limit'); }, delete: async () => { throw new Error('limit'); } };
    const { p } = spy();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ success: true }), { status: 200 })); // R6: production always needs TURNSTILE_SECRET; siteverify is stubbed
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'لانشون' }], mealType: 'dinner', count: 3 }), { 'x-turnstile-token': 'good' }), prod({ QUOTA_KV: kv as never }), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(503);
    const b = (await res.json()) as ApiError;
    expect(b.error.hint).toContain('2 بليل');
  });
  it('token-rejected requests do not write KV per request (flush once per 25), so junk cannot burn the write budget', async () => {
    const base = memKv();
    let puts = 0;
    const kv = { get: base.get.bind(base), put: async (...a: Parameters<typeof base.put>) => { puts++; return base.put(...a); }, delete: base.delete.bind(base) };
    const { p } = spy();
    const env = prod({ QUOTA_KV: kv as never });
    for (let i = 0; i < 24; i++) {
      const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'لانشون' }], mealType: 'dinner' }), timedOut), env, { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
      expect(res.status).toBe(403);
    }
    expect(puts).toBeLessThanOrEqual(2); // 24 rejections x 2 counters = 48 bumps -> at most 1 flush per kind
  });
  it('a pantry item on its own is answered before the challenge, never with one (audit 2026-12-04)', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'ثوم' }], mealType: 'dinner' }), timedOut), prod(), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(422);
    expect(((await res.json()) as ApiError).error.code).toBe('NO_VALID_RECIPES');
    expect(c.n).toBe(0);
  });
  it('a typed dish name reaches the library dish, not the typo matcher (كشري is not كاري)', async () => {
    resetIpBurst();
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'كشري' }], mealType: 'lunch' }), timedOut), prod(), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(200);
    const b = (await res.json()) as GenerateResponse;
    expect(b.metadata.model).toBe('library');
    expect(b.recipes[0]!.name).toContain('كشري');
    expect(c.n).toBe(0);
  });
});

describe('R6/R8 production guards', () => {
  it('production with no TURNSTILE_SECRET and no site key still refuses the AI path (403), provider never called', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'لانشون' }], mealType: 'dinner', count: 3 }), { 'x-turnstile-token': 'good' }), prod({ TURNSTILE_SECRET: undefined, TURNSTILE_SITEKEY: undefined }), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(403);
    expect(c.n).toBe(0);
  });
  it('a pantry-only request answers 422 with zero KV writes and no challenge', async () => {
    const base = memKv(); let puts = 0;
    const kv = { get: base.get.bind(base), put: async (...a: Parameters<typeof base.put>) => { puts++; return base.put(...a); }, delete: base.delete.bind(base) };
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'ثوم' }], mealType: 'dinner', count: 3 })), prod({ QUOTA_KV: kv as never }), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(422);
    expect(puts).toBe(0);
    expect(c.n).toBe(0);
  });
});

// main 2026-12-08 (Ibrahim, via main): a failed check buys nothing. With the dish AI off this request used to walk past the
// challenge (handler returned null) and reserve a generation, then call the provider. It is a 403 now, with zero KV writes.
describe('a failed check costs no generation and no writes', () => {
  it('wrong token, dish AI off, library cannot answer: 403 CHALLENGE_REQUIRED, no provider, no KV write', async () => {
    const inner = memKv();
    const w = { puts: 0 };
    const kv = { get: (k: string) => inner.get(k), put: async (k: string, v: string, o?: { expirationTtl?: number }) => { w.puts++; return inner.put(k, v, o); }, delete: (k: string) => inner.delete(k) };
    const { c, p } = spy();
    const env = prod({ DISH_AI_ENABLED: '0', QUOTA_KV: kv as never });
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'زعفران' }], mealType: 'dinner', count: 3 }), { 'x-turnstile-token': 'wrong' }), env, { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(403);
    expect(((await res.json()) as ApiError).error.code).toBe('CHALLENGE_REQUIRED');
    expect(c.n).toBe(0);
    expect(w.puts).toBe(0);
  });
});
