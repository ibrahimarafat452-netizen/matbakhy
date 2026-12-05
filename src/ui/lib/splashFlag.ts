/** QA 2026-12-05: the opening splash must be once per stored session, not once per page load. The store kept the flag in
 *  memory only, so every reload showed the full ~2.9 s splash again for a cook who had already seen it. */
/** Owner 2026-12-05: the 3 s splash shows on EVERY open of the app (page load), not once per browser. Nothing is stored when it ends.
 *  The only way past it is this key, which no screen ever writes: test harnesses set it so they do not wait three seconds. */
export const SPLASH_KEY = 'matbakhy:splash:skip:v1';

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

const safe = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function splashSeen(storage: Store | null = safe()): boolean {
  try { return storage?.getItem(SPLASH_KEY) === '1'; } catch { return false; }
}

/** Ends the splash for this page load only (the store flag); nothing is written to storage. */
export function markSplashSeen(_storage: Store | null = safe()): void { /* intentionally stores nothing */ }
