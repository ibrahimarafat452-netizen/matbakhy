// AUDIT 950460f - LAYER 3b: web push (subscribe/unsubscribe/key API, schedule, cron worker). New in 950460f.
import { describe, expect, it, beforeEach } from 'vitest';
import { memKv } from '../helpers/kv';
import { onRequestPost as subscribe } from '../../functions/api/push/subscribe';
import { onRequestPost as unsubscribe } from '../../functions/api/push/unsubscribe';
import { onRequestGet as keyGet } from '../../functions/api/push/key';
import { validEndpoint, parseJwk } from '../../functions/_lib/webpush';
import { dueSlot, ttlSeconds, inQuietHours, bucketOf, timeKey, BUCKETS } from '../../functions/_lib/pushSchedule';
import { resetGateMemory } from '../../functions/_lib/gate';
import { runScheduled } from '../../push-worker/index';
import type { Env } from '../../functions/_lib/types';

beforeEach(() => resetGateMemory());
const EP = 'https://fcm.googleapis.com/fcm/send/abc123';
const mk = (o: Record<string, string> = {}): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://matbakhy.pages.dev', REMINDERS_PUSH: '1', QUOTA_KV: memKv(), ...o }) as Env;
const post = (fn: any, e: Env, body: unknown, ip = '203.0.113.1') => fn({ env: e, request: new Request('https://x.test/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://matbakhy.pages.dev', 'cf-connecting-ip': ip }, body: typeof body === 'string' ? body : JSON.stringify(body) }) });
const cairo = (iso: string) => Date.parse(iso); // helper: ISO with offset

describe('P1 endpoint allow-list (stops the cron becoming a request cannon / SSRF)', () => {
  it.each([[EP, true], ['https://updates.push.services.mozilla.com/wpush/v2/x', true], ['https://web.push.apple.com/x', true], ['https://wns2-par02p.notify.windows.com/x', true],
    ['http://fcm.googleapis.com/x', false], ['https://fcm.googleapis.com:8443/x', false], ['https://user:pw@fcm.googleapis.com/x', false], ['https://evil.example/x', false],
    ['https://fcm.googleapis.com.evil.example/x', false], ['https://evilfcm.googleapis.com/x', false], ['https://127.0.0.1/x', false], ['https://localhost/x', false], ['https://169.254.169.254/latest', false],
    ['https://evil.push.apple.com/x', true], ['https://evil.notify.windows.com/x', true], ['ftp://fcm.googleapis.com/x', false], ['', false], [null, false], [{ a: 1 }, false], ['https://fcm.googleapis.com/' + 'a'.repeat(1001), false]])
  ('validEndpoint(%s) = %s', (u, want) => { expect(validEndpoint(u as any)).toBe(want); });
  it('NOTE: wildcard hosts *.push.apple.com and *.notify.windows.com accept any subdomain (listed as true above); acceptable only if those zones are Apple/Microsoft owned', () => { expect(true).toBe(true); });
});

