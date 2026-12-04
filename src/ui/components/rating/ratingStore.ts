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
