// Per-phone daily quota + IP caps, backed by KV.
// KV counters are read-increment-write and therefore NON-ATOMIC: this is best-effort limiting, not an exact
// counter. Under rare concurrent requests a user may get one extra generation; that is an accepted, documented
// tradeoff (Cloudflare Rate Limiting rules remain the stricter option once the account exists; see BLOCKERS.md).
import type { Env, KV } from './types';
import type { QuotaInfo } from '../../src/lib/recipe-engine/schema';

export const COOKIE_NAME = 'loqma_did';
const FALLBACK_SECRET = 'loqma-dev-insecure-secret'; // local dev only; production must set DEVICE_SECRET

// The quota day is the Africa/Cairo calendar day: the counter resets at midnight Cairo (designer copy:
// "بعد منتصف الليل بتوقيت القاهرة"), DST-aware. ICU resolves the offset, including transition days.
const cairoFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Cairo',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
interface CairoParts { year: number; month: number; day: number; hour: number; minute: number; second: number }
const cairoParts = (t: number): CairoParts => {
  const o: Record<string, number> = {};
  for (const p of cairoFmt.formatToParts(new Date(t))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o as unknown as CairoParts;
};
/** How far the Cairo wall clock is ahead of UTC at instant t (ms, second precision). */
const cairoOffsetMs = (t: number) => {
  const p = cairoParts(t);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
};

/** Cairo calendar day key (yyyyMMdd) scoping the quota counters. */
export const dayKey = (now: number) => {
  const p = cairoParts(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${p.year}${pad(p.month)}${pad(p.day)}`;
};
/** The global generation counter is sharded and keyed on the UTC day (main 2026-12-08, Ibrahim):
 *  - sharded: KV allows ONE write per second per key, so a single q:g:<day> key made two generations in the same second
 *    fail as unmetered. Each device always writes its own shard; the cap reads the sum of every shard.
 *  - UTC day: the free KV budget resets at 00:00 UTC, so a counter that rolls at Cairo midnight (+2) can spend two hours
 *    of a fresh day's budget on the previous day's cap. The device and IP counters stay on the Cairo day, because that is
 *    the day the cook sees.
 *  The legacy single key is still read (never written) so the day of the change loses nothing. */
const GLOBAL_SHARDS = 8;
const shardOf = (deviceId: string): number => {
  let h = 0;
  for (let i = 0; i < deviceId.length; i++) h = (h * 31 + deviceId.charCodeAt(i)) >>> 0;
  return h % GLOBAL_SHARDS;
};
export const utcDayKey = (now: number): string => new Date(now).toISOString().slice(0, 10).replace(/-/g, '');
const globalReadKeys = (now: number): string[] => {
  const d = utcDayKey(now);
  return [`q:g:${d}`, ...Array.from({ length: GLOBAL_SHARDS }, (_, i) => `q:g:${d}:${i}`)];
};
const globalWriteKey = (deviceId: string, now: number): string => `q:g:${utcDayKey(now)}:${shardOf(deviceId)}`;
async function readGlobal(kv: KV | undefined, now: number): Promise<{ n: number; failed: boolean }> {
  const rows = await Promise.all(globalReadKeys(now).map((k) => readCount(kv, k)));
  return { n: rows.reduce((a, r) => a + r.n, 0), failed: rows.some((r) => r.failed) };
}

/** Epoch seconds of the next midnight in Africa/Cairo. Fixed-point on the offset: constant within an hour, so it converges in <=2 steps even across a DST switch. */
export const resetAtSec = (now: number) => {
  const p = cairoParts(now);
  const wall = Date.UTC(p.year, p.month - 1, p.day + 1); // tomorrow 00:00 Cairo, read as if UTC (Date.UTC rolls month/year overflow)
  let t = wall - cairoOffsetMs(now);
  for (let i = 0; i < 3; i++) {
    const corrected = wall - cairoOffsetMs(t);
    if (corrected === t) break;
    t = corrected;
  }
  return Math.floor(t / 1000);
};

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)));
}

export interface Device {
  id: string;
  isNew: boolean;
  signed: boolean;
}

/** Reads (or mints) the signed device cookie. A bad signature counts as no cookie. */
export async function ensureDevice(request: Request, env: Env): Promise<Device> {
  const secret = env.DEVICE_SECRET || FALLBACK_SECRET;
  const raw = request.headers.get('cookie') ?? '';
  const m = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  const val = m?.[1] ?? '';
  const dot = val.lastIndexOf('.');
  if (dot > 0) {
    const id = val.slice(0, dot);
    const sig = val.slice(dot + 1);
    if (/^[a-zA-Z0-9-]{16,64}$/.test(id) && (await hmac(secret, id)) === sig) return { id, isNew: false, signed: true };
  }
  return { id: crypto.randomUUID(), isNew: true, signed: !env.DEVICE_SECRET };
}

export function deviceCookie(d: Device, env: Env, sig: string): string {
  const secure = env.APP_ENV === 'test' ? '' : ' Secure;';
  return `${COOKIE_NAME}=${d.id}.${sig}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=31536000`;
}
export const signDevice = (id: string, env: Env) => hmac(env.DEVICE_SECRET || FALLBACK_SECRET, id);

export async function ipHash(request: Request, env: Env): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.IP_SALT || FALLBACK_SECRET}:${ip}`));
  return hex(digest).slice(0, 16);
}

