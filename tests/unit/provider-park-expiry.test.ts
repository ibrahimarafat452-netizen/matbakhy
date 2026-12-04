import { describe, expect, it } from 'vitest';
import { ProviderHealth } from '../../functions/_lib/state';

/** A parked provider must come back on its own: every park is written to KV with a TTL, and the park window is capped
 *  (exhausted 2h, config 26h, rate 5m), so a mis-parked Gemini can never stay parked for good. */
const HOUR = 3_600_000;
function mk(now: number) {
  const puts: Array<{ key: string; val: string; ttl: number }> = [];
  const kv = {
    get: async (k: string) => puts.filter((p) => p.key === k).at(-1)?.val ?? null,
    put: async (k: string, v: string, o?: { expirationTtl?: number }) => { puts.push({ key: k, val: v, ttl: o?.expirationTtl ?? 0 }); },
  };
  return { kv, h: new ProviderHealth(kv as never, () => now), puts };
}
describe('parked providers expire', () => {
  it('caps an exhausted park at two hours, writes a TTL, and lets the provider back by itself', async () => {
    const now = 1_000_000_000_000;
    const { kv, h, puts } = mk(now);
    await h.reportFail('gem', 'EXHAUSTED', 48 * HOUR);
    const last = puts.at(-1)!;
    expect(last.ttl).toBeGreaterThan(0);
    expect(last.ttl).toBeLessThanOrEqual(2 * 3600 + 3600 + 1); // park window + the hour of slack the code adds
    expect(JSON.parse(last.val).openUntil - now).toBeLessThanOrEqual(2 * HOUR);
    expect((await h.allowed('gem')).ok).toBe(false);
    const later = new ProviderHealth(kv as never, () => now + 2 * HOUR + 1);
    expect((await later.allowed('gem')).ok).toBe(true);
  });
  it('caps a config park at 26 hours and a rate park at 5 minutes', async () => {
    const a = mk(1_000_000_000_000);
    await a.h.reportFail('x', 'CONFIG', 99 * HOUR);
    expect(a.puts.at(-1)!.ttl).toBeLessThanOrEqual(26 * 3600 + 3600 + 1);
    const b = mk(1_000_000_000_000);
    await b.h.reportFail('y', 'RATE_LIMIT', 99 * HOUR);
    expect(b.puts.at(-1)!.ttl).toBeLessThanOrEqual(5 * 60 + 3600 + 1);
  });
});
