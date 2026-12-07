import { describe, expect, it } from 'vitest';
import { reserve } from '../../functions/_lib/quota';
import type { Env, KV } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';

const counting = () => { const kv = memKv(); let puts = 0; const w: KV = { get: (k) => kv.get(k), put: (k, v, o) => { puts += 1; return kv.put(k, v, o); }, delete: (k) => kv.delete(k) }; return { kv: w, puts: () => puts }; };
const now = Date.parse('2026-12-02T10:00:00Z');
const env = (o: Record<string, string> = {}) => ({ APP_ENV: 'test', QUOTA_PER_DAY: '3', ...o }) as unknown as Env;

describe('lean KV quota mode', () => {
  it('uses 3 KV writes for a first generation and 3 for the next (no reservation key, no burst key)', async () => {
    const c = counting(); const e = env({ QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '400' });
    await reserve(c.kv, 'devA', 'ipA', e, now);
    expect(c.puts()).toBe(3); // device + ip + global
    const before = c.puts();
    await reserve(c.kv, 'devA', 'ipA', e, now);
    // item 26 (Ibrahim 2026-12-07): the IP counter is written on EVERY generation, so the network cap is a real ceiling.
    // This expectation changed from 2 to 3 with that decision: before it, only a device's first generation of the day
    // touched the IP counter.
    expect(c.puts() - before).toBe(3); // device + ip + global
  });
  it('default mode keeps the old behaviour (more writes)', async () => {
    const c = counting();
    await reserve(c.kv, 'devB', 'ipB', env(), now);
    expect(c.puts()).toBe(4); // device, ip, burst, reservation
  });
  it('refund is idempotent and restores device + global', async () => {
    const c = counting(); const e = env({ QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '400' });
    const r = await reserve(c.kv, 'devC', 'ipC', e, now);
    await r.refund(); await r.refund();
    const r2 = await reserve(c.kv, 'devC', 'ipC', e, now);
    expect(r2.quota.used).toBe(1);
  });
  it('newcomer reserve: past the extras cap only a first generation of the day passes', async () => {
    const kv = memKv(); const e = env({ QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '4', GLOBAL_EXTRAS_CAP: '2' });
    expect((await reserve(kv, 'd1', 'i1', e, now)).ok).toBe(true); // global 1
    expect((await reserve(kv, 'd1', 'i1', e, now)).ok).toBe(true); // extra, global 2
    const extra = await reserve(kv, 'd1', 'i1', e, now); // extra at the extras cap
    expect(extra.ok).toBe(false); expect(extra.reason).toBe('global');
    expect((await reserve(kv, 'd2', 'i2', e, now)).ok).toBe(true); // newcomer still passes, global 3
    expect((await reserve(kv, 'd3', 'i3', e, now)).ok).toBe(true); // global 4
    expect((await reserve(kv, 'd4', 'i4', e, now)).ok).toBe(false); // global cap
  });
  it('a failing KV write fails CLOSED: an unmetered generation is never served (auditor R6)', async () => {
    // Free KV allows 1,000 writes/day; once the budget is gone every counter write throws while reads still work. The
    // in-isolate counter alone cannot cap a device across isolates, so the AI path must refuse instead of spending a
    // real provider call with no cap behind it. The library path never reaches reserve(), so it keeps serving.
    const base = memKv(); const broken: KV = { get: (k) => base.get(k), put: () => Promise.reject(new Error('limit')), delete: (k) => base.delete(k) };
    const e = env();
    const r = await reserve(broken, 'devZ', 'ipZ', e, now);
    expect(r.ok).toBe(false); expect(r.reason).toBe('unmetered');
  });
});

import { classifyHttp } from '../../functions/_lib/classify';
import { buildProviders } from '../../functions/_lib/providers';
describe('openrouter adapter', () => {
  it('upstream shared-pool 429 is a short RATE_LIMIT, the free-model daily limit is EXHAUSTED until UTC midnight', () => {
    const up = classifyHttp('openrouter', 429, undefined, JSON.stringify({ error: { message: 'Provider returned error', code: 429, metadata: { raw: 'x is temporarily rate-limited upstream', provider_error_code: 'tpm_rate_limit_exceeded' } } }));
    expect(up.code).toBe('RATE_LIMIT');
    const day = classifyHttp('openrouter', 429, undefined, JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day', code: 429 } }));
    expect(day.code).toBe('EXHAUSTED');
  });
  it('is in the chain only with a key, after Groq and Workers AI and before Gemini', () => {
    const e = { APP_ENV: 'production', GROQ_API_KEY: 'g', CF_ACCOUNT_ID: 'a', CF_AI_TOKEN: 't', OPENROUTER_API_KEY: 'o', GEMINI_API_KEY: 'm' } as unknown as Env;
    expect(buildProviders(e).map((p) => p.name)).toEqual(['groq', 'workersai', 'openrouter', 'gemini']);
    expect(buildProviders({ APP_ENV: 'production', GROQ_API_KEY: 'g' } as unknown as Env).map((p) => p.name)).toEqual(['groq']);
  });
});

import { quotaInfo } from '../../functions/_lib/quota';
describe('quota.pressure', () => {
  it('appears only when the extras cap is configured and reached; absent otherwise', async () => {
    const kv = memKv(); const on = env({ QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '10', GLOBAL_EXTRAS_CAP: '2' });
    expect((await quotaInfo(kv, 'n1', on, now)).pressure).toBeUndefined();
    await reserve(kv, 'a', 'ia', on, now);
    const r = await reserve(kv, 'b', 'ib', on, now); // global 2 = extras cap
    expect(r.quota.pressure).toBe(true);
    expect((await quotaInfo(kv, 'n1', on, now)).pressure).toBe(true);
    const off = env(); // flags off: never present
    expect((await quotaInfo(kv, 'n1', off, now)).pressure).toBeUndefined();
    expect((await reserve(kv, 'c', 'ic', off, now)).quota.pressure).toBeUndefined();
  });
});

describe('unreadable counters', () => {
  it('KV get rejects: refuse with the service-wide reason, never as first-of-day (flags on or off)', async () => {
    const base = memKv(); const down: KV = { get: () => Promise.reject(new Error('kv down')), put: (k, v, o) => base.put(k, v, o), delete: (k) => base.delete(k) };
    const on = env({ QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '10', GLOBAL_EXTRAS_CAP: '5' });
    const r = await reserve(down, 'newdev', 'ipx', on, now);
    expect(r.ok).toBe(false); expect(r.reason).toBe('global');
    const legacy = await reserve(down, 'newdev2', 'ipy', env(), now);
    expect(legacy.ok).toBe(false); expect(legacy.reason).toBe('global');
  });
});

describe('read failure is per call (no shared flag)', () => {
  it('a concurrent healthy request is not refused, and the failing one is, even when interleaved', async () => {
    const base = memKv();
    const flaky: KV = { get: async (k) => { await new Promise((r) => setTimeout(r, k.includes('bad') ? 5 : 1)); if (k.includes('bad')) throw new Error('down'); return base.get(k); }, put: (k, v, o) => base.put(k, v, o), delete: (k) => base.delete(k) };
    const e = env();
    const [bad, good] = await Promise.all([reserve(flaky, 'bad-dev', 'ip1', e, now), reserve(flaky, 'good-dev', 'ip2', e, now)]);
    expect(bad.ok).toBe(false); expect(bad.reason).toBe('global');
    expect(good.ok).toBe(true);
  });
});
