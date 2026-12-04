/** The servings the visitor chose on the recipe page, kept for the cooking page so quantities in steps match. */
const key = (id: string) => `matbakhy:srv:${id}`;
export function saveServings(id: string, n: number): void { try { sessionStorage.setItem(key(id), String(n)); } catch { /* private mode */ } }
export function loadServings(id: string): number | null {
  try { const v = Number(sessionStorage.getItem(key(id))); return v >= 1 && v <= 12 ? v : null; } catch { return null; }
}
