/** Dishes this device was served in earlier sessions/days (owner 2026-12-02: no repeats across sessions). Client-side only;
 *  sent as recentRecipeNames, a soft preference the library uses to rank other dishes first. */
const KEY = 'matbakhy:recent:v1';
const CAP = 40;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const mem = new Map<string, string>();
const fallback: Store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); } };
const store = (s?: Store): Store => {
  if (s) return s;
  try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* blocked */ }
  return fallback;
};
export function readRecent(s?: Store): string[] {
  try {
    const p = JSON.parse(store(s).getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(p) ? p.filter((x): x is string => typeof x === 'string').slice(-CAP) : [];
  } catch { return []; }
}
export function pushRecent(names: string[], s?: Store): void {
  try {
    const keep = readRecent(s).filter((n) => !names.includes(n));
    store(s).setItem(KEY, JSON.stringify([...keep, ...names].slice(-CAP)));
  } catch { /* full or blocked */ }
}
