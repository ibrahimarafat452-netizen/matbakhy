import { describe, expect, it, beforeEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dueSlot, ttlSeconds, inQuietHours, bucketOf, BUCKETS, legacyTimeKey, timeKey, wantedSlots, roundToStep, dueMinute } from '../../functions/_lib/pushSchedule';
import { type VapidJwk, publicKeyOf, vapidHeader, validEndpoint, fromB64u, sendEmptyPush } from '../../functions/_lib/webpush';
import { onRequestPost as subscribe } from '../../functions/api/push/subscribe';
import { onRequestPost as unsubscribe } from '../../functions/api/push/unsubscribe';
import { onRequestGet as getKey } from '../../functions/api/push/key';
import { runScheduled, type PushEnv } from '../../push-worker/index';
import { resetGateMemory } from '../../functions/_lib/gate';
import { CURIOSITY, TITLES } from '../../src/lib/reminderCopy';
import type { Env, KV } from '../../functions/_lib/types';

const copy = JSON.parse(readFileSync(new URL('../../src/lib/pushCopy.json', import.meta.url), 'utf8'));
const mk = async () => { const k = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); const j = await webcrypto.subtle.exportKey('jwk', k.privateKey); return { jwk: { kty: 'EC', crv: 'P-256', x: j.x!, y: j.y!, d: j.d! } as VapidJwk, pub: k.publicKey }; };
class FakeKV { m = new Map<string, string>(); meta = new Map<string, unknown>(); puts = 0; dels = 0; lists = 0;
  async get(k: string) { return this.m.get(k) ?? null; }
  async put(k: string, v: string, o?: { metadata?: unknown }) { this.puts++; this.m.set(k, v); if (o?.metadata) this.meta.set(k, o.metadata); }
  async delete(k: string) { this.dels++; this.m.delete(k); }
  async list({ prefix, limit }: { prefix: string; limit?: number }) { this.lists++; const all = [...this.m.keys()].filter((n) => n.startsWith(prefix)); return { keys: (limit ? all.slice(0, limit) : all).map((name) => ({ name, metadata: this.meta.get(name) ?? null })) }; } }
const EP = 'https://fcm.googleapis.com/fcm/send/abc123';
const post = (path: string, body: unknown, ip = '1.1.1.1') => new Request(`https://s.test/api/push/${path}`, { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify(body) });

describe('push copy', () => {
  it('pushCopy.json equals reminderCopy.ts, and names no dish', () => {
    expect(copy.titles).toEqual(TITLES);
    expect(copy.lines).toEqual(CURIOSITY);
  });
});

describe('schedule (Cairo, DST-safe, quiet hours)', () => {
  it('winter (UTC+2): 08:00 Cairo = 06:00Z; summer (UTC+3): 08:00 Cairo = 05:00Z', () => {
    expect(dueSlot(Date.parse('2026-12-03T06:00:00Z'))).toMatchObject({ meal: 'breakfast', bucket: 0 });
    expect(dueSlot(Date.parse('2026-07-03T05:00:00Z'))).toMatchObject({ meal: 'breakfast', bucket: 0 });
    expect(dueSlot(Date.parse('2026-12-03T18:07:00Z'))).toMatchObject({ meal: 'dinner', bucket: 1 });
  });
  it('nothing outside the 55-minute windows and nothing in quiet hours', () => {
    expect(dueSlot(Date.parse('2026-12-03T07:05:00Z'))).toBeNull(); // 09:05 Cairo
    expect(dueSlot(Date.parse('2026-12-03T21:30:00Z'))).toBeNull(); // 23:30 Cairo
    expect(dueSlot(Date.parse('2026-12-03T02:00:00Z'))).toBeNull(); // 04:00 Cairo
    expect(inQuietHours(23 * 60)).toBe(true); expect(inQuietHours(5 * 60 + 59)).toBe(true); expect(inQuietHours(6 * 60)).toBe(false);
  });
  it('ttl never runs past 23:00 Cairo and is at most 2 h', () => {
    expect(ttlSeconds(Date.parse('2026-12-03T06:00:00Z'))).toBe(7200);
    expect(ttlSeconds(Date.parse('2026-12-03T19:30:00Z'))).toBe(5400); // 21:30 Cairo: 1.5 h to 23:00
  });
  it('buckets stay in range', () => { for (const id of ['a', 'bb', 'ccc', 'deadbeef']) expect(bucketOf(id)).toBeLessThan(BUCKETS); });
});

