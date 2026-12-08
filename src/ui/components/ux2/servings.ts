/** The servings the visitor chose on the recipe page, kept for the cooking page so quantities in steps match. */
const key = (id: string) => `matbakhy:srv:${id}`;
export function saveServings(id: string, n: number): void { try { sessionStorage.setItem(key(id), String(n)); } catch { /* private mode */ } }
export function loadServings(id: string): number | null {
  try { const v = Number(sessionStorage.getItem(key(id))); return v >= 1 && v <= 12 ? v : null; } catch { return null; }
}

/** Where the cook stopped in a dish, kept so a refresh (or the phone locking and the page reloading) does not send them
 *  back to step one while the timer keeps running (Ibrahim via main 2026-12-08). */
const stepKey = (id: string) => `matbakhy:step:${id}`;
export interface SavedStep { i: number; started: boolean }
export function saveStep(id: string, v: SavedStep): void {
  try { sessionStorage.setItem(stepKey(id), JSON.stringify(v)); } catch { /* private mode */ }
}
export function loadStep(id: string | undefined): SavedStep | null {
  if (!id) return null;
  try {
    const raw = sessionStorage.getItem(stepKey(id));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<SavedStep>;
    const i = Number(v.i);
    return { i: Number.isFinite(i) && i >= 0 ? Math.floor(i) : 0, started: v.started === true };
  } catch { return null; }
}
