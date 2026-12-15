/** The results cache (Ibrahim via main 2026-12-15, 7:54 PM): opening the results page with the same fridge again and again
 *  sent the same request every time - measured 10 openings, 10 POSTs to /api/recipes/generate, the same three dishes back.
 *  The fix is one cache in front of that call, on the device only:
 *
 *  - the key is the request itself: the picked ingredients, the pantry, the meal, the servings, the preferences, the
 *    rotation step, the Cairo day, and a fingerprint of the running build (so a deploy that changes the library or the
 *    matcher starts a fresh key);
 *  - the day is in the key, so the cache dies with the Cairo day - nothing has to be swept at midnight;
 *  - «غيّرها» / «اقترح غيرها» always go to the server: they carry an exclusion list, and `cacheableFresh` refuses anything
 *    that does;
 *  - it lives in sessionStorage (this tab, this device) and in memory: a response that came from the AI is never shared
 *    between devices, and a reload in the same tab still hits.
 *
 *  A hit never skips the work the screen does around the response (chip fit, dish cache, rotation record): the caller feeds
 *  the cached body through exactly the same path as a fresh one.
 */
import type { GenerateResponse } from '../../contract/schema';

/** Only a fresh page (nothing excluded) is cacheable. Every «more»/«swap»/«another» press carries names already shown and
 *  must reach the server, or the button stops doing anything - worse than the wait it saves. */
export const cacheableFresh = (excluded: readonly string[]): boolean => excluded.length === 0;

/** The Cairo calendar day, the same clock the rotation counter and the server quota use. */
export const cairoDayOf = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** A fingerprint of the running build: the hashed asset URLs in the document. A deploy changes them, so a cached page can
 *  never outlive the data it was computed from. Empty where there is no document (tests, SSR) - the day still bounds it. */
let fingerprint: string | null = null;
/** Computed ONCE per page load. Measured 2026-12-15: computing it per request let a stylesheet the app adds after boot
 *  change the number between two openings, which turned the same fridge into a different key and cost a second request -
 *  the first version of this cache missed exactly once for that reason. */
export const buildFingerprint = (): string => {
  if (fingerprint !== null) return fingerprint;
  if (typeof document === 'undefined') return (fingerprint = '');
  const urls = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src],link[rel="stylesheet"][href]')]
    .map((e) => (e as HTMLScriptElement).src || (e as HTMLLinkElement).href)
    .join('|');
  // a small, stable number is enough: this is a change detector, not a checksum anyone verifies
  let h = 0;
  for (let i = 0; i < urls.length; i++) h = (h * 31 + urls.charCodeAt(i)) >>> 0;
  return (fingerprint = h.toString(36));
};

/** Test helper: forget the memoised fingerprint so a test can stub a different document. */
export const resetBuildFingerprint = (): void => { fingerprint = null; };

/** The part of the request that decides the answer, in one stable string. Two calls with the same key must get the same
 *  three dishes, so everything that changes the server's choice is in here - and nothing that does not (recent names, the
 *  freshness map) is, because the rotation contract says the same fridge on the same day shows the same page. */
export type CacheKeyInput = {
  ingredients: readonly { name: string; id?: string }[];
  pantry: readonly string[];
  mealType: string;
  servings: number;
  prefs: { healthy?: boolean; quick?: boolean; economy?: boolean; hearty?: boolean };
  step: number;
  now: Date;
  build?: string;
};

export const resultsCacheKey = (i: CacheKeyInput): string => {
  const ings = [...i.ingredients].map((x) => `${x.id ?? ''}:${x.name}`).sort().join(',');
  const pantry = [...i.pantry].sort().join(',');
  const prefs = ['healthy', 'quick', 'economy', 'hearty'].map((k) => ((i.prefs as Record<string, unknown>)[k] ? k : '')).join('');
  return [cairoDayOf(i.now), i.build ?? '', i.mealType, String(i.servings), prefs, String(i.step), ings, pantry].join('§');
};

const PREFIX = 'matbakhy:results:v1:';
const memory = new Map<string, string>();

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const store = (): Store | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null; // private mode: memory only, which still covers one visit
  }
};

/** The cached body for this key, or null. Never throws: a corrupt entry is dropped and treated as a miss. */
export function readCachedResults(key: string): GenerateResponse | null {
  const k = PREFIX + key;
  let raw = memory.get(k) ?? null;
  if (!raw) {
    try { raw = store()?.getItem(k) ?? null; } catch { raw = null; }
  }
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as GenerateResponse;
    if (!v || !Array.isArray(v.recipes) || !v.metadata) throw new Error('shape');
    return v;
  } catch {
    memory.delete(k);
    try { store()?.removeItem(k); } catch { /* nothing to clean */ }
    return null;
  }
}

/** Keep one answer for this key. Only a successful body is stored; nothing here decides whether it was library or AI -
 *  sessionStorage is this device's own storage, and that is the only place an AI answer is allowed to sit. */
export function writeCachedResults(key: string, res: GenerateResponse): void {
  let raw: string;
  try { raw = JSON.stringify(res); } catch { return; }
  memory.set(PREFIX + key, raw);
  try { store()?.setItem(PREFIX + key, raw); } catch { /* quota/private mode: memory still holds it */ }
}

/** Test/debug helper: forget every cached answer (both layers). */
export function clearResultsCache(): void {
  memory.clear();
  try {
    const s = store();
    if (!s) return;
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIX)) s.removeItem(k);
  } catch { /* nothing to clear */ }
}
