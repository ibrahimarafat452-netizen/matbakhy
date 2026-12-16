// The library the phone keeps: every dish record, stored once in IndexedDB (main 2026-12-16, Ibrahim via main).
// Before this, an offline answer needed one request per dish file, so a cook only got the dishes they had already opened.
// One bundle (dist/library/dishes.bundle.json, built from public/library/dish/*.json) is fetched once and kept; every
// later match reads it from the device. The index itself is small and is fetched once by loadLocalIndex().
const DB_NAME = 'matbakhy-library';
const DB_VERSION = 1;
const STORE = 'dishes';
const META = 'meta';
const META_KEY = 'bundle-version';

type DishFile = { id?: string; recipe?: unknown; dishType?: string; mealTypes?: string[] };

let dbp: Promise<IDBDatabase | null> | null = null;
const openDb = (): Promise<IDBDatabase | null> => {
  if (dbp) return dbp;
  dbp = new Promise<IDBDatabase | null>((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
};

const tx = <T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> =>
  openDb().then((db) => new Promise<T | null>((resolve) => {
    if (!db) return resolve(null);
    try {
      const t = db.transaction(store, mode);
      const r = fn(t.objectStore(store));
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch { resolve(null); }
  }));

export const storedBundleVersion = (): Promise<string | null> => tx<string>(META, 'readonly', (s) => s.get(META_KEY) as IDBRequest<string>);

/** One dish record as the library files carry it, or null when the device does not have it. */
export const getStoredDish = (id: string): Promise<DishFile | null> => tx<DishFile>(STORE, 'readonly', (s) => s.get(id) as IDBRequest<DishFile>);

/** Fetch the bundle once and keep every dish on the device. Safe to call on every start: it does nothing when the stored
 *  version already matches. Never throws - a phone without IndexedDB keeps working through the network path. */
export async function hydrateLibrary(): Promise<{ stored: number; skipped: boolean }> {
  try {
    // The bundle's own ETag is the version: unchanged bundle, nothing re-parsed or re-stored.
    const head = await fetch('/library/dishes.bundle.json', { method: 'HEAD' }).catch(() => null);
    const stamp = head?.headers.get('etag') ?? head?.headers.get('last-modified') ?? '';
    const have = await storedBundleVersion();
    if (stamp && have === stamp) return { stored: 0, skipped: true };
    const res = await fetch('/library/dishes.bundle.json');
    if (!res.ok) return { stored: 0, skipped: true };
    const all = (await res.json()) as Record<string, DishFile>;
    const db = await openDb();
    if (!db) return { stored: 0, skipped: true };
    const count = await new Promise<number>((resolve) => {
      try {
        const t = db.transaction([STORE, META], 'readwrite');
        const s = t.objectStore(STORE);
        let n = 0;
        for (const [id, v] of Object.entries(all)) { s.put(v, id); n += 1; }
        t.objectStore(META).put(stamp || String(Date.now()), META_KEY);
        t.oncomplete = () => resolve(n);
        t.onerror = () => resolve(0);
      } catch { resolve(0); }
    });
    return { stored: count, skipped: false };
  } catch { return { stored: 0, skipped: true }; }
}

/** True when the device holds the library, so matching can run without a request. */
export const libraryStored = (): Promise<boolean> => storedBundleVersion().then((v) => v !== null);
