/** Dishes this device was served in earlier sessions/days (owner 2026-12-02: no repeats across sessions). Client-side only;
 *  sent as recentRecipeNames, a soft preference the library uses to rank other dishes first. */
const KEY = 'matbakhy:recent:v1';
const CAP = 45; // main 2026-12-08: the last 45 dishes this device was served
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

/** The list the request carries must not change while the cook is looking at one fridge (main 2026-12-08, QA):
 *  pushRecent runs after every generation, so sending readRecent() made each reload a different question and the
 *  third card moved. A snapshot is taken when the selection or the meal changes, and again when a cook finishes -
 *  never inside a browse - so the same fridge sends the same request every time. */
const SNAP = 'matbakhy:recent:snap:v1';
type Snap = { key: string; names: string[] };
/** The fridge the snapshot belongs to: the picks plus the meal. Same string in store.tsx, useRecipes.ts and Cooking.tsx. */
export function fridgeKey(selection: { id: string }[], mealType: string): string {
  return `${selection.map((x) => x.id).join(',')}|${mealType}`;
}
/** The list a request carries: the frozen one when it belongs to this fridge, otherwise the live one. */
export function readRecentSnapshot(key: string): string[] {
  try {
    const raw = store().getItem(SNAP);
    if (raw === null) return readRecent();
    const snap = JSON.parse(raw) as Snap;
    if (snap && snap.key === key && Array.isArray(snap.names)) return snap.names.filter((x): x is string => typeof x === 'string');
    return readRecent();
  } catch { return readRecent(); }
}
/** Freeze the list for this fridge. A remount with the same key changes nothing (main 2026-12-08: a reload is also a
 *  first mount, so writing unconditionally re-froze the list the reload had just grown and made every reload a new
 *  question). `force` is for a finished cook, which must re-freeze so the dish he just cooked does not come back. */
export function refreshRecentSnapshot(key: string, force = false, s?: Store): void {
  try {
    const raw = store(s).getItem(SNAP);
    const cur = raw ? (JSON.parse(raw) as Snap) : null;
    if (!force && cur && cur.key === key) return;
    store(s).setItem(SNAP, JSON.stringify({ key, names: readRecent(s) } satisfies Snap));
  } catch { /* full or blocked */ }
}

/** A new app launch takes a new rotation seed; a reload inside the same session keeps the one it started with, so the
 *  list never re-shuffles under the cook (main 2026-12-08). Session-scoped, never stored on the server. */
const OPEN = 'matbakhy:open:v1';
export function openNonce(s?: { getItem(k: string): string | null; setItem(k: string, v: string): void }): number {
  try {
    const st = s ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    if (!st) return Date.now() % 2147483647;
    const cur = st.getItem(OPEN);
    if (cur !== null) return Number(cur) || 0;
    const v = Date.now() % 2147483647;
    st.setItem(OPEN, String(v));
    return v;
  } catch { return Date.now() % 2147483647; }
}
