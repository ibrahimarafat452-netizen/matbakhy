// Refund safety: idempotent per reservation, decrement reads fresh counts (reviewer item 2).
import { describe, expect, it } from 'vitest';
import { quotaInfo, reserve } from '../../functions/_lib/quota';
import type { KV } from '../../functions/_lib/types';
import type { Env } from '../../functions/_lib/types';

const memKv = (): KV => {
  const m = new Map<string, string>();
  return {
    get: async (k: string) => m.get(k) ?? null,
    put: async (k: string, v: string) => void m.set(k, v),
    delete: async (k: string) => void m.delete(k),
  } as unknown as KV;
};
const env = { QUOTA_PER_DAY: '5', IP_PER_DAY: '20', BURST_PER_MIN: '10', DEVICE_SECRET: 'x', IP_SALT: 'y' } as unknown as Env;

describe('quota refund', () => {
  it('refund decrements and is idempotent (double refund is a no-op)', async () => {
    const kv = memKv();
    const now = Date.UTC(2026, 11, 1, 12, 0, 0);
    const r1 = await reserve(kv, 'dev1', 'ip1', env, now);
    const r2 = await reserve(kv, 'dev1', 'ip1', env, now);
    expect(r1.ok && r2.ok).toBe(true);
    expect((await quotaInfo(kv, 'dev1', env, now)).used).toBe(2);
    await r1.refund();
    expect((await quotaInfo(kv, 'dev1', env, now)).used).toBe(1);
    await r1.refund(); // idempotent: same reservation cannot refund twice
    expect((await quotaInfo(kv, 'dev1', env, now)).used).toBe(1);
    await r2.refund();
    expect((await quotaInfo(kv, 'dev1', env, now)).used).toBe(0);
  });

  it('interleaved refund does not clobber a later reservation (fresh-read decrement)', async () => {
    const kv = memKv();
    const now = Date.UTC(2026, 11, 1, 12, 0, 0);
    const r1 = await reserve(kv, 'dev1', 'ip1', env, now);
    const r2 = await reserve(kv, 'dev1', 'ip1', env, now);
    const r3 = await reserve(kv, 'dev1', 'ip1', env, now);
    expect(r1.ok && r2.ok && r3.ok).toBe(true);
    await r1.refund(); // stale-write bug would reset used to 0; fresh-read gives 2
    expect((await quotaInfo(kv, 'dev1', env, now)).used).toBe(2);
  });
});
