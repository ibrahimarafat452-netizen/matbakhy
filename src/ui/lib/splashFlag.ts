/** QA 2026-12-05: the opening splash must be once per stored session, not once per page load. The store kept the flag in
 *  memory only, so every reload showed the full ~2.9 s splash again for a cook who had already seen it. */
export const SPLASH_KEY = 'matbakhy:splash:v1';

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

const safe = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function splashSeen(storage: Store | null = safe()): boolean {
  try { return storage?.getItem(SPLASH_KEY) === '1'; } catch { return false; }
}

export function markSplashSeen(storage: Store | null = safe()): void {
  try { storage?.setItem(SPLASH_KEY, '1'); } catch { /* private mode: the splash simply shows again next load */ }
}
