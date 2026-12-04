// AUDIT round 9 (7d80406): weak-only, dish-name typing, unknown custom, mock leak, excluded cap, KV put throwing.
import { describe, expect, it, beforeEach } from 'vitest';
import { resetIpBurst } from '../../functions/_lib/quota';
import { handleGenerate } from '../../functions/_lib/handler';
import { buildProviders } from '../../functions/_lib/providers';
import { MockProvider } from '../../functions/_lib/mock';
import { ProviderError } from '../../functions/_lib/errors';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { haramHit } from '../../functions/_lib/enrich';
import type { Env, KV } from '../../functions/_lib/types';
beforeEach(() => resetIpBurst());

const ASSETS = { fetch: async (rq: Request) => { const f = 'public' + new URL(rq.url).pathname.replace(/%[0-9A-F]{2}/g, (m) => decodeURIComponent(m)); return existsSync(f) ? new Response(readFileSync(f, 'utf8')) : new Response('', { status: 404 }); } };
const mk = (o: Record<string, string> = {}, kv: KV = memKv()): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 'sec', IP_SALT: 'salt', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', ASSETS, ...o }) as Env;
const code = async (r: Response) => ((await r.json()) as { error?: { code: string; hint?: string } }).error;
const failing = () => new StubProvider('a', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'boom'))]);
const body = (names: string[], over: Record<string, unknown> = {}) => validBody({ ingredients: names.map((name) => ({ name })), count: 1, ...over });

describe('R1 weak-only picks alone: the library answers first, the hint stays as the last resort (owner ruling 2026-12-04)', () => {
  // Before the ruling this was an immediate 422. Now the library gets its turn; the hint only fires when it has nothing.
  // جزر is not in this list: a carrot dish exists even on the single-library path, so it is served (see below).
  it.each(['طماطم', 'بصل', 'خيار', 'فلفل'])('%s alone with no multi library -> 422 + hint, no provider call', async (n) => {
    const p = failing(); const e = mk();
    const r = await handleGenerate(postGenerate(body([n])), e, { providers: [p] });
    expect(r.status).toBe(422); const er = await code(r); expect(er?.code).toBe('NO_VALID_RECIPES'); expect(er?.hint?.length).toBeGreaterThan(5);
    expect(p.calls).toBe(0);
  });
  it('with the library on, tomato alone is served from it, no provider call', async () => {
    const p = failing();
    const r = await handleGenerate(postGenerate(body(['طماطم'])), mk({ LIBRARY_MULTI: '1' }), { providers: [p] });
    expect(r.status).toBe(200);
    const b = await r.json() as { metadata: { model: string } };
    expect(b.metadata.model).toMatch(/library/);
    expect(p.calls).toBe(0);
  });
  it('with the library on, two weak picks together are served, not refused', async () => {
    const r = await handleGenerate(postGenerate(body(['طماطم', 'بصل'])), mk({ LIBRARY_MULTI: '1' }), { providers: [failing()] });
    expect(r.status).toBe(200);
  });
  it('carrot alone is served even on the single-library path', async () => {
    const p = failing();
    const r = await handleGenerate(postGenerate(body(['جزر'])), mk(), { providers: [p] });
    expect(r.status).toBe(200);
    expect(p.calls).toBe(0);
  });
  it('weak + a main ingredient is NOT refused', async () => {
    const r = await handleGenerate(postGenerate(body(['فراخ', 'بصل'])), mk(), { providers: [failing()] });
    expect(r.status).not.toBe(422);
  });
});

describe('R2 dish-name typing answers from the library, zero provider calls', () => {
  it.each(['سمبوسه', 'سمبوسة', 'سمبوسك', 'محشى'])('%s', async (n) => {
    const p = failing();
    const r = await handleGenerate(postGenerate(body([n], { mealType: 'any' })), mk(), { providers: [p] });
    const b = await r.json() as any;
    console.log('AUDIT dish-name', n, r.status, b.metadata?.model, (b.recipes ?? []).map((x: any) => x.name).slice(0, 3));
    expect(r.status).toBe(200); expect(b.metadata.model).toMatch(/library/); expect(b.recipes.length).toBeGreaterThan(0);
    expect(p.calls).toBe(0);
  });
});

describe('R3 unknown custom name + failing chain -> 422, never 503/504', () => {
  const steps: [string, () => unknown][] = [['upstream', () => Promise.reject(new ProviderError('UNAVAILABLE', 'x'))], ['garbage', () => 'nope'], ['empty', () => ({ recipes: [] })]];
  it.each(steps)('%s', async (_n, step) => {
    const p = new StubProvider('a', 'm', [step]);
    const r = await handleGenerate(postGenerate(body(['زعبلاوي مجهول'])), mk(), { providers: [p] });
    console.log('AUDIT unknown custom', _n, r.status);
    expect([503, 504]).not.toContain(r.status);
    expect(r.status).toBe(422);
  });
});

describe('R4 mock dish never served outside test/dev', () => {
  it('buildProviders production and staging: no mock slot without keys', () => {
    expect(buildProviders({ APP_ENV: 'production' } as Env)).toEqual([]);
    expect(buildProviders({ APP_ENV: 'production', AI_PROVIDERS: 'mock' } as Env)).toEqual([]);
    expect(buildProviders({ APP_ENV: 'staging' } as Env).map((p) => p.name)).toEqual([]);
  });
  it.each(['production', 'staging'])('a MockProvider injected under APP_ENV=%s is refused (no fabricated dish)', async (appEnv) => {
    const r = await handleGenerate(postGenerate(body(['فراخ', 'رز'])), mk({ APP_ENV: appEnv, LIBRARY_ENABLED: '0' }), { providers: [new MockProvider('valid', 0)] });
    const b = await r.json() as any;
    expect(b.metadata?.model).not.toBe('mock-fixtures'); expect(r.status).not.toBe(200);
  });
});

