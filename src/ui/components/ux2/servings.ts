/** The ceiling for the servings/portions control on the recipe page (main 2026-12-08, owner decision: 20, and the limit
 *  is written under the control - no silent stop). One constant, so the number changes in one place. */
export const SERVINGS_MAX = 20;
/** A pieces dish counts pieces, not people, and keeps its old ceiling of 500 (owner 2026-12-08: two numbers, not one). */
export const PIECES_MAX = 500;

/** The servings the visitor chose on the recipe page, kept for the cooking page so quantities in steps match. */
const key = (id: string) => `matbakhy:srv:${id}`;
export function saveServings(id: string, n: number): void { try { sessionStorage.setItem(key(id), String(n)); } catch { /* private mode */ } }
export function loadServings(id: string): number | null {
  try { const v = Number(sessionStorage.getItem(key(id))); return v >= 1 && v <= 500 ? v : null; } catch { return null; }
}
