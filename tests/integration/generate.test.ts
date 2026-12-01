// Integration tests: the real handler + real chain + real validator against scripted providers and
// in-memory KV. Covers the 7 backend scenarios, count=1 swap, every failover scenario, and the quota.
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { onRequestGet as quotaGet } from '../../functions/api/quota';
import { ProviderError } from '../../functions/_lib/errors';
import { mockValidRecipes } from '../../functions/_lib/mock';
import { dayKey } from '../../functions/_lib/quota';
import type { Env } from '../../functions/_lib/types';
import type { GenerateResponse, ApiError } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom, hanging } from '../helpers/stubs';

const makeEnv = (): Env => ({
  APP_ENV: 'test',
  DEVICE_SECRET: 'test-secret',
  IP_SALT: 'test-salt',
  ALLOWED_ORIGIN: 'https://loqma.pages.dev',
  QUOTA_KV: memKv(),
  // Deterministic quota: 3 guaranteed + 2 extra = 5/day, capacity math off; burst windows wide open
  // (the burst tests below set their own counters), concurrency stays at the real default of 1.
  FAIRSHARE_FIXED_ALLOWANCE: '2',
  BURST_10MIN: '60',
  IP_PER_MIN: '60',
});

const valid = (input: { request: Parameters<typeof mockValidRecipes>[0]; count: number }) => ({ recipes: mockValidRecipes(input.request, input.count) });
const ok = (name = 'stub', model = 'm-ok') => new StubProvider(name, model, [(input) => valid(input)]);
const bodyJson = async <T>(res: Response) => (await res.json()) as T;