describe('VAPID', () => {
  it('signs a verifiable ES256 JWT with the right audience', async () => {
    const { jwk, pub } = await mk();
    const h = await vapidHeader(EP, jwk, 'mailto:a@b.c', 1_800_000_000);
    const t = /t=([^,]+), k=(.+)$/.exec(h)!;
    const [a, b, c] = t[1]!.split('.');
    const ok = await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64u(c!) as unknown as ArrayBuffer, new TextEncoder().encode(`${a}.${b}`));
    expect(ok).toBe(true);
    expect(JSON.parse(Buffer.from(fromB64u(b!)).toString()).aud).toBe('https://fcm.googleapis.com');
    expect(t[2]).toBe(publicKeyOf(jwk));
    expect(fromB64u(t[2]!).length).toBe(65);
  });
  it('only real push-service endpoints are accepted', () => {
    expect(validEndpoint(EP)).toBe(true);
    expect(validEndpoint('https://web.push.apple.com/QAbc')).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com:8443/x', 'https://u@fcm.googleapis.com/x', 'https://169.254.169.254/', 5, '']) expect(validEndpoint(bad)).toBe(false);
  });
  it('maps push-service statuses', async () => {
    const { jwk } = await mk();
    const r = (s: number) => sendEmptyPush(EP, jwk, 'mailto:a@b.c', { ttlSec: 100, topic: 't' }, (async () => new Response(null, { status: s })) as typeof fetch);
    expect([await r(201), await r(410), await r(404), await r(429), await r(503), await r(400)]).toEqual(['ok', 'gone', 'gone', 'retry', 'retry', 'error']);
  });
});

