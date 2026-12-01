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
const putCount = async (kv: KV | undefined, key: string, n: number, ttlSec: number) => {
  const v = Math.max(0, n);
  try {
    await kv?.put(key, String(v), { expirationTtl: Math.max(60, ttlSec) });
    memCounts.delete(key);
  } catch {
    memCounts.set(key, v);
    if (memCounts.size > 5000) memCounts.clear();
  }
};

/** Reserves one generation across device/IP/burst(/global) counters. Call refund() if the generation fails. */
export async function reserve(kv: KV | undefined, deviceId: string, ip: string, env: Env, now = Date.now()): Promise<{ ok: boolean; quota: QuotaInfo; reason?: 'device' | 'ip' | 'burst' | 'global'; refund: () => Promise<void> }> {
  const L = limits(env);
  const k = keys(deviceId, ip, now);
  const gk = L.globalCap ? `q:g:${dayKey(now)}` : undefined;
  const burstKey = `${deviceId}:${Math.floor(now / 60_000)}`;
  const [dr, ir, kbr, gr] = await Promise.all([readCount(kv, k.device), readCount(kv, k.ip), L.lean ? Promise.resolve({ n: 0, failed: false }) : readCount(kv, k.burst), gk ? readCount(kv, gk) : Promise.resolve({ n: 0, failed: false })]);
  const [d, i, kb, g] = [dr.n, ir.n, kbr.n, gr.n];
  const readFailed = dr.failed || ir.failed || kbr.failed || gr.failed; // counters could not be read: NEVER treat this request as a first-of-day one
  const b = L.lean ? memBurst.get(burstKey) ?? 0 : kb; // lean: burst is per isolate memory (0 KV writes); best effort
  const quota: QuotaInfo = { limit: L.perDay, used: d, remaining: Math.max(0, L.perDay - d), resetAt: resetAtSec(now), ...(gk && L.globalCap && L.extrasCap && g >= L.extrasCap ? { pressure: true } : {}) };
  const noop = async () => {};
  // Fail safe: unreadable counters mean we cannot tell a newcomer from a heavy user,
  // so refuse with the service-wide reason (honest "busy, try later" text), never with the user's own quota message.
  if (readFailed) return { ok: false, quota, reason: 'global', refund: noop };
  if (d >= L.perDay) return { ok: false, quota, reason: 'device', refund: noop };
  // Lean mode: the IP counter counts NEW devices per IP per day (written only on a device's first generation of the day), so a
  // cookie-clearing client is still counted on every request while a normal user costs one IP write per day.
  if (i >= L.ipPerDay && (!L.lean || d === 0)) return { ok: false, quota, reason: 'ip', refund: noop };
  if (b >= L.burstPerMin) return { ok: false, quota, reason: 'burst', refund: noop };
  if (gk && L.globalCap && g >= L.globalCap) return { ok: false, quota, reason: 'global', refund: noop };
  // Newcomer reserve: past the extras cap only a device's first generation of the day passes.
  if (gk && L.globalCap && L.extrasCap && d >= 1 && g >= L.extrasCap) return { ok: false, quota, reason: 'global', refund: noop };
  const ttl = Math.ceil((resetAtSec(now) * 1000 - now) / 1000) + 3600;
  const countIp = !L.lean || d === 0;
  const resKey = `q:res:${deviceId}:${crypto.randomUUID()}`;
  if (L.lean) {
    memBurst.set(burstKey, b + 1);
    if (memBurst.size > 5000) memBurst.clear();
  }
  await Promise.all([
    putCount(kv, k.device, d + 1, ttl),
    countIp ? putCount(kv, k.ip, i + 1, ttl) : Promise.resolve(),
    L.lean ? Promise.resolve() : putCount(kv, k.burst, b + 1, 120),
    gk ? putCount(kv, gk, g + 1, ttl) : Promise.resolve(),
    L.lean ? Promise.resolve() : putCount(kv, resKey, 1, ttl),
  ]);
  // Idempotent refund: a reservation is refunded at most once (lean: in-memory flag; default: reservation key in KV),
  // and the decrement re-reads the counter instead of writing back the stale value captured at reserve time.
  // A failed generation never stays charged. KV has no atomic RMW: concurrent requests can lose an increment/decrement;
  // this fails toward over-counting (never over-serving).
  let refunded = false;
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
    await Promise.all([
      putCount(kv, k.device, dc - 1, ttl),
      countIp ? putCount(kv, k.ip, ic - 1, ttl) : Promise.resolve(),
      L.lean ? Promise.resolve() : putCount(kv, k.burst, bc - 1, 120),
      gk ? putCount(kv, gk, gc - 1, ttl) : Promise.resolve(),
    ]);
  };
  const pressure = !!(gk && L.globalCap && L.extrasCap && g + 1 >= L.extrasCap);
  return { ok: true, quota: { ...quota, used: d + 1, remaining: Math.max(0, L.perDay - d - 1), ...(pressure ? { pressure: true } : {}) }, refund };
}

/** Read-only quota view for GET /api/quota. */
export async function quotaInfo(kv: KV | undefined, deviceId: string, env: Env, now = Date.now()): Promise<QuotaInfo> {
  const L = limits(env);
  const used = await getCount(kv, `q:d:${deviceId}:${dayKey(now)}`);
  const g = L.globalCap && L.extrasCap ? await getCount(kv, `q:g:${dayKey(now)}`) : 0;
  return { limit: L.perDay, used: Math.min(used, L.perDay), remaining: Math.max(0, L.perDay - used), resetAt: resetAtSec(now), ...(L.globalCap && L.extrasCap && g >= L.extrasCap ? { pressure: true } : {}) };
}