export interface Limits {
  perDay: number;
  ipPerDay: number;
  burstPerMin: number;
  globalCap?: number;
  /** When set with globalCap: once global use reaches this, only first-of-day requests (device count 0) pass, so newcomers keep a reserve. */
  extrasCap?: number;
  /** Lean KV mode: fewer writes per generation (free KV allows 1,000 writes/day). */
  lean: boolean;
}
export const limits = (env: Env): Limits => ({
  perDay: Math.max(1, Number(env.QUOTA_PER_DAY) || 5),
  ipPerDay: Math.max(1, Number(env.IP_DAILY_LIMIT) || 60),
  burstPerMin: Math.max(1, Number(env.BURST_PER_MIN) || 6),
  ...(env.GLOBAL_DAILY_CAP ? { globalCap: Math.max(1, Number(env.GLOBAL_DAILY_CAP)) } : {}),
  ...(env.GLOBAL_EXTRAS_CAP ? { extrasCap: Math.max(1, Number(env.GLOBAL_EXTRAS_CAP)) } : {}),
  lean: env.QUOTA_LEAN === '1',
});

interface CounterKeys {
  device: string;
  ip: string;
  burst: string;
  global?: string;
}
const keys = (deviceId: string, ip: string, now: number): CounterKeys => ({
  device: `q:d:${deviceId}:${dayKey(now)}`,
  ip: `q:ip:${ip}:${dayKey(now)}`,
  burst: `q:b:${deviceId}:${Math.floor(now / 60_000)}`,
});

// Per-isolate fallback: if a KV write fails (free-plan write limit, outage), the count is still kept in memory,
// so counters degrade to "per isolate" instead of silently becoming unlimited.
const memCounts = new Map<string, number>();
const memBurst = new Map<string, number>();
/** Per-isolate served reservations (key: the day-scoped device counter key). KV has no atomic read-modify-write, so concurrent
 * requests can all read the same count and over-serve (measured: 10/10 parallel requests served with the counter moving by 1).
 * Same-device requests almost always land on one isolate (the device cookie pins the colo) and JS is single-threaded, so a
 * synchronous in-isolate reservation closes that race; the KV post-increment re-check below bounds what cross-isolate races can serve. */
