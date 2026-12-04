import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { ProviderError } from '../../functions/_lib/errors';
import { mockValidRecipes } from '../../functions/_lib/mock';
import type { Env } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';

const env = (): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), PROVIDER_TIMEOUT_MS: '6000', OVERALL_TIMEOUT_MS: '15000' } as Env);
const valid = (i: { request: Parameters<typeof mockValidRecipes>[0]; count: number }) => ({ recipes: mockValidRecipes(i.request, i.count) });
const slow = (ms: number) => (i: never, o: { signal: AbortSignal }) => new Promise((res, rej) => {
  const t = setTimeout(() => res(valid(i)), ms);
  o.signal.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('aborted', 'TimeoutError')); });
});
const exhausted = () => new StubProvider('gem', 'm', [() => Promise.reject(new ProviderError('EXHAUSTED', 'rpd'))]);

describe('hedged chain timing (reviewer probes, f4f75e0)', () => {
  it('Groq parked; Workers AI answers validly at 7s; Gemini behind it exhausted -> does the user get the recipe?', async () => {
    const e = env();
    const groqDown = new StubProvider('groq', 'm', [() => Promise.reject(new ProviderError('EXHAUSTED', 'tpd'))]);
    const wai = new StubProvider('workersai', 'm', [slow(7000) as never]);
    const t0 = Date.now();
    const res = await handleGenerate(postGenerate(validBody({ count: 1 })), e, { providers: [groqDown, wai, exhausted()] });
    console.log('SCENARIO_A status', res.status, 'ms', Date.now() - t0, 'wai calls', wai.calls);
    expect(res.status).toBe(200); // slow but valid answer is not discarded
    expect(Date.now() - t0).toBeLessThan(15000);
  }, 30000);
  it('same, but Gemini is the only fallback and healthy -> served by Gemini inside 15s', async () => {
    const e = env();
    const wai = new StubProvider('workersai', 'm', [slow(7000) as never]);
    const gem = new StubProvider('gemini', 'm', [((i: never) => valid(i)) as never]);
    const t0 = Date.now();
    const res = await handleGenerate(postGenerate(validBody({ count: 1 })), e, { providers: [wai, gem] });
    console.log('SCENARIO_B status', res.status, 'ms', Date.now() - t0, 'wai calls', wai.calls, 'gem calls', gem.calls);
    expect(res.status).toBe(200);
    expect(Date.now() - t0).toBeLessThan(15000);
  }, 30000);
  it('first provider hangs forever, fallback healthy -> served after the 6s hedge', async () => {
    const hang = new StubProvider('workersai', 'm', [((_i: never, o: { signal: AbortSignal }) => new Promise((_r, rej) => o.signal.addEventListener('abort', () => rej(new DOMException('x', 'TimeoutError'))))) as never]);
    const gem = new StubProvider('gemini', 'm', [((i: never) => valid(i)) as never]);
    const t0 = Date.now();
    const res = await handleGenerate(postGenerate(validBody({ count: 1 })), env(), { providers: [hang, gem] });
    expect(res.status).toBe(200);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(5900);
    expect(Date.now() - t0).toBeLessThan(8000);
  }, 30000);
});

describe('hedge health reporting', () => {
  it('a hedge provider that fails with EXHAUSTED gets parked; the hedge is counted per day', async () => {
    const e = env();
    const slowFirst = new StubProvider('workersai', 'm', [slow(7000) as never]);
    const gem = exhausted();
    const res = await handleGenerate(postGenerate(validBody({ count: 1 })), e, { providers: [slowFirst, gem] });
    expect(res.status).toBe(200);
    const day = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10);
    expect(Number(await e.QUOTA_KV!.get(`m:hedge:${day}`))).toBe(1);
    const res2 = await handleGenerate(postGenerate(validBody({ count: 1 })), e, { providers: [new StubProvider('workersai', 'm', [((i: never) => valid(i)) as never]), gem] });
    expect(res2.status).toBe(200);
    expect(gem.calls).toBe(1); // parked after the first EXHAUSTED, not called again
  }, 30000);
});

describe('single-recipe contract v1.2: suggest-another deducts quota', () => {
  it('count=1 costs one quota unit; "suggest another" (count=1 + excluded names) costs one more and returns a different name; a failed one is refunded', async () => {
    const e = env();
    const prov = () => new StubProvider('p', 'm', [((i: never) => valid(i)) as never]);
    const r1 = await handleGenerate(postGenerate(validBody({ count: 1 })), e, { providers: [prov()] });
    expect(r1.status).toBe(200);
    const b1 = (await r1.json()) as { recipes: { name: string }[]; quota: { used: number } };
    expect(b1.recipes).toHaveLength(1);
    expect(b1.quota.used).toBe(1);
    const cookie = (r1.headers.get('set-cookie') ?? '').split(';')[0]!;
    const r2 = await handleGenerate(postGenerate(validBody({ count: 1, excludedRecipeNames: [b1.recipes[0]!.name] }), { cookie }), e, { providers: [prov()] });
    expect(r2.status).toBe(200);
    const b2 = (await r2.json()) as { recipes: { name: string }[]; quota: { used: number } };
    expect(b2.recipes[0]!.name).not.toBe(b1.recipes[0]!.name);
    expect(b2.quota.used).toBe(2);
    const down = new StubProvider('p', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'x'))]);
    const r3 = await handleGenerate(postGenerate(validBody({ count: 1 }), { cookie }), e, { providers: [down] });
    expect(r3.status).toBe(503);
    const q = (await r3.json()) as { quota?: { used: number } };
    void q;
    const r4 = await handleGenerate(postGenerate(validBody({ count: 1 }), { cookie }), e, { providers: [prov()] });
    expect(((await r4.json()) as { quota: { used: number } }).quota.used).toBe(3); // the failed request was refunded
  }, 30000);
});

describe('kv write counter', () => {
  it('flushes m:kvw:<day> every 20 counted writes', async () => {
    const e = env();
    const kv = e.QUOTA_KV!;
    for (let n = 0; n < 12; n += 1) {
      const r = await handleGenerate(postGenerate(validBody({ count: 1 }), {}), e, { providers: [new StubProvider('p', 'm', [((i: never) => valid(i)) as never])] });
      expect([200, 429]).toContain(r.status);
    }
    const day = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10);
    expect(Number(await kv.get(`m:kvw:${day}`))).toBeGreaterThanOrEqual(20);
  }, 30000);
});
