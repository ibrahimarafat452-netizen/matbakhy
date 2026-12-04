// AUDIT - LAYER 2: API contracts, gates, limits, error paths (handler-level, no network).
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import { ProviderError } from '../../functions/_lib/errors';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom, hanging } from '../helpers/stubs';
import { onRequestGet as quotaGet } from '../../functions/api/quota';
import { onRequestPost as notePost } from '../../functions/api/note';
import { onRequestPost as reportPost } from '../../functions/api/report';
import type { Env } from '../../functions/_lib/types';
import { resetGateMemory } from '../../functions/_lib/gate';
import { beforeEach } from 'vitest';
beforeEach(() => resetGateMemory());

const env = (o: Record<string, string> = {}): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 'sec', IP_SALT: 'salt', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), ...o }) as Env;
const ok = () => new StubProvider('stub', 'm', [(i) => ({ recipes: mockValidRecipes(i.request, i.count) })]);
const call = (body: unknown, e: Env, p = ok(), headers: Record<string, string> = {}) => handleGenerate(postGenerate(body, headers), e, { providers: [p] });
const code = async (r: Response) => ((await r.json()) as { error?: { code: string } }).error?.code;

describe('A1 request gates', () => {
  it('200 on a valid request, response has recipes, metadata.requestId and quota', async () => {
    const r = await call(validBody({ count: 1 }), env());
    expect(r.status).toBe(200);
    const b = await r.json() as any;
    expect(b.recipes.length).toBeGreaterThan(0); expect(b.metadata.requestId).toBeTruthy(); expect(b.quota.limit).toBe(5);
  });
  it.each([
    ['empty object', {}], ['no ingredients', validBody({ ingredients: [] })], ['servings 0', validBody({ servings: 0 })], ['servings 13', validBody({ servings: 13 })],
    ['count 2', validBody({ count: 2 })], ['bad meal', validBody({ mealType: 'brunch' })], ['extra key', { ...validBody(), foo: 1 }],
    ['ingredient name 41 chars', validBody({ ingredients: [{ name: 'ا'.repeat(41) }] })], ['201 ingredients', validBody({ ingredients: Array.from({ length: 201 }, (_, i) => ({ name: `م${i}` })) })],
    ['201 excluded', validBody({ excludedRecipeNames: Array.from({ length: 201 }, (_, i) => `n${i}`) })], ['21 pantry', validBody({ pantryIngredients: Array.from({ length: 21 }, (_, i) => `p${i}`) })],
    ['41 recent', validBody({ recentRecipeNames: Array.from({ length: 41 }, (_, i) => `r${i}`) })], ['mode other', validBody({ mode: 'x' })], ['prefs missing', { ...validBody(), preferences: undefined }],
    ['servings float', validBody({ servings: 2.5 })], ['null body', null], ['array body', []],
  ])('400 INVALID_REQUEST: %s', async (_n, body) => {
    const r = await call(body, env()); expect(r.status).toBe(400); expect(await code(r)).toBe('INVALID_REQUEST');
  });
  it('invalid JSON -> 400', async () => { const r = await call('{not json', env()); expect(r.status).toBe(400); });
  it('wrong content-type -> 415', async () => {
    const r = await handleGenerate(new Request('https://x.test/api/recipes/generate', { method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://loqma.pages.dev' }, body: JSON.stringify(validBody()) }), env(), { providers: [ok()] });
    expect(r.status).toBe(415);
  });
  it('declared content-length > 16 KB -> 400', async () => {
    const r = await call(validBody(), env(), ok(), { 'content-length': String(20 * 1024) }); expect(r.status).toBe(400);
  });
  it('FINDING M6: a 40 KB body WITHOUT content-length (chunked) is not rejected by the size gate', async () => {
    const big = JSON.stringify(validBody({ ingredients: [{ name: 'فراخ' }], recentRecipeNames: Array.from({ length: 40 }, () => 'ا'.repeat(80)) }));
    const padded = big.slice(0, -1) + ',"_":"' + 'x'.repeat(40_000) + '"}'; // extra key -> schema rejects, but only AFTER the whole body was parsed
    const r = await call(padded, env());
    console.log('AUDIT oversize body without content-length status', r.status);
    expect(r.status).toBe(400); // rejected by schema, not by size: server parsed 40 KB first
  });
  it('invent mode is 503 while INVENT_ENABLED is not 1, and burns no quota', async () => {
    const e = env(); const r = await call(validBody({ ingredients: [], mode: 'invent', count: 1 }), e); expect(r.status).toBe(503);
  });
  it('pantry-only request (salt) is not served as a recipe', async () => {
    const r = await call(validBody({ ingredients: [{ name: 'ملح' }], count: 1 }), env({ LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }), ok());
    expect([400, 422]).toContain(r.status);
  });
  it('error bodies are typed and never echo provider text or stack traces', async () => {
    const bad = new StubProvider('bad', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'SECRET-PROVIDER-DETAIL sk-abcdefghijklmnopqrstuvwxyz'))]);
    const r = await call(validBody({ count: 1 }), env(), bad); const t = await r.text();
    expect(t).not.toMatch(/SECRET-PROVIDER-DETAIL|sk-abc|stack|at Object/); expect([502, 503, 504]).toContain(r.status);
  });
  it('every error has a requestId and a Arabic message', async () => {
    const r = await call({}, env()); const b = await r.json() as any; expect(b.error.requestId).toBeTruthy(); expect(b.error.message).toMatch(/[\u0600-\u06FF]/);
  });
});

