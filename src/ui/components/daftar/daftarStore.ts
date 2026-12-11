/** Shamshon's notebook: one entry per dish that was actually cooked. Client-side only (zero KV writes). */
export interface DaftarEntry {
  id: string; name: string; img: string;
  count: number; firstAt: number; lastAt: number;
  /** cook timestamps of the last 30 days, for «أكلة الأسبوع» */
  log: number[];
  thumb: 0 | 1 | -1;
  /** the user's own photo of the cooked dish: a small jpeg data URL, kept on this device only */
  photo?: string;
}
const KEY = 'matbakhy:daftar:v1';
const DAY = 24 * 60 * 60 * 1000;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const mem = new Map<string, string>();
const fallback: Store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); } };
const store = (s?: Store): Store => {
  if (s) return s;
  try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* blocked */ }
  return fallback;
};

const valid = (e: unknown): e is DaftarEntry => {
  const x = e as DaftarEntry;
  return !!x && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.img === 'string' && typeof x.count === 'number'
    && typeof x.firstAt === 'number' && typeof x.lastAt === 'number' && Array.isArray(x.log) && (x.thumb === 0 || x.thumb === 1 || x.thumb === -1);
};
/** The only dishes the rotation holds (Ibrahim 2026-12-08, via main 2026-12-11): a dish the cook actually COOKED and RATED,
 *  for two days. A dish that merely appeared is never held, so this reads the notebook, not the screen. */
export function heldDishNames(now = Date.now(), s?: Store): string[] {
  const TWO_DAYS = 2 * DAY;
  return readDaftar(s).filter((e) => e.thumb !== 0 && now - e.lastAt < TWO_DAYS).map((e) => e.name);
}

export function readDaftar(s?: Store): DaftarEntry[] {
  try {
    const raw = store(s).getItem(KEY);
    const p = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(p) ? p.filter(valid) : [];
  } catch { return []; }
}
const write = (list: DaftarEntry[], s?: Store) => { try { store(s).setItem(KEY, JSON.stringify(list.slice(0, 200))); } catch { /* full or blocked */ } };

/** Record one finished cook. Newest first. Returns the updated entry (count 1 = first time). */
export function recordCooked(d: { id: string; name: string; img: string }, now = Date.now(), s?: Store): DaftarEntry {
  const list = readDaftar(s);
  const old = list.find((e) => e.id === d.id);
  const log = [...(old?.log ?? []), now].filter((t) => now - t < 30 * DAY).slice(-60);
  const entry: DaftarEntry = { id: d.id, name: d.name, img: d.img, count: (old?.count ?? 0) + 1, firstAt: old?.firstAt ?? now, lastAt: now, log, thumb: old?.thumb ?? 0, ...(old?.photo ? { photo: old.photo } : {}) };
  write([entry, ...list.filter((e) => e.id !== d.id)], s);
  return entry;
}
/** Saves a cooked photo. 'ok' when it landed, 'full' when the device storage has no room (the caller asks before
 *  freeing anything: another dish's photo is never deleted silently), 'missing' when the dish is not in the daftar. */
export type PhotoResult = 'ok' | 'full' | 'missing';
export function setPhoto(id: string, photo: string, s?: Store): PhotoResult {
  const list = readDaftar(s); if (!list.some((e) => e.id === id)) return 'missing';
  const put = (l: DaftarEntry[]) => { try { store(s).setItem(KEY, JSON.stringify(l.slice(0, 200))); return true; } catch { return false; } };
  const next = list.map((e) => (e.id === id ? { ...e, photo } : e));
  return put(next) ? 'ok' : 'full';
}
/** Frees the photos of the oldest dishes (never the entries). Only called after the cook agrees, from the «فضّي مساحة» button. */
export function clearOldPhotos(keepId: string, s?: Store): number {
  const list = readDaftar(s);
  let freed = 0;
  const next = list.map((e) => {
    if (e.id !== keepId && e.photo) { freed++; const { photo: _p, ...rest } = e; void _p; return rest as DaftarEntry; }
    return e;
  });
  try { store(s).setItem(KEY, JSON.stringify(next.slice(0, 200))); } catch { return 0; }
  return freed;
}
/** Saves the photo and, when the device is full, frees the OLDEST photos one at a time until it fits - never an entry,
 *  never the dish being saved - and retries the save after each one. Returns how many photos went, so the screen can say
 *  it plainly instead of silently dropping other dishes' memories. */
export function savePhotoFreeingSpace(id: string, photo: string, s?: Store): { result: PhotoResult; removed: number } {
  const first = setPhoto(id, photo, s);
  if (first !== 'full') return { result: first, removed: 0 };
  const oldest = readDaftar(s).filter((e) => e.id !== id && e.photo).sort((a, b) => a.firstAt - b.firstAt);
  let removed = 0;
  for (const victim of oldest) {
    const next = readDaftar(s).map((x) => {
      if (x.id !== victim.id) return x;
      const { photo: _p, ...rest } = x; void _p;
      return rest as DaftarEntry;
    });
    try { store(s).setItem(KEY, JSON.stringify(next.slice(0, 200))); } catch { break; }
    removed++;
    const r = setPhoto(id, photo, s);
    if (r === 'ok' || r === 'missing') return { result: r, removed };
  }
  return { result: 'full', removed };
}
export function setThumb(id: string, thumb: 0 | 1 | -1, s?: Store): DaftarEntry[] {
  const list = readDaftar(s).map((e) => (e.id === id ? { ...e, thumb } : e));
  write(list, s);
  return list;
}
/** (D) «أكلة الأسبوع» = the dish cooked most in the last 7 days, and at least twice (a single cook is not a "most"); ties go to the newest. */
export function weekDishId(list: DaftarEntry[], now = Date.now()): string | null {
  let best: { id: string; n: number; at: number } | null = null;
  for (const e of list) {
    const n = e.log.filter((t) => now - t < 7 * DAY).length;
    if (n < 2) continue;
    if (!best || n > best.n || (n === best.n && e.lastAt > best.at)) best = { id: e.id, n, at: e.lastAt };
  }
  return best?.id ?? null;
}
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
/** «2 ديسمبر» with Latin digits */
export const stampDate = (t: number): string => { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