const memServed = new Map<string, number>();
/** Reads a counter and reports whether the KV read failed (then only the in-memory count, if any, is known). No shared state: safe under concurrency. */
const readCount = async (kv: KV | undefined, key: string): Promise<{ n: number; failed: boolean }> => {
  let v = 0;
  let failed = false;
  try {
    v = Number(await kv?.get(key)) || 0;
  } catch {
    failed = !memCounts.has(key);
  }
  return { n: Math.max(v, memCounts.get(key) ?? 0), failed };
};
const getCount = async (kv: KV | undefined, key: string): Promise<number> => (await readCount(kv, key)).n;
/** Writes a counter. Returns false when the KV write failed (free tier write budget exhausted, or KV down): the caller
 *  must then fail CLOSED for the AI path, because an unwritten counter means no device/IP/global cap survives across
 *  isolates and every request would spend a real provider call for free (auditor R6). */
const putCount = async (kv: KV | undefined, key: string, n: number, ttlSec: number): Promise<boolean> => {
  const v = Math.max(0, n);
  try {
    await kv?.put(key, String(v), { expirationTtl: Math.max(60, ttlSec) });
    memCounts.delete(key);
    return true;
  } catch {
    memCounts.set(key, v);
    if (memCounts.size > 5000) memCounts.clear();
    return false;
  }
};

/** Burst gate for requests that may never reach reserve() (a library serve). Memory-only in lean mode, so it costs no KV
 *  write; the caller passes burstCounted: true to reserve() so one request is never counted twice. */
export function burstGate(deviceId: string, env: Env, now = Date.now()): boolean {
  const L = limits(env);
  const key = `${deviceId}:${Math.floor(now / 60_000)}`;
  const n = memBurst.get(key) ?? 0;
  if (n >= L.burstPerMin) return false;
  memBurst.set(key, n + 1);
  if (memBurst.size > 5000) memBurst.clear();
  return true;
}

const memLibBurst = new Map<string, number>();
/** Burst gate for a pure library serve (no provider call, no KV write). Own memory counter and a much higher cap
 *  (5x the AI burst, 30/min by default) so a cook tapping «غيّرهم» every few seconds is never rate-limited, while the
 *  AI path keeps the strict burstGate above. Memory-only: zero KV writes. */
export function libraryBurstGate(deviceId: string, env: Env, now = Date.now()): boolean {
  const cap = limits(env).burstPerMin * 5;
  const key = `${deviceId}:${Math.floor(now / 60_000)}`;
  const n = memLibBurst.get(key) ?? 0;
  if (n >= cap) return false;
  memLibBurst.set(key, n + 1);
  if (memLibBurst.size > 5000) memLibBurst.clear();
  return true;
}

const memIpBurst = new Map<string, number>();
/** Per-IP burst for requests that can answer without reserve() (the library path serves for free). A client with no
 *  device cookie mints a NEW device id on every call, so the device burst gate never trips; this one is keyed on the
 *  hashed IP and lives in isolate memory (zero KV writes). 5x the device burst: a home NAT may hold a few devices. */
export const resetIpBurst = () => memIpBurst.clear();

/** Test helper: forget every in-memory burst and quota count (the fuzz harness makes thousands of calls from one address). */
export const resetAllGateMemory = () => { memCounts.clear(); memBurst.clear(); memServed.clear(); memLibBurst.clear(); memIpBurst.clear(); };
export function ipBurstGate(ip: string, env: Env, now = Date.now()): boolean {
  const cap = limits(env).burstPerMin * 5;
  const key = `${ip}:${Math.floor(now / 60_000)}`;
  const n = memIpBurst.get(key) ?? 0;
  if (n >= cap) return false;
  memIpBurst.set(key, n + 1);
  if (memIpBurst.size > 5000) memIpBurst.clear();
  return true;
}

