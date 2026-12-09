import { describe, expect, it } from 'vitest';
import { reserve, quotaInfo, dayKey, utcDayKey } from '../../functions/_lib/quota';
import { memKv } from '../helpers/kv';
import type { Env } from '../../functions/_lib/types';

/** main 2026-12-08 (Ibrahim): the global generation counter used ONE key (q:g:<day>) and KV allows one write per second
 *  per key, so two generations in the same second made the second fail as unmetered. It is eight shards now, and it
 *  rolls on the UTC day so it matches the free KV budget's 00:00 UTC reset instead of Cairo midnight (+2). */
const env = (over: Record<string, string> = {}) => ({ APP_ENV: 'test', QUOTA_KV: memKv(), QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '110', GLOBAL_EXTRAS_CAP: '88', ...over }) as unknown as Env;
const counting = () => { const inner = memKv(); const keys: string[] = []; const kv = { get: (k: string) => inner.get(k), put: async (k: string, v: string, o?: unknown) => { keys.push(k); return (inner.put as unknown as (a: string, b: string, c?: unknown) => Promise<void>)(k, v, o); }, delete: (k: string) => inner.delete(k) }; return { kv, keys }; };
const T = Date.UTC(2026, 11, 8, 12, 0, 0);

describe('the global counter', () => {
  it('two generations in the same second write two different keys (no hot key)', async () => {
    const { kv, keys } = counting();
    const e = env({ QUOTA_KV: kv as never });
    await reserve(e.QUOTA_KV, 'dev-a', '1.1.1.1', e, T);
    await reserve(e.QUOTA_KV, 'dev-b', '2.2.2.2', e, T);
    const global = keys.filter((k) => k.startsWith('q:g:'));
    expect(global).toHaveLength(2);
    expect(new Set(global).size).toBe(2);
  });

  it('the cap reads the sum of every shard, plus the legacy single key', async () => {
    const { kv } = counting();
    const e = env({ QUOTA_KV: kv as never });
    const d = utcDayKey(T);
    await (kv.put as unknown as (a: string, b: string) => Promise<void>)(`q:g:${d}`, '5');
    for (let i = 0; i < 8; i++) await (kv.put as unknown as (a: string, b: string) => Promise<void>)(`q:g:${d}:${i}`, '10');
    const q = await quotaInfo(e.QUOTA_KV, 'dev-a', e, T);
    // 5 legacy + 80 in the shards = 85, past the newcomer reserve (88 is the line, 85 is under it): the pressure flag is off
    expect(q.pressure).toBeFalsy();
    await (kv.put as unknown as (a: string, b: string) => Promise<void>)(`q:g:${d}:0`, '20');
    const q2 = await quotaInfo(e.QUOTA_KV, 'dev-a', e, T);
    expect(q2.pressure).toBe(true);
  });

  it('the global day rolls at UTC midnight, the device day at Cairo midnight', async () => {
    const before = Date.UTC(2026, 11, 8, 21, 30); // 23:30 in Cairo, same UTC day
    const after = Date.UTC(2026, 11, 8, 22, 30); // 00:30 in Cairo, still the same UTC day
    expect(utcDayKey(before)).toBe(utcDayKey(after));
    expect(dayKey(before)).not.toBe(dayKey(after));
  });
});