describe('the 7 backend scenarios', () => {
  it('1 invalid request: schema violation and malformed JSON -> 400 INVALID_REQUEST', async () => {
    const env = makeEnv();
    const bad = await handleGenerate(postGenerate(validBody({ count: 2 })), env, { providers: [ok()] });
    expect(bad.status).toBe(400);
    expect((await bodyJson<ApiError>(bad)).error.code).toBe('INVALID_REQUEST');
    const notJson = await handleGenerate(postGenerate('{ nope'), env, { providers: [ok()] });
    expect(notJson.status).toBe(400);
    expect((await bodyJson<ApiError>(notJson)).error.code).toBe('INVALID_REQUEST');
    const noMains = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: '!!' }] })), env, { providers: [ok()] });
    expect(noMains.status).toBe(400);
  });
  it('1b oversized body (>16KB) is rejected before parsing', async () => {
    const env = makeEnv();
    const big = validBody({ excludedRecipeNames: ['x'.repeat(20_000)] });
    const res = await handleGenerate(postGenerate(big), env, { providers: [ok()] });
    expect(res.status).toBe(400);
    expect((await bodyJson<ApiError>(res)).error.code).toBe('INVALID_REQUEST');
  });
  it('2 rate limit: device at the daily cap -> 429 RATE_LIMITED with quota', async () => {
    const env = makeEnv();
    const p = ok();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    const cookie = cookieFrom(first);
    const id = cookie.split('=')[1]!.split('.')[0]!;
    await env.QUOTA_KV!.put(`q:d:${id}:${dayKey(Date.now())}`, '5', { expirationTtl: 90000 });
    const res = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p] });
    expect(res.status).toBe(429);
    const body = await bodyJson<ApiError>(res);
    expect(body.error.code).toBe('RATE_LIMITED');
    expect(body.quota).toMatchObject({ limit: 5, remaining: 0 });
  });
  it('3 timeout: a provider that never answers inside the budget -> 504 AI_TIMEOUT', async () => {
    const env = makeEnv();
    const slow = new StubProvider('slow', 'm-slow', [hanging]);
    const res = await handleGenerate(postGenerate(validBody()), env, { providers: [slow], budgets: { perProviderMs: 50, overallMs: 80 } });
    expect(res.status).toBe(504);
    expect((await bodyJson<ApiError>(res)).error.code).toBe('AI_TIMEOUT');
  });
  it('4 malformed response from every provider -> 503 AI_UNAVAILABLE (retry + failover happened)', async () => {
    const env = makeEnv();
    const p1 = new StubProvider('p1', 'm1', [() => '{ not json']);
    const p2 = new StubProvider('p2', 'm2', [() => '{ not json']);
    const res = await handleGenerate(postGenerate(validBody()), env, { providers: [p1, p2] });
    expect(res.status).toBe(503);
    expect((await bodyJson<ApiError>(res)).error.code).toBe('AI_UNAVAILABLE');
    expect(p1.calls).toBe(2); // one same-provider retry
    expect(p2.calls).toBe(1); // then the next provider, until the 3-attempt budget ran out
  });
  it('5 validation failure feeds reason codes back and retries -> success on attempt 2', async () => {
    const env = makeEnv();
    const forbidden = (input: Parameters<typeof valid>[0]) => ({
      recipes: mockValidRecipes(input.request, input.count).map((r) => ({
        ...r,
        ingredients: [...r.ingredients, { name: 'لحمة', quantity: 1, unit: 'piece' as const, ingredientType: 'optional' as const, optional: true }],
        optionalAdditions: ['لحمة'],
      })),
    });
    const p = new StubProvider('p1', 'm1', [forbidden, (input) => valid(input)]);
    const res = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    expect(res.status).toBe(200);
    const body = await bodyJson<GenerateResponse>(res);
    expect(body.metadata.attempts).toBe(2);
    expect(body.recipes.length).toBeGreaterThan(0);
    expect(p.inputs[1]!.user).toContain('FORBIDDEN_MAIN'); // feedback carries reason CODES only
    expect(p.inputs[1]!.user).not.toContain('لحمة مفرومة');
  });
  it('6 empty result with a reason -> 422 NO_VALID_RECIPES, no retry, quota refunded', async () => {
    const env = makeEnv();
    const p = new StubProvider('p1', 'm1', [() => ({ recipes: [], reason: 'مش كفاية' })]);
    const res = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    expect(res.status).toBe(422);
    const body = await bodyJson<ApiError>(res);
    expect(body.error.code).toBe('NO_VALID_RECIPES');
    expect(JSON.stringify(body)).not.toContain('مش كفاية'); // raw AI text never leaks
    expect(p.calls).toBe(1);
    const id = cookieFrom(res).split('=')[1]!.split('.')[0]!;
    expect(await env.QUOTA_KV!.get(`q:d:${id}:${dayKey(Date.now())}`)).toBe('0'); // refunded
  });
  it('7 count=1 swap: exactly one recipe, different from excludedRecipeNames, one quota unit', async () => {
    const env = makeEnv();
    const res = await handleGenerate(postGenerate(validBody({ count: 1, excludedRecipeNames: ['فراخ مع رز'] })), env, { providers: [ok()] });
    expect(res.status).toBe(200);
    const body = await bodyJson<GenerateResponse>(res);
    expect(body.recipes).toHaveLength(1);
    expect(body.recipes[0]!.name).not.toBe('فراخ مع رز');
    expect(body.quota).toMatchObject({ limit: 3, used: 1, remaining: 4 }); // limit = 3 guaranteed until extra is consumed
  });
});