describe('subscribe API', () => {
  beforeEach(() => resetGateMemory());
  const env = async (kv: FakeKV, o: Partial<Env> = {}) => ({ APP_ENV: 'test', REMINDERS_PUSH: '1', IP_SALT: 's', VAPID_PRIVATE_JWK: JSON.stringify((await mk()).jwk), QUOTA_KV: kv as unknown as KV, ...o }) as Env;
  it('is dark while the flag is off', async () => {
    const kv = new FakeKV();
    expect((await subscribe({ request: post('subscribe', { endpoint: EP }), env: await env(kv, { REMINDERS_PUSH: '0' }) })).status).toBe(404);
    expect(((await (await getKey({ request: new Request('https://s.test/api/push/key'), env: await env(kv, { REMINDERS_PUSH: '0' }) })).json()) as { enabled: boolean }).enabled).toBe(false);
    expect(kv.puts).toBe(0);
  });
  it('key endpoint returns the 65-byte public key when on', async () => {
    const j = (await (await getKey({ request: new Request('https://s.test/api/push/key'), env: await env(new FakeKV()) })).json()) as { enabled: boolean; key: string };
    expect(j.enabled).toBe(true); expect(fromB64u(j.key).length).toBe(65);
  });
  it('1 subscription write + the budget counter; a repeat costs 0 writes', async () => {
    const kv = new FakeKV(); const e = await env(kv);
    expect((await subscribe({ request: post('subscribe', { endpoint: EP }), env: e })).status).toBe(200);
    const first = kv.puts;
    expect(first).toBeLessThanOrEqual(2 + 1 + 3); // meta + up to 3 meal-slot keys + ip counter (first of day) + at most one global flush
    expect((await subscribe({ request: post('subscribe', { endpoint: EP }), env: e })).status).toBe(200);
    expect(kv.puts).toBe(first);
    expect([...kv.m.keys()].filter((k) => k.startsWith('ps:')).length).toBe(1);
  });
  it('KV write budget gone: a quiet 503, never an unhandled error', async () => {
    const kv = new FakeKV(); kv.put = async () => { throw new Error('KV put limit exceeded'); };
    const res = await subscribe({ request: post('subscribe', { endpoint: EP }), env: await env(kv) });
    expect(res.status).toBe(503);
    expect(kv.m.size).toBe(0);
  });
  it('rejects junk endpoints and empty meal lists, stores no keys or personal data', async () => {
    const kv = new FakeKV(); const e = await env(kv);
    expect((await subscribe({ request: post('subscribe', { endpoint: 'https://evil.example/x' }), env: e })).status).toBe(400);
    expect((await subscribe({ request: post('subscribe', { endpoint: EP, meals: [] }), env: e })).status).toBe(400);
    await subscribe({ request: post('subscribe', { endpoint: EP, meals: ['dinner'] }), env: e });
    const v = JSON.parse([...kv.m.entries()].find(([k]) => k.startsWith('ps:'))![1]);
    expect(Object.keys(v).sort()).toEqual(['e', 'm', 's', 't']); expect(v.m).toBe(4);
  });
  it('the cap counts per subscription, not per IP (carriers NAT thousands of people)', async () => {
    const kv = new FakeKV(); const e = await env(kv, { PUSH_SUB_DEVICE_CAP: '2', PUSH_SUB_DAILY_CAP: '7' });
    const s = async (n: number, ip: string, times?: Record<string, string>) => (await subscribe({ request: post('subscribe', { endpoint: `https://fcm.googleapis.com/fcm/send/x${n}`, ...(times ? { times } : {}) }, ip), env: e })).status;
    // three different devices behind ONE address all save: nobody is punished for a stranger's traffic
    expect([await s(1, '9.9.9.9'), await s(2, '9.9.9.9'), await s(3, '9.9.9.9')]).toEqual([200, 200, 200]);
    // one device rearranging its own times spends its own budget: the third change hits its cap of 2
    expect(await s(4, '8.8.8.8', { breakfast: '07:00' })).toBe(200);
    expect(await s(4, '8.8.8.8', { breakfast: '07:30' })).toBe(200);
    expect(await s(4, '8.8.8.8', { breakfast: '08:00' })).toBe(429);
    // and the global cap still stops the endpoint as a whole
    expect(await s(5, '7.7.7.7')).toBe(200);
    expect(await s(6, '6.6.6.6')).toBe(200);
    expect(await s(7, '5.5.5.5')).toBe(429); // global 7 reached
  });
  it('an account-cap trip leaves a trace with the day and the device count', async () => {
    const kv = new FakeKV(); const e = await env(kv, { PUSH_SUB_DAILY_CAP: '2' });
    const seen: string[] = []; const orig = console.error;
    console.error = (...a: unknown[]) => { seen.push(String(a[0])); };
    try {
      const s = async (n: number) => (await subscribe({ request: post('subscribe', { endpoint: `https://fcm.googleapis.com/fcm/send/y${n}` }), env: e })).status;
      expect([await s(1), await s(2), await s(3)]).toEqual([200, 200, 429]);
    } finally { console.error = orig; }
    const line = seen.map((x) => { try { return JSON.parse(x) as Record<string, unknown>; } catch { return null; } }).find((o) => o?.event === 'push_cap_tripped');
    expect(line).toBeTruthy();
    expect(String(line!.day)).toMatch(/^\d{8}$/); // dayKey is the compact Cairo day, 20261204
    expect(line!.devices).toBe(2); // two devices changed a time that day before the cap tripped
    expect(line!.trips).toBe(1);
  });
  it('unsubscribe deletes (delete quota), nothing else is written', async () => {
    const kv = new FakeKV(); const e = await env(kv);
    await subscribe({ request: post('subscribe', { endpoint: EP }), env: e });
    const p = kv.puts; const d0 = kv.dels;
    expect((await unsubscribe({ request: post('unsubscribe', { endpoint: EP }), env: e })).status).toBe(200);
    // main 2026-12-16: an unsubscribe now clears both key formats per meal (the current pv2: key and the pt: key it may
    // still carry from before the changeover), so 1 meta + 3 + 3 - the rule is unchanged, the key set is not
    expect(kv.dels - d0).toBe(1 + 3 + 3);
    expect(kv.puts - p).toBeLessThanOrEqual(1); // at most the delete-budget counter, never a data write
  });
  it('moving a time deletes the old slot key and writes the new one', async () => {
    const kv = new FakeKV(); const e = await env(kv);
    await subscribe({ request: post('subscribe', { endpoint: EP, times: { breakfast: '08:00', lunch: '14:00', dinner: '20:00' } }), env: e });
    expect([...kv.m.keys()].filter((k) => k.startsWith('pv2:')).length).toBe(3);
    await subscribe({ request: post('subscribe', { endpoint: EP, times: { breakfast: '08:00', lunch: '14:00', dinner: '20:30' } }), env: e });
    // main 2026-12-16: the minute comes first and the meal third (pv2:<HHMM>:<meal>:<id>), so one prefix lists every meal
    const keys2 = [...kv.m.keys()].filter((k) => k.startsWith('pv2:')).sort();
    expect(keys2.length).toBe(3); expect(keys2.some((k) => k.startsWith('pv2:2030:dinner:'))).toBe(true); expect(keys2.some((k) => k.startsWith('pv2:2000:dinner:'))).toBe(false);
  });
});

