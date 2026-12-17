// Aggregate usage counters (no cookies, no device id, no personal data).
// One KV key per UTC day ("ev:YYYY-MM-DD") holds { w, c: { "<event>|<src>": n } }.
// One KV write per accepted beacon. Writes stop at EV_DAILY_WRITE_CAP (default 300) so the shared free KV budget (1,000/day) is never touched by counting.
import type { Env } from './types';

export const EVENT_NAMES = ['first_open', 'return_visit', 'ingredients_pick', 'generate', 'dishes_shown'] as const;
export type EventName = (typeof EVENT_NAMES)[number];
/** The numbers a dishes_shown beacon carries (Ibrahim via main 2026-12-17): dishes on screen, which source served them,
 *  and how many ingredients were picked. Whitelisted here so nothing else can ride along. */
export interface ShownPayload { n: number; from: 'library' | 'server'; ing: number }
export interface DayCounters { w: number; c: Record<string, number>; d?: { shows: number; dishes: number; ingredients: number } }

const parseDay = (raw: string | null): DayCounters => {
  try { const v = raw ? (JSON.parse(raw) as DayCounters) : null; if (v && typeof v.w === 'number' && v.c && typeof v.c === 'object') return v; } catch { /* fall through */ }
  return { w: 0, c: {} };
};
const SRC_RE = /^[a-z0-9_-]{1,24}$/;
export const cleanSrc = (s: unknown): string => {
  const v = typeof s === 'string' ? s.toLowerCase() : '';
  return SRC_RE.test(v) ? v : 'direct';
};
export const dayKey = (d = new Date()): string => `ev:${d.toISOString().slice(0, 10)}`;
export const evEnabled = (env: Env): boolean => env.EV_ENABLED === '1' && !!env.QUOTA_KV;
const cap = (env: Env): number => Math.max(0, Number(env.EV_DAILY_WRITE_CAP ?? 300) || 300);

/** Parse and whitelist a beacon body. Unknown names are dropped; at most 5 events, count 1 each. The dishes_shown
 *  numbers are kept only when that event is actually in the beacon. */
export function parseBeacon(raw: string): { events: EventName[]; src: string; dev: string | null; p?: ShownPayload } | null {
  if (raw.length > 512) return null;
  let b: unknown;
  try { b = JSON.parse(raw); } catch { return null; }
  if (!b || typeof b !== 'object') return null;
  const o = b as { e?: unknown; src?: unknown; d?: unknown; p?: unknown };
  if (!Array.isArray(o.e)) return null;
  const events = [...new Set(o.e.filter((n): n is EventName => typeof n === 'string' && (EVENT_NAMES as readonly string[]).includes(n)))].slice(0, 5);
  const dev = typeof o.d === 'string' && /^[0-9a-f-]{36}$/.test(o.d) ? o.d : null;
  const p = events.includes('dishes_shown') ? cleanShown(o.p) : null;
  return events.length ? { events, src: cleanSrc(o.src), dev, ...(p ? { p } : {}) } : null;
}

const smallInt = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 50 ? Math.round(v) : null);
/** Only the three numbers, only in range, only the two source names. Anything else is dropped, not repaired. */
export function cleanShown(p: unknown): ShownPayload | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as { n?: unknown; from?: unknown; ing?: unknown };
  const n = smallInt(o.n);
  const ing = smallInt(o.ing);
  const from = o.from === 'library' || o.from === 'server' ? o.from : null;
  return n === null || ing === null || !from ? null : { n, from, ing };
}

/** One KV key per device, holding ONLY the random id (as the key) and counters in the key's metadata: first day, last
 *  day, visits, and how many visits produced a generation. Nothing else is ever attached (main 2026-12-16). The metadata
 *  is what /api/ev reads, so counting devices costs no extra reads. */
export const deviceKey = (id: string): string => `dv:${id}`;

