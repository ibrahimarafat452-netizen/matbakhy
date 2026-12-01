// Per-phone daily quota + IP caps, backed by KV.
// KV counters are read-increment-write and therefore NON-ATOMIC: this is best-effort limiting, not an exact
// counter. Under rare concurrent requests a user may get one extra generation; that is an accepted, documented
// tradeoff (Cloudflare Rate Limiting rules remain the stricter option once the account exists; see BLOCKERS.md).
import type { Env, KV } from './types';
import type { QuotaInfo } from '../../src/lib/recipe-engine/schema';
import { configFromEnv, deviceTier, effectiveDevices, type FairShareConfig, type QuotaTier } from './fairshare';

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
  ipPerDay: number;
  burst10Min: number; // generations per 10 minutes per device (lead: 3)
  ipPerMin: number; // requests per minute per IP (lead: 5)
  concurrent: number; // in-flight generations per device (lead: 1)
  globalCap?: number;
}
export const limits = (env: Env): Limits => ({
  ipPerDay: Math.max(1, Number(env.IP_DAILY_LIMIT) || 60),
  burst10Min: Math.max(1, Number(env.BURST_10MIN) || 3),
  ipPerMin: Math.max(1, Number(env.IP_PER_MIN) || 5),
  concurrent: Math.max(1, Number(env.CONCURRENT_PER_DEVICE) || 1),
  ...(env.GLOBAL_DAILY_CAP ? { globalCap: Math.max(1, Number(env.GLOBAL_DAILY_CAP)) } : {}),
});

interface CounterKeys {
  device: string;
  ip: string;
  w10: string; // 10-minute generation window per device
  ipm: string; // per-minute request window per IP
  conc: string; // in-flight marker per device
  seen: string; // first-seen-today marker per device
  devs: string; // distinct devices seen today (planning input)
  gen: string; // general-pool generations spent today
  global?: string;
}
const keys = (deviceId: string, ip: string, now: number): CounterKeys => ({
  device: `q:d:${deviceId}:${dayKey(now)}`,
  ip: `q:ip:${ip}:${dayKey(now)}`,
  w10: `q:w10:${deviceId}:${Math.floor(now / 600_000)}`,
  ipm: `q:ipm:${ip}:${Math.floor(now / 60_000)}`,
  conc: `q:conc:${deviceId}`,
  seen: `q:seen:${deviceId}:${dayKey(now)}`,
  devs: `q:devs:${dayKey(now)}`,
  gen: `q:gen:${dayKey(now)}`,
});

/** What the device could still do right now, and the honest number the UI counts down. */
const view = (d: number, devicesSeen: number, gen: number, now: number, cfg: FairShareConfig) => {
  const t = deviceTier({ usedToday: d, now, devicesSeen, generalSpentToday: gen, cfg });
  const guaranteedLeft = Math.max(0, cfg.guaranteed - d);
  const extraLeft = t.tier === 'closed' ? 0 : Math.max(0, Math.min(t.extraAllowance, cfg.deviceCap) - Math.max(0, d - cfg.guaranteed));
  const remaining = Math.max(0, Math.min(cfg.deviceCap - d, guaranteedLeft + extraLeft));
  const quota: QuotaInfo = { limit: t.limit, used: Math.min(d, t.limit), remaining, resetAt: resetAtSec(now), tier: t.tier as QuotaTier, ...(t.reason ? { reason: t.reason } : {}) };
  return { t, quota };
};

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

export interface ReserveResult {
  ok: boolean;
  quota: QuotaInfo;
  reason?: 'device' | 'ip' | 'burst' | 'global';
  /** Marks the reservation consumed: clears the in-flight marker and charges the general pool on the extra tier. */
  commit: () => Promise<void>;
  /** Returns the reservation (generation failed): restores counters, clears the in-flight marker. */
  refund: () => Promise<void>;
}

/** Reserves one generation across fair-share/device/IP/burst(/global) counters. Call refund() if the generation fails, commit() when it succeeds. */
export async function reserve(kv: KV | undefined, deviceId: string, ip: string, env: Env, now = Date.now()): Promise<ReserveResult> {
  const L = limits(env);
  const cfg = configFromEnv(env);
  const k = keys(deviceId, ip, now);
  const gk = L.globalCap ? `q:g:${dayKey(now)}` : undefined;
  const [d, i, w10, ipm, conc, seen, devs, gen, g] = await Promise.all([
    getCount(kv, k.device),
    getCount(kv, k.ip),
    getCount(kv, k.w10),
    getCount(kv, k.ipm),
    getCount(kv, k.conc),
    getCount(kv, k.seen),
    getCount(kv, k.devs),
    getCount(kv, k.gen),
    gk ? getCount(kv, gk) : Promise.resolve(0),
  ]);
  const devicesSeen = effectiveDevices(devs + (seen ? 0 : 1), cfg); // this device counts even on its first contact
  const { t, quota } = view(d, devicesSeen, gen, now, cfg);
  const noop = async () => {};
  const deny = (reason: ReserveResult['reason']): ReserveResult => ({ ok: false, quota, reason, commit: noop, refund: noop });
  if (conc >= L.concurrent) return deny('burst'); // one generation at a time per device
  if (w10 >= L.burst10Min) return deny('burst');
  if (ipm >= L.ipPerMin) return deny('burst');
  if (t.tier === 'closed') return deny('device');
  if (i >= L.ipPerDay) return deny('ip');
  if (gk && L.globalCap && g >= L.globalCap) return deny('global');
  const ttl = Math.ceil((resetAtSec(now) * 1000 - now) / 1000) + 3600;
  await Promise.all([
    putCount(kv, k.device, d + 1, ttl),
    putCount(kv, k.ip, i + 1, ttl),
    putCount(kv, k.w10, w10 + 1, 1200),
    putCount(kv, k.ipm, ipm + 1, 120),
    putCount(kv, k.conc, 1, 60), // backstop TTL; commit/refund clear it
    ...(seen ? [] : [putCount(kv, k.seen, 1, ttl), putCount(kv, k.devs, devs + 1, ttl)]),
    gk ? putCount(kv, gk, g + 1, ttl) : Promise.resolve(),
  ]);
  const clearConc = async () => {
    try {
      await kv?.delete(k.conc);
    } catch {
      /* marker expires on its own within 60s */
    }
  };
  const commit = async () => {
    await clearConc();
    if (t.tier === 'extra') await putCount(kv, k.gen, gen + 1, ttl); // extra-tier generations spend the general pool
  };
  const refund = async () => {
    await clearConc();
    await Promise.all([
      putCount(kv, k.device, d, ttl),
      putCount(kv, k.ip, i, ttl),
      putCount(kv, k.w10, w10, 1200),
      putCount(kv, k.ipm, ipm, 120),
      gk ? putCount(kv, gk, g, ttl) : Promise.resolve(),
    ]);
  };
  return { ok: true, quota: view(d + 1, devicesSeen, gen + (t.tier === 'extra' ? 1 : 0), now, cfg).quota, commit, refund };
}

/** Read-only quota view for GET /api/quota. */
export async function quotaInfo(kv: KV | undefined, deviceId: string, env: Env, now = Date.now()): Promise<QuotaInfo> {
  const cfg = configFromEnv(env);
  const day = dayKey(now);
  const [d, devs, gen] = await Promise.all([getCount(kv, `q:d:${deviceId}:${day}`), getCount(kv, `q:devs:${day}`), getCount(kv, `q:gen:${day}`)]);
  return view(d, effectiveDevices(devs, cfg), gen, now, cfg).quota;
}