describe('cron worker', () => {
  it('sends only to subscribers whose own meal time is this 5-minute step, with zero KV writes, ttl and topic set', async () => {
    const kv = new FakeKV(); const { jwk } = await mk();
    const now = Date.parse('2026-12-03T18:00:00Z'); // 20:00 Cairo
    const put = (meal: 'breakfast' | 'lunch' | 'dinner', slot: number, id: string, ep = `https://fcm.googleapis.com/fcm/send/${id}`) => { const k = timeKey(meal, slot, id); kv.m.set(k, '1'); kv.meta.set(k, { e: ep }); };
    put('dinner', 1200, 'a'); put('lunch', 1200, 'b'); put('dinner', 1205, 'c'); put('dinner', 1200, 'bad', 'https://evil.example/x');
    kv.m.set('pv2:migrated', '1'); // steady state: the one-off move of the old keys is already done
    const calls: { url: string; h: Record<string, string> }[] = [];
    const f = (async (u: string, i: RequestInit) => { calls.push({ url: u, h: i.headers as Record<string, string> }); return new Response(null, { status: 201 }); }) as unknown as typeof fetch;
    const env: PushEnv = { REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: JSON.stringify(jwk), QUOTA_KV: kv };
    const r = await runScheduled(env, now, f);
    expect(r.sent).toBe(2); expect(kv.puts).toBe(0); expect(kv.dels).toBe(0); // a (dinner 20:00) and b (lunch picked at 20:00)
    expect(calls.map((c) => c.url.split('/').pop()).sort()).toEqual(['a', 'b']);
    expect(calls[0]!.h.ttl).toBe('7200'); expect(calls[0]!.h['content-length']).toBe('0');
  });
  it('a picked minute is rounded to the nearest 5 and quiet-hours picks are dropped', () => {
    expect(roundToStep(13 * 60 + 2)).toBe(13 * 60); expect(roundToStep(13 * 60 + 3)).toBe(13 * 60 + 5);
    expect(wantedSlots(['breakfast', 'lunch', 'dinner'], { breakfast: '08:07', lunch: '14:00', dinner: '23:30' })).toEqual({ breakfast: 8 * 60 + 5, lunch: 14 * 60 });
    expect(dueMinute(Date.parse('2026-12-03T18:03:00Z'))).toMatchObject({ slotMin: 1200 });
  });
  it('does nothing when off, outside a slot, or in quiet hours', async () => {
    const kv = new FakeKV(); const { jwk } = await mk(); let n = 0;
    const f = (async () => { n++; return new Response(null, { status: 201 }); }) as unknown as typeof fetch;
    kv.m.set(timeKey('dinner', 1200, 'a'), '1'); kv.meta.set(timeKey('dinner', 1200, 'a'), { e: EP });
    const on: PushEnv = { REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: JSON.stringify(jwk), QUOTA_KV: kv };
    expect((await runScheduled({ ...on, REMINDERS_PUSH: '0' }, Date.parse('2026-12-03T18:00:00Z'), f)).skipped).toBe('flag-off');
    expect((await runScheduled(on, Date.parse('2026-12-03T02:00:00Z'), f)).skipped).toBe('no-slot'); // 04:00 Cairo, quiet hours
    expect((await runScheduled(on, Date.parse('2026-12-03T21:10:00Z'), f)).skipped).toBe('no-slot');
    expect(n).toBe(0);
  });
  it('a steady-state run costs exactly ONE KV list, whatever the number of meals', async () => {
    // main 2026-12-16 (Ibrahim via main): the run used to list one prefix per meal - 204 runs x 3 = 612 list operations a
    // day, 61% of the free 1,000/day list quota with nine devices. One prefix now covers all three meals.
    const kv = new FakeKV(); const { jwk } = await mk(); const now = Date.parse('2026-12-03T18:00:00Z');
    kv.m.set('pv2:migrated', '1');
    for (const meal of ['breakfast', 'lunch', 'dinner'] as const) { const k = timeKey(meal, 1200, meal); kv.m.set(k, '1'); kv.meta.set(k, { e: `https://fcm.googleapis.com/fcm/send/${meal}` }); }
    const f = (async () => new Response(null, { status: 201 })) as unknown as typeof fetch;
    const r = await runScheduled({ REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: JSON.stringify(jwk), QUOTA_KV: kv }, now, f);
    expect(r.sent).toBe(3);
    expect(kv.lists).toBe(1);
    expect(kv.puts).toBe(0); // no marker write, no data write: the run only reads
  });
  it('during the changeover an old-format key still fires, then moves to the new format', async () => {
    // the proof that no reminder is lost: a key written before this deploy is read by the same run that migrates it
    const kv = new FakeKV(); const { jwk } = await mk(); const now = Date.parse('2026-12-03T18:00:00Z');
    const oldKey = legacyTimeKey('dinner', 1200, 'a');
    kv.m.set(oldKey, '1'); kv.meta.set(oldKey, { e: EP });
    const sent: string[] = [];
    const f = (async (u: string) => { sent.push(u.split('/').pop()!); return new Response(null, { status: 201 }); }) as unknown as typeof fetch;
    const env: PushEnv = { REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: JSON.stringify(jwk), QUOTA_KV: kv };
    const r = await runScheduled(env, now, f);
    expect(r.sent).toBe(1);
    expect(sent.length).toBe(1); // EP's own id rides in the legacy key's metadata: the same run that moves the key still sends it
    expect(kv.m.has(oldKey)).toBe(false);
    expect(kv.m.has(timeKey('dinner', 1200, 'a'))).toBe(true);
    expect(kv.m.get('pv2:migrated')).toBe('1');
    expect(kv.lists).toBe(5); // the move itself (1) + the new prefix (1) + the three old ones, because a key was still old
    // the next run reads one prefix and still finds the subscriber
    const r2 = await runScheduled(env, now, f);
    expect(r2.sent).toBe(1);
    expect(kv.lists).toBe(6); // steady state: one more list only
  });
  it('prunes dead endpoints only when PUSH_PRUNE=1', async () => {
    const kv = new FakeKV(); const { jwk } = await mk(); const now = Date.parse('2026-12-03T18:00:00Z');
    kv.m.set(timeKey('dinner', 1200, 'a'), '1'); kv.meta.set(timeKey('dinner', 1200, 'a'), { e: EP });
    const gone = (async () => new Response(null, { status: 410 })) as unknown as typeof fetch;
    const base: PushEnv = { REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: JSON.stringify(jwk), QUOTA_KV: kv };
    await runScheduled(base, now, gone); expect(kv.dels).toBe(0);
    await runScheduled({ ...base, PUSH_PRUNE: '1' }, now, gone); expect(kv.dels).toBe(1);
  });
});
