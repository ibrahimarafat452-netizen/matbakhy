/** Rating-screen frequency store (client-side only - zero KV writes, owner decision 2026-12-02).
 *  The stars answer lives here on the device; only a written note leaves the device (POST /api/note). */
export interface RatingRec { shownAt: number; stars?: number }

const KEY = 'matbakhy:rating:v1';

/** (D) The designer spec says «مرة واحدة كل فترة» without naming the period; interpreted as once per 7 days. */
export const RATING_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const mem = new Map<string, string>();
const fallback: Store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); } };
const store = (s?: Store): Store => {
  if (s) return s;
  try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* blocked */ }
  return fallback;
};

export function readRating(s?: Store): RatingRec | null {
  try {
    const raw = store(s).getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as { shownAt?: unknown; stars?: unknown };
    if (typeof p?.shownAt !== 'number') return null;
    return { shownAt: p.shownAt, stars: typeof p.stars === 'number' ? p.stars : undefined };
  } catch { return null; }
}

export function shouldShowRating(now = Date.now(), s?: Store): boolean {
  const r = readRating(s);
  return !r || now - r.shownAt >= RATING_INTERVAL_MS;
}

const write = (rec: RatingRec, s?: Store) => { try { store(s).setItem(KEY, JSON.stringify(rec)); } catch { /* full/blocked */ } };

export function markRatingShown(now = Date.now(), s?: Store): void {
  write({ shownAt: now, stars: readRating(s)?.stars }, s);
}

export function saveRatingAnswer(stars: number, now = Date.now(), s?: Store): void {
  write({ shownAt: readRating(s)?.shownAt ?? now, stars }, s);
}

/** Per-dish stars (Ibrahim via main 2026-12-04: a rating after each dish). Device-only, zero KV writes; newest 60 dishes kept. */
const DISH_KEY = 'matbakhy:rating:dish:v1';
export function readDishRatings(s?: Store): Record<string, number> {
  try {
    const p = JSON.parse(store(s).getItem(DISH_KEY) ?? '{}') as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(p)) {
      const stars = typeof v === 'number' ? v : (v as { stars?: unknown })?.stars;
      if (typeof stars === 'number' && stars >= 1 && stars <= 5) out[k] = stars;
    }
    return out;
  } catch { return {}; }
}

/** When each dish was rated (device only). A rating written before the timestamp existed has no time, so it is left out:
 *  the 4-day exclusion cannot date it, and guessing a date would hide a dish the cook never rated today (Ibrahim via main
 *  2026-12-08: the rating needs a date for the exclusion). */
export function readDishRatingTimes(s?: Store): Record<string, number> {
  try {
    const p = JSON.parse(store(s).getItem(DISH_KEY) ?? '{}') as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(p)) {
      const at = typeof v === 'object' && v ? (v as { at?: unknown }).at : undefined;
      if (typeof at === 'number' && at > 0) out[k] = at;
    }
    return out;
  } catch { return {}; }
}
export function saveDishRating(dishId: string, stars: number, s?: Store, now = Date.now()): void {
  if (!dishId || !Number.isInteger(stars) || stars < 1 || stars > 5) return;
  const all = readDishRatings(s); delete all[dishId]; all[dishId] = stars; // re-insert so the newest is last
  const times = readDishRatingTimes(s);
  const keep = Object.fromEntries(Object.entries(all).slice(-60).map(([k, v]) => [k, { stars: v, at: k === dishId ? now : (times[k] ?? 0) }]));
  try { store(s).setItem(DISH_KEY, JSON.stringify(keep)); } catch { /* full/blocked */ }
}