describe('R5 excluded names', () => {
  it('21 excluded names are accepted by the contract (cap is now 200), 201 is a 400', async () => {
    const mkEx = (n: number) => Array.from({ length: n }, (_, i) => `n${i}`);
    expect((await handleGenerate(postGenerate(body(['فراخ', 'رز'], { excludedRecipeNames: mkEx(21) })), mk(), { providers: [failing()] })).status).not.toBe(400);
    const r = await handleGenerate(postGenerate(body(['فراخ', 'رز'], { excludedRecipeNames: mkEx(201) })), mk(), { providers: [failing()] });
    expect(r.status).toBe(400);
  });
  it('every library dish for the pick excluded + failing chain -> 422 NO_VALID_RECIPES (not 503)', async () => {
    const idx = JSON.parse((await import('node:fs')).readFileSync('public/library/index.json', 'utf8')) as any[];
    const names = idx.filter((e) => e.coreIds.includes('basturma')).map((e) => e.name);
    const r = await handleGenerate(postGenerate(body(['بسطرمة'], { excludedRecipeNames: names })), mk(), { providers: [new StubProvider('a', 'm', [() => ({ recipes: [], reason: 'not enough' })])] });
    console.log('AUDIT excluded all basturma', names.length, r.status);
    expect(r.status).toBe(422); expect((await code(r))?.code).toBe('NO_VALID_RECIPES');
  });
});

describe('R6 KV put throws on every call', () => {
  const badKv = (): KV => { const k = memKv(); return { get: k.get, delete: k.delete, put: async () => { throw new Error('KV down'); } } as KV; };
  it('library path still serves', async () => {
    const r = await handleGenerate(postGenerate(body(['فراخ', 'رز', 'بصل'], { mealType: 'lunch' })), mk({}, badKv()), { providers: [failing()] });
    console.log('AUDIT kv-down library', r.status);
    expect(r.status).toBe(200);
  });
  it('AI path fails closed: no dish served for free, typed error, no hang', async () => {
    const ok = new StubProvider('a', 'm', [() => ({ recipes: [] })]);
    const r = await handleGenerate(postGenerate(body(['فراخ', 'رز', 'بصل'])), mk({ LIBRARY_ENABLED: '0' }, badKv()), { providers: [ok] });
    const b = await r.json() as any;
    console.log('AUDIT kv-down AI', r.status, b.error?.code, ok.calls);
    expect(r.status).not.toBe(200); expect(b.error?.code).toBeTruthy();
  });
  it('AI path with a good provider: control serves 200 with working KV, but is not served when KV put throws', async () => {
    const { mockValidRecipes } = await import('../../functions/_lib/mock');
    const req = body(['فراخ', 'رز', 'بصل']);
    const mkGood = () => new StubProvider('a', 'm', [(input: any) => ({ recipes: mockValidRecipes(input.request, 1) })]);
    const rc = await handleGenerate(postGenerate(req), mk({ LIBRARY_ENABLED: '0' }), { providers: [mkGood()] });
    expect(rc.status).toBe(200);
    const good = mkGood();
    const r = await handleGenerate(postGenerate(req), mk({ LIBRARY_ENABLED: '0' }, badKv()), { providers: [good] });
    console.log('AUDIT kv-down good AI', r.status, good.calls);
    expect(r.status).not.toBe(200);
  });
});

describe('R7 tips audit (public/library/dish/*.json): every dish has a tip, 45-150 chars, no duplicates, no haram words', () => {
  const dishes = readdirSync('public/library/dish').map((f) => JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')) as any);
  const tipsOf = (d: any): string[] => (d.recipe?.tips ?? []) as string[];
  it('count dishes with tips (info)', () => { console.log('AUDIT tips: dishes', dishes.length, 'with tips', dishes.filter((d) => tipsOf(d).length).length); });
  it('every dish has at least one tip', () => { const m = dishes.filter((d) => !tipsOf(d).length).map((d) => d.id); console.log('AUDIT tips missing', m.length); expect(m.length).toBe(0); });
  it('every tip is 45-150 chars', () => { const bad = dishes.flatMap((d) => tipsOf(d).filter((t) => t.length < 45 || t.length > 150).map(() => d.id)); console.log('AUDIT tips bad length', bad.length); expect(bad).toEqual([]); });
  it('no duplicate tip text across dishes, none repeated within a dish', () => {
    const seen = new Map<string, string>(); const dup: string[] = [];
    for (const d of dishes) { const own = new Set<string>(); for (const t of tipsOf(d)) { const k = t.trim(); if (own.has(k)) dup.push(d.id + ' within'); own.add(k); if (seen.has(k) && seen.get(k) !== d.id) dup.push(d.id + ' = ' + seen.get(k)); else seen.set(k, d.id); } }
    console.log('AUDIT tips duplicates', dup.length); expect(dup).toEqual([]);
  });
  it('no haram word in any tip', () => { const bad = dishes.filter((d) => tipsOf(d).some((t) => haramHit(t))).map((d) => d.id); expect(bad).toEqual([]); });
});