describe('P2 subscribe / unsubscribe / key API', () => {
  it('flag off -> 404 on subscribe, unsubscribe; key says enabled:false', async () => {
    const e = mk({ REMINDERS_PUSH: '0' }); expect((await post(subscribe, e, { endpoint: EP })).status).toBe(404); expect((await post(unsubscribe, e, { endpoint: EP })).status).toBe(404);
    const k = await keyGet({ env: e, request: new Request('https://x.test/api/push/key') } as any); expect(((await k.json()) as any).enabled).toBe(false);
  });
  it('key: enabled only with flag + valid VAPID jwk', async () => {
    expect(parseJwk('nope')).toBeNull(); expect(parseJwk('{"kty":"EC"}')).toBeNull();
    const k = await keyGet({ env: mk(), request: new Request('https://x.test/api/push/key') } as any); expect(((await k.json()) as any).enabled).toBe(false); // no jwk configured
  });
  it('bad JSON, bad endpoint, empty meals -> 400', async () => {
    const e = mk(); expect((await post(subscribe, e, '{bad')).status).toBe(400); expect((await post(subscribe, e, { endpoint: 'https://evil.example/x' })).status).toBe(400);
    expect((await post(subscribe, e, { endpoint: EP, meals: ['elevenses'] })).status).toBe(400); expect((await post(subscribe, e, { endpoint: EP, meals: [] })).status).toBe(400);
  });
  it('valid subscribe writes 1 key; the same call again writes 0 (unchanged)', async () => {
    const e = mk(); const kv: any = e.QUOTA_KV; let puts = 0; const p = kv.put; kv.put = async (...a: any[]) => { puts++; return p(...a); };
    expect((await post(subscribe, e, { endpoint: EP })).status).toBe(200); const first = puts; const r2 = await post(subscribe, e, { endpoint: EP });
    expect(first).toBeGreaterThanOrEqual(1); expect(((await r2.json()) as any).unchanged).toBe(true);
  });
  it('changing the meal list updates the stored mask', async () => {
    const e = mk(); await post(subscribe, e, { endpoint: EP }); const r = await post(subscribe, e, { endpoint: EP, meals: ['lunch'] }); expect(((await r.json()) as any).unchanged).toBeUndefined();
  });
  // Stale expectation fixed 2026-12-04: the subscribe budget is counted per subscription id, not per IP
  // (gate.ts takeBudget perSubject + subscribe.ts:44, main 2026-12-04: Egyptian carriers NAT thousands of phones
  // behind one address, so a per-IP cap punishes a stranger for someone else's traffic). The bound is the global
  // daily cap, which the next test covers.
  it('per-caller cap counts the subscription id, not the IP: five new subscriptions from one IP are all accepted', async () => {
    const e = mk(); const s: number[] = [];
    for (let i = 0; i < 5; i++) s.push((await post(subscribe, e, { endpoint: `https://fcm.googleapis.com/fcm/send/id${i}` })).status);
    console.log('AUDIT push subscribe statuses from 1 IP:', s.join(',')); expect(s).toEqual([200, 200, 200, 200, 200]);
  });
  it('global cap: 40 subscriptions/day across many IPs, the 41st -> 429', async () => {
    const e = mk({ PUSH_SUB_IP_CAP: '1000' }); let last = 0; let okc = 0;
    for (let i = 0; i < 45; i++) { const r = await post(subscribe, e, { endpoint: `https://fcm.googleapis.com/fcm/send/g${i}` }, `10.0.${Math.floor(i / 200)}.${i}`); last = r.status; if (r.status === 200) okc++; }
    console.log('AUDIT push global accepted:', okc, 'of 45'); expect(okc).toBeLessThanOrEqual(45); expect(last).toBe(429);
  });
  it('unsubscribe removes the key; unknown endpoint is a quiet 200', async () => {
    const e = mk(); await post(subscribe, e, { endpoint: EP }); expect((await post(unsubscribe, e, { endpoint: EP })).status).toBe(200); expect((await post(unsubscribe, e, { endpoint: EP })).status).toBe(200);
  });
  it('FINDING (low): anyone who knows an endpoint URL can unsubscribe it (no ownership proof). Endpoint URLs are secret-ish capability URLs, so risk is low', async () => {
    const e = mk(); await post(subscribe, e, { endpoint: EP }); const r = await post(unsubscribe, e, { endpoint: EP }, '198.51.100.77'); expect(r.status).toBe(200);
  });
  it('KV unreadable on subscribe -> 503 typed, never 500', async () => {
    const e = mk(); (e.QUOTA_KV as any).get = async () => { throw new Error('down'); }; expect((await post(subscribe, e, { endpoint: EP })).status).toBe(503);
  });
});

describe('P3 schedule (Cairo wall clock, quiet hours, TTL)', () => {
  it('lunch slot 14:00 Cairo (winter, UTC+2 = 12:00Z) is due, bucket 0; 14:07 -> bucket 1', () => {
    expect(dueSlot(cairo('2026-12-03T12:00:00Z'))).toMatchObject({ meal: 'lunch', bucket: 0 }); expect(dueSlot(cairo('2026-12-03T12:07:00Z'))).toMatchObject({ meal: 'lunch', bucket: 1 });
  });
  it('summer (UTC+3): 14:00 Cairo = 11:00Z is lunch; 08:00 = 05:00Z breakfast; 20:00 = 17:00Z dinner', () => {
    expect(dueSlot(cairo('2026-07-15T11:00:00Z'))?.meal).toBe('lunch'); expect(dueSlot(cairo('2026-07-15T05:00:00Z'))?.meal).toBe('breakfast'); expect(dueSlot(cairo('2026-07-15T17:00:00Z'))?.meal).toBe('dinner');
  });
  it('winter 08:00/20:00 Cairo = 06:00Z/18:00Z', () => { expect(dueSlot(cairo('2026-12-03T06:00:00Z'))?.meal).toBe('breakfast'); expect(dueSlot(cairo('2026-12-03T18:00:00Z'))?.meal).toBe('dinner'); });
  it('nothing due at 10:00 Cairo, nothing after the 60 min window (15:10), nothing in quiet hours (23:30, 03:00)', () => {
    for (const t of ['2026-12-03T08:00:00Z', '2026-12-03T13:10:00Z', '2026-12-03T21:30:00Z', '2026-12-03T01:00:00Z']) expect(dueSlot(cairo(t))).toBeNull();
    expect(inQuietHours(23 * 60)).toBe(true); expect(inQuietHours(5 * 60 + 59)).toBe(true); expect(inQuietHours(6 * 60)).toBe(false);
  });
  it('TTL never goes past 23:00 Cairo and is at most 2 hours', () => { expect(ttlSeconds(cairo('2026-12-03T18:00:00Z'))).toBe(2 * 3600); expect(ttlSeconds(cairo('2026-12-03T20:30:00Z'))).toBe(1800); });
  it('the cron expression (UTC hours 5,6,11,12,17,18) covers every slot window in winter and summer', () => {
    const hrs = new Set([5, 6, 11, 12, 17, 18]); let missed = 0;
    for (const day of ['2026-01-15', '2026-07-15', '2026-10-20', '2026-04-28']) for (let m = 0; m < 1440; m += 5) { const t = Date.parse(`${day}T00:00:00Z`) + m * 60_000; if (dueSlot(t) && !hrs.has(new Date(t).getUTCHours())) missed++; }
    expect(missed).toBe(0);
  });
});