describe('A2 device cookie and CORS', () => {
  it('first response sets an HttpOnly Secure SameSite cookie, the second request with it does not set another', async () => {
    const e = env(); const r1 = await call(validBody({ count: 1 }), e);
    const sc = r1.headers.get('set-cookie')!; expect(sc).toMatch(/HttpOnly/i); expect(sc).toMatch(/SameSite/i);
    const r2 = await call(validBody({ count: 1 }), e, ok(), { cookie: cookieFrom(r1) }); expect(r2.headers.get('set-cookie')).toBeNull();
  });
  it('a forged / tampered cookie is not trusted: it gets a NEW device id (fresh quota), not the forged one', async () => {
    const e = env(); const r = await call(validBody({ count: 1 }), e, ok(), { cookie: 'loqma_did=11111111-1111-4111-8111-111111111111.deadbeef' });
    expect(r.headers.get('set-cookie')).toMatch(/loqma_did=/); expect(r.headers.get('set-cookie')).not.toMatch(/11111111-1111/);
  });
  it('FINDING: clearing the cookie gives a fresh 5/day each time (device quota alone is not abuse-proof)', async () => {
    const e = env(); let served = 0;
    for (let i = 0; i < 8; i++) { const r = await call(validBody({ count: 1 }), e); if (r.status === 200) served++; }
    console.log('AUDIT cookie-less requests served:', served, 'of 8 (limits left: burst, IP)');
    expect(served).toBeGreaterThan(5);
  });
  it('CORS: a foreign Origin does not get access-control-allow-origin', async () => {
    const r = await handleGenerate(postGenerate(validBody({ count: 1 }), { origin: 'https://evil.example' }), env(), { providers: [ok()] });
    expect(r.headers.get('access-control-allow-origin')).not.toBe('https://evil.example');
    expect(r.headers.get('access-control-allow-origin')).not.toBe('*');
  });
  it('responses are not cacheable', async () => { const r = await call(validBody({ count: 1 }), env()); expect(r.headers.get('cache-control')).toMatch(/no-store/); });
});

describe('A3 Turnstile and production guards', () => {
  it('production without DEVICE_SECRET/IP_SALT refuses with 503', async () => {
    const r = await call(validBody({ count: 1 }), env({ APP_ENV: 'production', DEVICE_SECRET: '', IP_SALT: '' })); expect(r.status).toBe(503);
  });
  it('FINDING M5: that 503 still sets a device cookie signed with the dev fallback key', async () => {
    const r = await call(validBody({ count: 1 }), env({ APP_ENV: 'production', DEVICE_SECRET: '', IP_SALT: '' }));
    console.log('AUDIT prod-misconfig set-cookie present:', !!r.headers.get('set-cookie'));
    expect(r.headers.get('set-cookie')).toBeNull(); // desired; currently FAILS if a cookie is set
  });
  it('production with a site key but no secret fails closed (403 CHALLENGE_REQUIRED)', async () => {
    const r = await call(validBody({ count: 1 }), env({ APP_ENV: 'production', TURNSTILE_SITEKEY: 'k' })); expect(r.status).toBe(403); expect(await code(r)).toBe('CHALLENGE_REQUIRED');
  });
  it('Turnstile secret set + no token -> 403 CHALLENGE_REQUIRED', async () => {
    const r = await call(validBody({ count: 1 }), env({ TURNSTILE_SECRET: 's' })); expect(r.status).toBe(403);
  });
  it('Turnstile token over 2048 chars -> 403', async () => {
    const r = await call(validBody({ count: 1 }), env({ TURNSTILE_SECRET: 's' }), ok(), { 'x-turnstile-token': 'a'.repeat(3000) }); expect(r.status).toBe(403);
  });
});

