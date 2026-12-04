// Over-serve guard (owner decision, E1 option a): KV has no atomic read-modify-write, so a stale-read race
// must not serve beyond the daily cap. The in-isolate reservation is synchronous; the KV re-check is the backstop.
import { describe, expect, it } from 'vitest';
import { quotaInfo, reserve } from '../../functions/_lib/quota';
import type { Env, KV } from '../../functions/_lib/types';

// A KV whose reads NEVER see writes: the worst case of the production read-modify-write race.
// Counters always read stale (the race); reservation keys behave (read-your-write) so refunds pass their idempotency guard.
const staleKv = (): KV => {
  const res = new Map<string, string>();
  return {
    get: async (k: string) => (k.startsWith('q:res:') ? res.get(k) ?? null : null),
    put: async (k: string, v: string) => { if (k.startsWith('q:res:')) res.set(k, v); },
    delete: async (k: string) => void res.delete(k),
  } as unknown as KV;
};
const env2 = { QUOTA_PER_DAY: '2', IP_PER_DAY: '99', BURST_PER_MIN: '99', DEVICE_SECRET: 'x', IP_SALT: 'y' } as unknown as Env;
const now = Date.UTC(2026, 11, 2, 12, 0, 0);

describe('over-serve guard', () => {
  it('stale-read races in one isolate never serve beyond the cap', async () => {
    const kv = staleKv();
    const r1 = await reserve(kv, 'race-dev-1', 'ip1', env2, now);
    const r2 = await reserve(kv, 'race-dev-1', 'ip1', env2, now);
    const r3 = await reserve(kv, 'race-dev-1', 'ip1', env2, now);
    expect(r1.ok && r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.reason).toBe('device');
    // the read-only view also reflects the in-isolate reservations, not just the KV counter
    expect((await quotaInfo(kv, 'race-dev-1', env2, now)).used).toBe(2);
  });

  it('a refund releases the in-isolate slot', async () => {
    const kv = staleKv();
    const env1 = { ...env2, QUOTA_PER_DAY: '1' } as unknown as Env;
    const r1 = await reserve(kv, 'race-dev-2', 'ip1', env1, now);
    const r2 = await reserve(kv, 'race-dev-2', 'ip1', env1, now);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(false);
    if (r1.ok) await r1.refund();
    const r3 = await reserve(kv, 'race-dev-2', 'ip1', env1, now);
    expect(r3.ok).toBe(true);
  });

  it('post-increment re-check: a cross-isolate overshoot is refused and refunded before generation', async () => {
    // reads say 1 (under cap 2) until the reservation write lands, then the counter reads 5 (other isolates overshot)
    let wrote = false;
    const kv = {
      get: async () => (wrote ? '5' : '1'),
      put: async () => { wrote = true; },
      delete: async () => undefined,
    } as unknown as KV;
    const r = await reserve(kv, 'race-dev-3', 'ip1', env2, now);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('device');
  });
});