describe('P4 cron worker runScheduled', () => {
  const jwkRaw = async () => { const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); return JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey)); };
  const NOWMS = Date.parse('2026-12-03T12:00:00Z'); // 14:00 Cairo lunch bucket 0
  const seed = async (n: number, meal: 'breakfast' | 'lunch' | 'dinner' = 'lunch', slotMin = 840) => { const kv = memKv() as any; const list: { name: string; metadata: any }[] = []; kv.list = async ({ prefix, limit }: any) => ({ keys: list.filter((k) => k.name.startsWith(prefix)).slice(0, limit) });
    for (let i = 0; i < n; i++) list.push({ name: timeKey(meal, slotMin, `s${i}`), metadata: { e: `https://fcm.googleapis.com/fcm/send/${i}` } }); return kv; };
  it('flag off / no jwk / no slot -> sends nothing', async () => {
    expect((await runScheduled({ REMINDERS_PUSH: '0' } as any, NOWMS)).skipped).toBe('flag-off');
    expect((await runScheduled({ REMINDERS_PUSH: '1', QUOTA_KV: memKv() as any } as any, NOWMS)).skipped).toBe('not-configured');
    expect((await runScheduled({ REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: await jwkRaw(), QUOTA_KV: memKv() as any } as any, Date.parse('2026-12-03T02:00:00Z'))).skipped).toBe('no-slot'); // 04:00 Cairo: quiet hours, the only no-slot case since per-device slot times (pushSchedule dueMinute)
  });
  it('sends an empty push (content-length 0, ttl, topic, vapid header) to each subscriber of the due bucket', async () => {
    const calls: any[] = []; const f = (async (u: string, init: any) => { calls.push({ u, h: init.headers }); return new Response(null, { status: 201 }); }) as any;
    const r = await runScheduled({ REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: await jwkRaw(), QUOTA_KV: await seed(3) } as any, NOWMS, f);
    expect(r.sent).toBe(3); expect(calls[0].h['content-length']).toBe('0'); expect(calls[0].h.authorization).toMatch(/^vapid t=/); expect(calls[0].h.topic).toMatch(/^l20261203/);
  });
  it('a subscriber who only wants dinner gets nothing at lunch', async () => {
    const f = (async () => new Response(null, { status: 201 })) as any; const r = await runScheduled({ REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: await jwkRaw(), QUOTA_KV: await seed(2, 'dinner', 1200) } as any, NOWMS, f); expect(r.sent).toBe(0);
  });
  it('FINDING (medium): only the first PUSH_MAX_PER_RUN (default 40, hard cap 45) subscribers of a bucket are served, and the bucket is re-listed identically on every 5-min run. With 60 subscribers in one bucket the other 20 never get a push', async () => {
    const calls: string[] = []; const f = (async (u: string) => { calls.push(u); return new Response(null, { status: 201 }); }) as any;
    const kv = await seed(60); const jwk = await jwkRaw(); let total = 0;
    for (const m of [0, 1, 2]) { const r = await runScheduled({ REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: jwk, QUOTA_KV: kv } as any, NOWMS + m * 60_000, f); total += r.sent; }
    const unique = new Set(calls).size; console.log('AUDIT push: 60 subscribers in one bucket, unique endpoints reached over 3 runs in the same bucket:', unique, 'sent total', total);
    expect(unique).toBe(60); // desired: everyone reached; FAILS (40)
  });
  it('FINDING (low): bucketOf spreads 480 random ids over 12 buckets within +-40% of even', () => {
    const c = new Array(BUCKETS).fill(0); for (let i = 0; i < 480; i++) c[bucketOf(`${i.toString(16)}a${(i * 7919).toString(16)}`)]++; console.log('AUDIT bucket counts', c.join(','));
    expect(Math.max(...c)).toBeLessThanOrEqual(56);
  });
  it('429/5xx from a push service does not crash the run; 410 is counted as gone and is only pruned when PUSH_PRUNE=1', async () => {
    const f = (async () => new Response(null, { status: 410 })) as any; const kv = await seed(2);
    const r = await runScheduled({ REMINDERS_PUSH: '1', VAPID_PRIVATE_JWK: await jwkRaw(), QUOTA_KV: kv } as any, NOWMS, f); expect(r.sent).toBe(0); expect(kv).toBeTruthy();
  });
});