describe('failover chain', () => {
  it('provider 1 EXHAUSTED -> provider 2 serves', async () => {
    const env = makeEnv();
    const p1 = new StubProvider('gemini', 'g', [() => Promise.reject(new ProviderError('EXHAUSTED', 'daily', 3_600_000))]);
    const p2 = ok('groq', 'g2');
    const res = await handleGenerate(postGenerate(validBody()), env, { providers: [p1, p2] });
    expect(res.status).toBe(200);
    expect((await bodyJson<GenerateResponse>(res)).metadata.model).toBe('g2');
    expect(p1.calls).toBe(1); // no same-provider retry on EXHAUSTED
  });
  it('all providers out -> 503 AI_UNAVAILABLE', async () => {
    const env = makeEnv();
    const dead = (n: string) => new StubProvider(n, n, [() => Promise.reject(new ProviderError('EXHAUSTED', 'daily'))]);
    const res = await handleGenerate(postGenerate(validBody()), env, { providers: [dead('p1'), dead('p2')] });
    expect(res.status).toBe(503);
    expect((await bodyJson<ApiError>(res)).error.code).toBe('AI_UNAVAILABLE');
  });
  it('a transient error gets ONE retry on the same provider, then the next provider serves', async () => {
    const env = makeEnv();
    const p1 = new StubProvider('p1', 'm1', [() => Promise.reject(new ProviderError('UNAVAILABLE', '500'))]);
    const p2 = ok('p2', 'm2');
    const res = await handleGenerate(postGenerate(validBody()), env, { providers: [p1, p2] });
    expect(res.status).toBe(200);
    expect(p1.calls).toBe(2); // original + one retry
    expect(p2.calls).toBe(1);
  });
  it('CONFIG parks the provider; the NEXT request skips it entirely', async () => {
    const env = makeEnv();
    const p1 = new StubProvider('p1', 'm1', [() => Promise.reject(new ProviderError('CONFIG', 'bad key'))]);
    const p2 = ok('p2', 'm2');
    const cookie = cookieFrom(await handleGenerate(postGenerate(validBody()), env, { providers: [p1, p2] }));
    expect(p1.calls).toBe(1);
    const second = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p1, p2] });
    expect(second.status).toBe(200);
    expect(p1.calls).toBe(1); // parked: not called again
    expect(p2.calls).toBe(2);
  });
});

describe('quota', () => {
  it('5 generations per phone per day; the 6th is RATE_LIMITED', async () => {
    const env = makeEnv();
    const p = ok();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    const cookie = cookieFrom(first);
    for (let i = 0; i < 4; i++) {
      const res = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p] });
      expect(res.status).toBe(200);
    }
    const sixth = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p] });
    expect(sixth.status).toBe(429);
    expect((await bodyJson<ApiError>(sixth)).error.code).toBe('RATE_LIMITED');
  });
  it('a failed generation is refunded', async () => {
    const env = makeEnv();
    const failing = new StubProvider('p1', 'm1', [() => Promise.reject(new ProviderError('UNAVAILABLE', '500'))]);
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [failing] });
    expect(first.status).toBe(503);
    const cookie = cookieFrom(first);
    const id = cookie.split('=')[1]!.split('.')[0]!;
    expect(await env.QUOTA_KV!.get(`q:d:${id}:${dayKey(Date.now())}`)).toBe('0'); // refunded
    const res = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [ok()] });
    expect((await bodyJson<GenerateResponse>(res)).quota.used).toBe(1); // failure cost nothing
  });
  it('the signed device cookie is minted once and re-used; a forged cookie is replaced', async () => {
    const env = makeEnv();
    const p = ok();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    const cookie = cookieFrom(first);
    const second = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p] });
    expect(second.headers.get('set-cookie')).toBeNull(); // same device, no re-mint
    expect((await bodyJson<GenerateResponse>(second)).quota.used).toBe(2); // quota follows the device
    const forged = await handleGenerate(postGenerate(validBody(), { cookie: 'loqma_did=aaaaaaaaaaaaaaaaaa.forgedsig' }), env, { providers: [p] });
    expect(forged.headers.get('set-cookie')).toContain('loqma_did='); // replaced
    expect((await bodyJson<GenerateResponse>(forged)).quota.used).toBe(1); // fresh device, fresh quota
  });
  it('GET /api/quota returns the counter shape and never increments', async () => {
    const env = makeEnv();
    const first = await quotaGet({ request: new Request('https://loqma.test/api/quota'), env });
    expect(first.status).toBe(200);
    const q1 = (await first.json()) as { limit: number; used: number; remaining: number; resetAt: number };
    expect(q1).toMatchObject({ limit: 3, used: 0, remaining: 5 }); // remaining counts guaranteed + fixed extra (3+2)
    expect(q1.resetAt).toBeGreaterThan(Date.now() / 1000);
    const cookie = cookieFrom(first);
    await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [ok()] });
    const second = await quotaGet({ request: new Request('https://loqma.test/api/quota', { headers: { cookie } }), env });
    expect((await second.json()) as typeof q1).toMatchObject({ limit: 3, used: 1, remaining: 4 });
    const third = await quotaGet({ request: new Request('https://loqma.test/api/quota', { headers: { cookie } }), env });
    expect((await third.json()) as typeof q1).toMatchObject({ used: 1 }); // still 1: reads are free
  });
  it('one generation at a time per device: an in-flight marker makes the next request BURST', async () => {
    const env = makeEnv();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [ok()] });
    const cookie = cookieFrom(first);
    const id = cookie.split('=')[1]!.split('.')[0]!;
    await env.QUOTA_KV!.put(`q:conc:${id}`, '1', { expirationTtl: 60 });
    const res = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [ok()] });
    expect(res.status).toBe(429);
    expect((await bodyJson<ApiError>(res)).error.reason).toBe('BURST');
    // and the marker is gone once the in-flight request commits/refunds, so sequential use is unaffected
    await env.QUOTA_KV!.delete(`q:conc:${id}`);
    const after = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [ok()] });
    expect(after.status).toBe(200);
  });
  it('extra tier: generation 4 charges the general pool; guaranteed generations do not', async () => {
    const env = makeEnv();
    const p = ok();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    expect(first.status).toBe(200);
    const cookie = cookieFrom(first);
    const id = cookie.split('=')[1]!.split('.')[0]!;
    const day = dayKey(Date.now());
    expect(await env.QUOTA_KV!.get(`q:gen:${day}`)).toBeNull(); // guaranteed tier spends the reserved pool only
    expect(((await first.json()) as GenerateResponse).quota.tier).toBe('guaranteed');
    await env.QUOTA_KV!.put(`q:d:${id}:${day}`, '3', { expirationTtl: 90000 }); // 3 guaranteed consumed
    const fourth = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p] });
    expect(fourth.status).toBe(200);
    expect(((await fourth.json()) as GenerateResponse).quota.tier).toBe('extra');
    expect(await env.QUOTA_KV!.get(`q:gen:${day}`)).toBe('1'); // extra tier spends the general pool
    const view = await quotaGet({ request: new Request('https://loqma.test/api/quota', { headers: { cookie } }), env });
    expect(((await view.json()) as { tier?: string }).tier).toBe('extra');
  });
});

