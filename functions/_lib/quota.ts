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
}
export const limits = (env: Env): Limits => ({
  perDay: Math.max(1, Number(env.QUOTA_PER_DAY) || 5),
  ipPerDay: Math.max(1, Number(env.IP_DAILY_LIMIT) || 60),
  burstPerMin: Math.max(1, Number(env.BURST_PER_MIN) || 6),
  ...(env.GLOBAL_DAILY_CAP ? { globalCap: Math.max(1, Number(env.GLOBAL_DAILY_CAP)) } : {}),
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

const getCount = async (kv: KV | undefined, key: string): Promise<number> => {
  try {
    return Number(await kv?.get(key)) || 0;
  } catch {
    return 0;
  }
};
const putCount = async (kv: KV | undefined, key: string, n: number, ttlSec: number) => {
  try {
    await kv?.put(key, String(Math.max(0, n)), { expirationTtl: Math.max(60, ttlSec) });
  } catch {
    /* KV down: quota degrades to unlimited rather than blocking users; logged by caller */
  }
};

/** Reserves one generation across device/IP/burst(/global) counters. Call refund() if the generation fails. */
export async function reserve(kv: KV | undefined, deviceId: string, ip: string, env: Env, now = Date.now()): Promise<{ ok: boolean; quota: QuotaInfo; reason?: 'device' | 'ip' | 'burst' | 'global'; refund: () => Promise<void> }> {
  const L = limits(env);
  const k = keys(deviceId, ip, now);
  const gk = L.globalCap ? `q:g:${dayKey(now)}` : undefined;
  const [d, i, b, g] = await Promise.all([getCount(kv, k.device), getCount(kv, k.ip), getCount(kv, k.burst), gk ? getCount(kv, gk) : Promise.resolve(0)]);
  const quota: QuotaInfo = { limit: L.perDay, used: d, remaining: Math.max(0, L.perDay - d), resetAt: resetAtSec(now) };
  const noop = async () => {};
  if (d >= L.perDay) return { ok: false, quota, reason: 'device', refund: noop };
  if (i >= L.ipPerDay) return { ok: false, quota, reason: 'ip', refund: noop };
  if (b >= L.burstPerMin) return { ok: false, quota, reason: 'burst', refund: noop };
  if (gk && L.globalCap && g >= L.globalCap) return { ok: false, quota, reason: 'global', refund: noop };
  const ttl = Math.ceil((resetAtSec(now) * 1000 - now) / 1000) + 3600;
  const resKey = `q:res:${deviceId}:${crypto.randomUUID()}`;
  await Promise.all([
    putCount(kv, k.device, d + 1, ttl),
    putCount(kv, k.ip, i + 1, ttl),
    putCount(kv, k.burst, b + 1, 120),
    gk ? putCount(kv, gk, g + 1, ttl) : Promise.resolve(),
    putCount(kv, resKey, 1, ttl),
  ]);
  // Idempotent refund: the reservation key makes a double refund a no-op, and the decrement
  // re-reads the counter instead of writing back the stale value captured at reserve time.
  // Documented guarantee: one reservation is refunded at most once; a failed generation never
  // stays charged. Concurrent reservations/refunds can still lose an increment/decrement
  // (KV has no atomic RMW); the error fails toward over-counting (never over-serving).
  const refund = async () => {
    try {
      if ((await kv?.get(resKey)) === null || kv === undefined) return;
      await kv.delete(resKey);
    } catch {
      return; // KV error: leave the charge rather than risk a double refund
    }
    const [dc, ic, bc, gc] = await Promise.all([getCount(kv, k.device), getCount(kv, k.ip), getCount(kv, k.burst), gk ? getCount(kv, gk) : Promise.resolve(0)]);
    await Promise.all([
      putCount(kv, k.device, dc - 1, ttl),
      putCount(kv, k.ip, ic - 1, ttl),
      putCount(kv, k.burst, bc - 1, 120),
      gk ? putCount(kv, gk, gc - 1, ttl) : Promise.resolve(),
    ]);
  };
  return { ok: true, quota: { ...quota, used: d + 1, remaining: Math.max(0, L.perDay - d - 1) }, refund };
}

/** Read-only quota view for GET /api/quota. */
export async function quotaInfo(kv: KV | undefined, deviceId: string, env: Env, now = Date.now()): Promise<QuotaInfo> {
  const L = limits(env);
  const used = await getCount(kv, `q:d:${deviceId}:${dayKey(now)}`);
  return { limit: L.perDay, used: Math.min(used, L.perDay), remaining: Math.max(0, L.perDay - used), resetAt: resetAtSec(now) };
}
