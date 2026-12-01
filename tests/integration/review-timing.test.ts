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