/** Reserves one generation across device/IP/burst(/global) counters. Call refund() if the generation fails. */
export async function reserve(kv: KV | undefined, deviceId: string, ip: string, env: Env, now = Date.now(), opts: { burstCounted?: boolean } = {}): Promise<{ ok: boolean; quota: QuotaInfo; reason?: 'device' | 'ip' | 'burst' | 'global' | 'unmetered'; refund: () => Promise<void> }> {
  const L = limits(env);
  const k = keys(deviceId, ip, now);
  // A production deploy with no QUOTA_KV binding cannot meter anything across isolates: treat it like a missing secret and
  // refuse the AI path (the handler answers 503 AI_UNAVAILABLE; the library path never reaches reserve() and still serves).
  if (env.APP_ENV === 'production' && !kv) return { ok: false, quota: { limit: L.perDay, used: 0, remaining: L.perDay, resetAt: resetAtSec(now) }, reason: 'unmetered', refund: async () => {} };
  const gk = L.globalCap ? globalWriteKey(deviceId, now) : undefined;
  const burstKey = `${deviceId}:${Math.floor(now / 60_000)}`;
  const [dr, ir, kbr, gr] = await Promise.all([readCount(kv, k.device), readCount(kv, k.ip), L.lean ? Promise.resolve({ n: 0, failed: false }) : readCount(kv, k.burst), gk ? readGlobal(kv, now) : Promise.resolve({ n: 0, failed: false })]);
  const [d, i, kb, g] = [dr.n, ir.n, kbr.n, gr.n];
  const readFailed = dr.failed || ir.failed || kbr.failed || gr.failed; // counters could not be read: NEVER treat this request as a first-of-day one
  const b = L.lean ? memBurst.get(burstKey) ?? 0 : kb; // lean: burst is per isolate memory (0 KV writes); best effort
  const quota: QuotaInfo = { limit: L.perDay, used: d, remaining: Math.max(0, L.perDay - d), resetAt: resetAtSec(now), ...(gk && L.globalCap && L.extrasCap && g >= L.extrasCap ? { pressure: true } : {}) };
  const noop = async () => {};
  // Fail safe: unreadable counters mean we cannot tell a newcomer from a heavy user,
  // so refuse with the service-wide reason (honest "busy, try later" text), never with the user's own quota message.
  if (readFailed) return { ok: false, quota, reason: 'global', refund: noop };
  if (d >= L.perDay) return { ok: false, quota, reason: 'device', refund: noop };
  // The network cap is a real ceiling (Ibrahim item 26, via main 2026-12-07): EVERY generation counts on the IP counter and
  // EVERY device is subject to it, recorded counter or not. Lean mode used to count only a device's first generation of the
  // day and to skip the check for a device with d > 0, so a counted device could keep generating while the IP never moved.
  if (i >= L.ipPerDay) return { ok: false, quota, reason: 'ip', refund: noop };
  if (b >= L.burstPerMin) return { ok: false, quota, reason: 'burst', refund: noop };
  if (gk && L.globalCap && g >= L.globalCap) return { ok: false, quota, reason: 'global', refund: noop };
  // Newcomer reserve: past the extras cap only a device's first generation of the day passes.
  if (gk && L.globalCap && L.extrasCap && d >= 1 && g >= L.extrasCap) return { ok: false, quota, reason: 'global', refund: noop };
  // Synchronous in-isolate reservation: decided before any await can interleave another request for this device.
  const isoN = Math.max(memServed.get(k.device) ?? 0, d) + 1;
  if (isoN > L.perDay) return { ok: false, quota: { ...quota, used: L.perDay, remaining: 0 }, reason: 'device', refund: noop };
  memServed.set(k.device, isoN);
  if (memServed.size > 5000) memServed.clear();
  const ttl = Math.ceil((resetAtSec(now) * 1000 - now) / 1000) + 3600;
  const countIp = true; // item 26: the network counter is a per-generation ceiling, in lean mode too
  const resKey = `q:res:${deviceId}:${crypto.randomUUID()}`;
  if (L.lean && !opts.burstCounted) {
    memBurst.set(burstKey, b + 1);
    if (memBurst.size > 5000) memBurst.clear();
  }
  const [devWritten, ipWritten, burstWritten, globalWritten, resWritten] = await Promise.all([
    putCount(kv, k.device, d + 1, ttl),
    countIp ? putCount(kv, k.ip, i + 1, ttl) : Promise.resolve(true),
    L.lean ? Promise.resolve(true) : putCount(kv, k.burst, b + 1, 120),
    gk ? putCount(kv, gk, g + 1, ttl) : Promise.resolve(true),
    L.lean ? Promise.resolve(true) : putCount(kv, resKey, 1, ttl),
  ]);
  let refunded = false;
  // Fail closed (auditor R6): if any counter could not be written, this request cannot be metered, and serving it would
  // spend a provider call with no cap behind it across isolates. Refuse here; the caller answers from the library or
  // with a typed friendly message. The library path never reaches reserve(), so it is unaffected.
  if (!devWritten || !ipWritten || !burstWritten || !globalWritten || !resWritten) {
    memServed.set(k.device, Math.max(0, (memServed.get(k.device) ?? 1) - 1));
    return { ok: false, quota, reason: 'unmetered', refund: noop };
  }
  const releaseIso = () => memServed.set(k.device, Math.max(0, (memServed.get(k.device) ?? 1) - 1));
  const refundOver = async () => {
    releaseIso();
    const dc = await getCount(kv, k.device);
    await putCount(kv, k.device, dc - 1, ttl);
  };
  // Post-increment re-check (owner decision, E1 option a): if a cross-isolate race pushed the KV counter past the cap,
  // refuse and refund BEFORE anything is generated, so served stays within the cap; the race costs no provider call.
  const after = await getCount(kv, k.device);
  if (after > L.perDay) {
    await refundOver();
    return { ok: false, quota: { ...quota, used: L.perDay, remaining: 0 }, reason: 'device', refund: noop };
  }
  // Idempotent refund: a reservation is refunded at most once (lean: in-memory flag; default: reservation key in KV),
  // and the decrement re-reads the counter instead of writing back the stale value captured at reserve time.
  // A failed generation never stays charged. KV has no atomic RMW: concurrent requests can lose an increment/decrement;
  // this fails toward over-counting (never over-serving).
  const refund = async () => {
    if (L.lean) {
      if (refunded) return;
      refunded = true;
    } else {
      try {
        if ((await kv?.get(resKey)) === null || kv === undefined) return;
        await kv.delete(resKey);
      } catch {
        return; // KV error: leave the charge rather than risk a double refund
      }
    }
    const [dc, ic, bc, gc] = await Promise.all([getCount(kv, k.device), countIp ? getCount(kv, k.ip) : Promise.resolve(0), L.lean ? Promise.resolve(0) : getCount(kv, k.burst), gk ? getCount(kv, gk) : Promise.resolve(0)]);
    if (L.lean) memBurst.set(burstKey, Math.max(0, (memBurst.get(burstKey) ?? 1) - 1));
    releaseIso();
    await Promise.all([
      putCount(kv, k.device, dc - 1, ttl),
      countIp ? putCount(kv, k.ip, ic - 1, ttl) : Promise.resolve(),
      L.lean ? Promise.resolve() : putCount(kv, k.burst, bc - 1, 120),
      gk ? putCount(kv, gk, Math.max(0, gc - 1), ttl) : Promise.resolve(),
    ]);
  };
  const pressure = !!(gk && L.globalCap && L.extrasCap && g + 1 >= L.extrasCap);
  return { ok: true, quota: { ...quota, used: isoN, remaining: Math.max(0, L.perDay - isoN), ...(pressure ? { pressure: true } : {}) }, refund };
}

/** Read-only quota view for GET /api/quota. */
export async function quotaInfo(kv: KV | undefined, deviceId: string, env: Env, now = Date.now()): Promise<QuotaInfo> {
  const L = limits(env);
  const used = Math.max(await getCount(kv, `q:d:${deviceId}:${dayKey(now)}`), memServed.get(`q:d:${deviceId}:${dayKey(now)}`) ?? 0);
  const g = L.globalCap && L.extrasCap ? (await readGlobal(kv, now)).n : 0;
  return { limit: L.perDay, used: Math.min(used, L.perDay), remaining: Math.max(0, L.perDay - used), resetAt: resetAtSec(now), ...(L.globalCap && L.extrasCap && g >= L.extrasCap ? { pressure: true } : {}) };
}
