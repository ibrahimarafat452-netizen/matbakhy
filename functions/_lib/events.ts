// Aggregate usage counters (no cookies, no device id, no personal data).
// One KV key per UTC day ("ev:YYYY-MM-DD") holds { w, c: { "<event>|<src>": n } }.
// One KV write per accepted beacon. Writes stop at EV_DAILY_WRITE_CAP (default 300) so the shared free KV budget (1,000/day) is never touched by counting.
import type { Env } from './types';

export const EVENT_NAMES = ['first_open', 'return_visit', 'ingredients_pick', 'generate'] as const;
export type EventName = (typeof EVENT_NAMES)[number];
export interface DayCounters { w: number; c: Record<string, number> }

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
export const evEnabled = (env: Env): boolean => env.EV_ENABLED === '1' && !!(globalThis as any).__wrapKV(env.QUOTA_KV);
const cap = (env: Env): number => Math.max(0, Number(env.EV_DAILY_WRITE_CAP ?? 300) || 300);

/** Parse and whitelist a beacon body. Unknown names are dropped; at most 5 events, count 1 each. */
export function parseBeacon(raw: string): { events: EventName[]; src: string } | null {
  if (raw.length > 512) return null;
  let b: unknown;
  try { b = JSON.parse(raw); } catch { return null; }
  if (!b || typeof b !== 'object') return null;
  const o = b as { e?: unknown; src?: unknown };
  if (!Array.isArray(o.e)) return null;
  const events = [...new Set(o.e.filter((n): n is EventName => typeof n === 'string' && (EVENT_NAMES as readonly string[]).includes(n)))].slice(0, 5);
  return events.length ? { events, src: cleanSrc(o.src) } : null;
}

export async function recordEvents(env: Env, events: EventName[], src: string, now = new Date()): Promise<'ok' | 'capped' | 'off'> {
  if (!evEnabled(env)) return 'off';
  const kv = (globalThis as any).__wrapKV(env.QUOTA_KV)!;
  const key = dayKey(now);
  const cur = parseDay(await kv.get(key));
  if (cur.w >= cap(env)) return 'capped';
  for (const e of events) { const k = `${e}|${src}`; cur.c[k] = (cur.c[k] ?? 0) + 1; }
  cur.w += 1;
  await kv.put(key, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 90 });
  return 'ok';
}

export async function readDays(env: Env, days: number, now = new Date()): Promise<Array<{ day: string } & DayCounters>> {
  const out: Array<{ day: string } & DayCounters> = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getTime() - i * 86400000);
    const v = parseDay(await (globalThis as any).__wrapKV(env.QUOTA_KV)!.get(dayKey(d)));
    out.push({ day: dayKey(d).slice(3), ...v });
  }
  return out;
}