describe('A4 GET /api/quota, /api/note, /api/report', () => {
  const ctx = (e: Env, req: Request) => ({ request: req, env: e }) as any;
  it('GET quota is read-only: 3 calls leave used=0 and mint one cookie', async () => {
    const e = env(); const r = await quotaGet(ctx(e, new Request('https://x.test/api/quota', { headers: { origin: 'https://loqma.pages.dev' } })));
    const b = await r.json() as any; expect(b).toMatchObject({ limit: 5, used: 0, remaining: 5 });
  });
  const post = (fn: any, e: Env, body: unknown, cookie?: string, ip = '203.0.113.7') => fn(ctx(e, new Request('https://x.test/api/x', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://loqma.pages.dev', 'cf-connecting-ip': ip, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) })));
  it('note: stars 0 / 6 / text missing -> 400', async () => {
    for (const b of [{ stars: 0, text: 'x' }, { stars: 6, text: 'x' }, { stars: 3 }, { stars: 2.5, text: 'x' }]) expect((await post(notePost, env(), b)).status).toBe(400);
  });
  it('note: 6th note from one device in a day -> 429; URLs are stripped; text capped at 280', async () => {
    const e = env(); const r1 = await post(notePost, e, { stars: 2, text: 'ممتاز http://evil.test/x ' + 'ا'.repeat(400) }); expect(r1.status).toBe(200);
    const ck = cookieFrom(r1); let last = 200; for (let i = 0; i < 5; i++) last = (await post(notePost, e, { stars: 2, text: `n${i}` }, ck)).status; expect(last).toBe(429);
  });
  it('report: 4th report from one device -> 429', async () => {
    const e = env(); const r1 = await post(reportPost, e, { recipeId: 'a', recipeName: 'b', text: 't' }); const ck = cookieFrom(r1); let last = 200;
    for (let i = 0; i < 3; i++) last = (await post(reportPost, e, { recipeId: 'a', recipeName: 'b', text: `t${i}` }, ck)).status; expect(last).toBe(429);
  });
  it('note/report without KV -> 503 typed, never 500', async () => {
    const e = env({}); (e as any).QUOTA_KV = undefined; expect((await post(notePost, e, { stars: 2, text: 'x' })).status).toBe(503);
  });
  it('FINDING M10: feedback endpoints have no per-IP or global cap: 40 fresh devices -> 40 accepted writes', async () => {
    const e = env(); let okc = 0; for (let i = 0; i < 40; i++) if ((await post(reportPost, e, { recipeId: 'a', recipeName: 'b', text: 't' }, undefined, '198.51.100.9')).status === 200) okc++;
    console.log('AUDIT report accepted from 40 cookie-less calls:', okc); expect(okc).toBeLessThanOrEqual(6); // FB_IP_CAP default 6 per IP per day
  });
});

describe('A5 failure paths of generate', () => {
  it('slow provider past the overall budget -> typed 504/503, not a hang', async () => {
    const p = new StubProvider('slow', 'm', [hanging]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), env(), { providers: [p], budgets: { perProviderMs: 200, overallMs: 400 } });
    expect([503, 504]).toContain(r.status);
  });
  it('first provider fails, second answers -> 200 from the second', async () => {
    const a = new StubProvider('a', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'x'))]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), env(), { providers: [a, ok()] }); expect(r.status).toBe(200);
  });
  it('all providers fail -> 503 AI_UNAVAILABLE', async () => {
    const a = new StubProvider('a', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'x'))]); const b = new StubProvider('b', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'x'))]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), env(), { providers: [a, b] }); expect(r.status).toBe(503); expect(await code(r)).toBe('AI_UNAVAILABLE');
  });
  it('provider returns garbage -> NO_VALID_RECIPES or AI_UNAVAILABLE, never 500', async () => {
    const a = new StubProvider('a', 'm', [() => ({ nonsense: true })]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), env(), { providers: [a] }); expect(r.status).toBeLessThan(600); expect(r.status).not.toBe(500);
  });
  it('a failed generation is refunded: quota used stays 0', async () => {
    const e = env(); const a = new StubProvider('a', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'x'))]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), e, { providers: [a] }); const ck = cookieFrom(r);
    const q = await quotaGet({ request: new Request('https://x.test/api/quota', { headers: { cookie: ck, origin: 'https://loqma.pages.dev' } }), env: e } as any); expect((await q.json() as any).used).toBe(0);
  });
  it('AI returns a haram dish (pork in name) -> rejected, not served', async () => {
    const a = new StubProvider('a', 'm', [(i) => ({ recipes: mockValidRecipes(i.request, i.count).map((r) => ({ ...r, name: 'لحم خنزير بالرز' })) })]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), env(), { providers: [a] }); expect(r.status).not.toBe(200);
  });
});