interface DevMeta { f: string; l: string; v: number; g?: number }
/** The parts of the Workers KV API the device counter needs; Env's KV type only carries get/put/delete. */
interface KvMeta {
  getWithMetadata<T, M>(k: string): Promise<{ value: T | null; metadata: M | null } | null>;
  list<M>(o: { prefix: string; limit?: number; cursor?: string }): Promise<{ keys: Array<{ name: string; metadata?: M }>; list_complete: boolean; cursor?: string }>;
}
const kvMeta = (kv: unknown): Partial<KvMeta> => kv as Partial<KvMeta>;

export async function recordDevice(env: Env, id: string, generated: boolean, now = new Date()): Promise<void> {
  if (!evEnabled(env)) return;
  const kv = env.QUOTA_KV!;
  try {
    // A plain value, not key metadata: getWithMetadata is not on every KV binding this project runs against, and a silent
    // catch hid that (measured 2026-12-16: zero dv: keys while the daily counters worked). get/put exist everywhere.
    const k = deviceKey(id);
    let prev: DevMeta | null = null;
    try { const raw = await kv.get(k); if (raw) prev = JSON.parse(raw) as DevMeta; } catch { prev = null; }
    const day = now.toISOString().slice(0, 10);
    const meta: DevMeta = { f: prev?.f ?? day, l: day, v: (prev?.v ?? 0) + 1, ...(prev?.g || generated ? { g: (prev?.g ?? 0) + (generated ? 1 : 0) } : {}) };
    await kv.put(k, JSON.stringify(meta), { expirationTtl: 60 * 60 * 24 * 180 });
  } catch { /* counting must never surface an error */ }
}

/** Unique / returning / reached-a-generation device counts. Reads at most 200 device keys so one owner read stays cheap. */
export async function readDevices(env: Env): Promise<{ unique: number; returning: number; reachedGenerate: number }> {
  const out = { unique: 0, returning: 0, reachedGenerate: 0 };
  const full = kvMeta(env.QUOTA_KV);
  if (typeof full.list !== 'function') return out;
  try {
    const page = await full.list<DevMeta>({ prefix: 'dv:', limit: 200 });
    for (const k of page.keys) {
      out.unique += 1;
      const m = k.metadata ?? (await env.QUOTA_KV!.get(k.name).then((v) => (v ? (JSON.parse(v) as DevMeta) : null)).catch(() => null));
      if (m && m.v > 1) out.returning += 1;
      if (m && (m.g ?? 0) > 0) out.reachedGenerate += 1;
    }
  } catch { /* a KV hiccup reports zeros, never an error */ }
  return out;
}

export async function recordEvents(env: Env, events: EventName[], src: string, now = new Date(), shown?: ShownPayload): Promise<'ok' | 'capped' | 'off'> {
  if (!evEnabled(env)) return 'off';
  const kv = env.QUOTA_KV!;
  const key = dayKey(now);
  const cur = parseDay(await kv.get(key));
  if (cur.w >= cap(env)) return 'capped';
  for (const e of events) {
    // a dishes_shown count is split by the source that served the page, the same `name|tag` shape as the other counters.
    // A beacon that lost its payload is counted as `unknown`, never under the visit's source tag: a show with no source
    // would otherwise land in `direct` (or whatever ?src= said) and quietly colour the numbers (ops agent 2026-12-17).
    const k = e === 'dishes_shown' ? `${e}|${shown ? shown.from : 'unknown'}` : `${e}|${src}`;
    cur.c[k] = (cur.c[k] ?? 0) + 1;
  }
  if (shown && events.includes('dishes_shown')) {
    // the numbers are summed, not stored per event, so the day key keeps one fixed shape and one KV write
    const d = cur.d ?? { shows: 0, dishes: 0, ingredients: 0 };
    cur.d = { shows: d.shows + 1, dishes: d.dishes + shown.n, ingredients: d.ingredients + shown.ing };
  }
  cur.w += 1;
  await kv.put(key, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 90 });
  return 'ok';
}

export async function readDays(env: Env, days: number, now = new Date()): Promise<Array<{ day: string } & DayCounters>> {
  const out: Array<{ day: string } & DayCounters> = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getTime() - i * 86400000);
    const v = parseDay(await env.QUOTA_KV!.get(dayKey(d)));
    out.push({ day: dayKey(d).slice(3), ...v });
  }
  return out;
}