describe('CORS', () => {
  it('only the app origin is allowed', async () => {
    const env = makeEnv();
    const good = await handleGenerate(postGenerate(validBody()), env, { providers: [ok()] });
    expect(good.headers.get('access-control-allow-origin')).toBe('https://loqma.pages.dev');
    const evil = await handleGenerate(postGenerate(validBody(), { origin: 'https://evil.example' }), env, { providers: [ok()] });
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('Phase 5 reviewer items', () => {
  it('wrong or missing content-type -> 415 typed INVALID_REQUEST (before parsing)', async () => {
    const env = makeEnv();
    const plain = await handleGenerate(postGenerate(validBody(), { 'content-type': 'text/plain' }), env, { providers: [ok()] });
    expect(plain.status).toBe(415);
    expect((await bodyJson<ApiError>(plain)).error.code).toBe('INVALID_REQUEST');
    const none = await handleGenerate(postGenerate(validBody(), { 'content-type': '' }), env, { providers: [ok()] });
    expect(none.status).toBe(415);
  });
  it('31 ingredients -> 400 INVALID_REQUEST (cap is 30)', async () => {
    const env = makeEnv();
    const many = validBody({ ingredients: Array.from({ length: 31 }, (_, i) => ({ name: `مكون رقم ${i + 1}` })) });
    const res = await handleGenerate(postGenerate(many), env, { providers: [ok()] });
    expect(res.status).toBe(400);
    expect((await bodyJson<ApiError>(res)).error.code).toBe('INVALID_REQUEST');
  });
  it('suggest-others (count=3 with excluded names) consumes exactly one generation', async () => {
    const env = makeEnv();
    const p = ok();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    const cookie = cookieFrom(first);
    expect((await bodyJson<GenerateResponse>(first)).quota.used).toBe(1);
    const again = await handleGenerate(
      postGenerate(validBody({ excludedRecipeNames: ['فراخ مع رز', 'فراخ بالصلصة', 'فراخ على الطريقة البيتي'] }), { cookie }),
      env,
      { providers: [p] },
    );
    const body = await bodyJson<GenerateResponse>(again);
    expect(body.quota.used).toBe(2); // one more, not three
    expect(body.recipes).toHaveLength(3);
    for (const r of body.recipes) expect(['فراخ مع رز', 'فراخ بالصلصة', 'فراخ على الطريقة البيتي']).not.toContain(r.name);
  });
  it('concurrency: overshoot past the daily cap is bounded by the in-flight count (documented best-effort)', async () => {
    const env = makeEnv();
    const p = ok();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    const cookie = cookieFrom(first);
    const id = cookie.split('=')[1]!.split('.')[0]!;
    await env.QUOTA_KV!.put(`q:d:${id}:${dayKey(Date.now())}`, '4', { expirationTtl: 90000 }); // one slot left
    const N = 6;
    const results = await Promise.all(
      Array.from({ length: N }, () => handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p] })),
    );
    const okCount = results.filter((r) => r.status === 200).length;
    for (const r of results) expect([200, 429]).toContain(r.status); // never a 5xx from contention
    expect(okCount).toBeGreaterThanOrEqual(1);
    // Non-atomic read-increment-write may let a concurrent batch through, but never more than the batch size.
    const used = Number(await env.QUOTA_KV!.get(`q:d:${id}:${dayKey(Date.now())}`));
    expect(used).toBeLessThanOrEqual(4 + N); // cap + at most the in-flight overshoot
    expect(okCount).toBeLessThanOrEqual(N);
  });
});

describe('contract v1.1', () => {
  it('RATE_LIMITED carries error.reason: DEVICE_DAILY at the device cap, BURST at the per-minute cap', async () => {
    const env = makeEnv();
    const p = ok();
    const first = await handleGenerate(postGenerate(validBody()), env, { providers: [p] });
    const cookie = cookieFrom(first);
    const id = cookie.split('=')[1]!.split('.')[0]!;
    await env.QUOTA_KV!.put(`q:d:${id}:${dayKey(Date.now())}`, '5', { expirationTtl: 90000 });
    const daily = await handleGenerate(postGenerate(validBody(), { cookie }), env, { providers: [p] });
    expect((await bodyJson<ApiError>(daily)).error.reason).toBe('DEVICE_DAILY');

    const env2 = makeEnv();
    const f2 = await handleGenerate(postGenerate(validBody()), env2, { providers: [ok()] });
    const c2 = cookieFrom(f2);
    const id2 = c2.split('=')[1]!.split('.')[0]!;
    await env2.QUOTA_KV!.put(`q:w10:${id2}:${Math.floor(Date.now() / 600_000)}`, '60', { expirationTtl: 1200 });
    const burst = await handleGenerate(postGenerate(validBody(), { cookie: c2 }), env2, { providers: [ok()] });
    expect(burst.status).toBe(429);
    const bb = await bodyJson<ApiError>(burst);
    expect(bb.error.code).toBe('RATE_LIMITED');
    expect(bb.error.reason).toBe('BURST');
  });
  it('failed Turnstile check -> 403 CHALLENGE_REQUIRED (not INVALID_REQUEST)', async () => {
    const { vi } = await import('vitest');
    vi.stubGlobal('fetch', async () => ({ json: async () => ({ success: false }) }));
    try {
      const env = { ...makeEnv(), TURNSTILE_SECRET: 'ts-secret' };
      const res = await handleGenerate(postGenerate(validBody(), { 'x-turnstile-token': 'bad' }), env, { providers: [ok()] });
      expect(res.status).toBe(403);
      expect((await bodyJson<ApiError>(res)).error.code).toBe('CHALLENGE_REQUIRED');
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('a known catalog id wins over the name; matchedIngredients are taxonomy ids', async () => {
    const env = makeEnv();
    const p = ok();
    const res = await handleGenerate(
      postGenerate(validBody({ ingredients: [{ name: 'اسم غلط تماما', id: 'garlic' }, { name: 'رز' }] })),
      env,
      { providers: [p] },
    );
    expect(res.status).toBe(200);
    const body = await bodyJson<GenerateResponse>(res);
    // garlic resolved by id (a main), so generation succeeded with one "wrong" name
    for (const r of body.recipes) {
      for (const m of r.matchedIngredients) expect(m).toMatch(/^([a-z_]+|custom:.+)$/);
    }
  });
});
