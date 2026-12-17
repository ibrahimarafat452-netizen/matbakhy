import { describe, expect, it } from 'vitest';
import { cleanSrc, dayKey, parseBeacon, readDays, recordEvents } from '../../functions/_lib/events';
import type { Env } from '../../functions/_lib/types';

const fakeKv = () => {
  const m = new Map<string, string>(); let puts = 0;
  return { puts: () => puts, kv: { get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => { puts++; m.set(k, v); } } };
};
const env = (kv: unknown, extra: Partial<Env> = {}) => ({ EV_ENABLED: '1', QUOTA_KV: kv, ...extra }) as unknown as Env;
const now = new Date('2026-12-02T10:00:00Z');

describe('usage counters', () => {
  it('whitelists names and cleans the source', () => {
    // main 2026-12-16: the beacon now also carries one random device id, so the parsed shape has a `dev` field.
    expect(parseBeacon(JSON.stringify({ e: ['first_open', 'evil', 'first_open', 'generate'], src: 'TikTok' }))).toEqual({ events: ['first_open', 'generate'], src: 'tiktok', dev: null });
    expect(parseBeacon(JSON.stringify({ e: ['first_open'], d: '3f2b1c9e-1111-4222-8333-444455556666' }))).toEqual({ events: ['first_open'], src: 'direct', dev: '3f2b1c9e-1111-4222-8333-444455556666' });
    expect(parseBeacon(JSON.stringify({ e: ['first_open'], d: 'not-an-id' }))!.dev).toBeNull();
    expect(parseBeacon('{"e":["nope"]}')).toBeNull();
    expect(parseBeacon('x'.repeat(600))).toBeNull();
    expect(cleanSrc('<script>')).toBe('direct');
  });
  it('one KV write per beacon, grouped by event and source', async () => {
    const f = fakeKv();
    await recordEvents(env(f.kv), ['first_open', 'ingredients_pick'], 'fb', now);
    await recordEvents(env(f.kv), ['first_open'], 'fb', now);
    expect(f.puts()).toBe(2);
    const [d] = await readDays(env(f.kv), 1, now);
    expect(d!.c['first_open|fb']).toBe(2);
    expect(d!.c['ingredients_pick|fb']).toBe(1);
    expect(dayKey(now)).toBe('ev:2026-12-02');
  });
  it('stops counting at the daily write cap and is off by default', async () => {
    const f = fakeKv();
    const e = env(f.kv, { EV_DAILY_WRITE_CAP: '2' });
    expect(await recordEvents(e, ['generate'], 'direct', now)).toBe('ok');
    expect(await recordEvents(e, ['generate'], 'direct', now)).toBe('ok');
    expect(await recordEvents(e, ['generate'], 'direct', now)).toBe('capped');
    expect(f.puts()).toBe(2);
    expect(await recordEvents({ QUOTA_KV: f.kv } as unknown as Env, ['generate'], 'direct', now)).toBe('off');
  });
  it('keeps the dishes_shown numbers and drops anything else', () => {
    // Ibrahim via main 2026-12-17: the event carries how many dishes, which source served them, and how many ingredients.
    const body = (p: unknown) => JSON.stringify({ e: ['dishes_shown'], p });
    expect(parseBeacon(body({ n: 3, from: 'library', ing: 4 }))!.p).toEqual({ n: 3, from: 'library', ing: 4 });
    expect(parseBeacon(body({ n: 3, from: 'phone', ing: 4 }))!.p).toBeUndefined();
    expect(parseBeacon(body({ n: 99, from: 'server', ing: 4 }))!.p).toBeUndefined();
    expect(parseBeacon(body({ n: '3', from: 'server', ing: 4 }))!.p).toBeUndefined();
    expect(parseBeacon(body({ n: 3, from: 'server', ing: -1 }))!.p).toBeUndefined();
    // the numbers only ride with their own event
    expect(parseBeacon(JSON.stringify({ e: ['generate'], p: { n: 3, from: 'server', ing: 4 } }))!.p).toBeUndefined();
  });
  it('counts dishes_shown by the source that served it, and sums its numbers', async () => {
    const f = fakeKv();
    await recordEvents(env(f.kv), ['dishes_shown'], 'fb', now, { n: 3, from: 'library', ing: 4 });
    await recordEvents(env(f.kv), ['dishes_shown'], 'fb', now, { n: 1, from: 'server', ing: 2 });
    // a show with no payload still counts, as `unknown` - never under the visit's own source tag (ops agent 2026-12-17)
    await recordEvents(env(f.kv), ['dishes_shown'], 'fb', now);
    const [d] = await readDays(env(f.kv), 1, now);
    expect(d!.c['dishes_shown|library']).toBe(1);
    expect(d!.c['dishes_shown|server']).toBe(1);
    expect(d!.c['dishes_shown|unknown']).toBe(1);
    expect(d!.c['dishes_shown|fb']).toBeUndefined();
    expect(d!.d).toEqual({ shows: 2, dishes: 4, ingredients: 6 });
    // one beacon still costs one KV write
    expect(f.puts()).toBe(3);
  });
});
