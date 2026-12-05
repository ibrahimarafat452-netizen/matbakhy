/** The fridge-aware economy test, in one place (main 2026-12-06, tags wiring note §4).
 *  The generated tag answers «is this dish cheap on its own». The cook's fridge changes that: a protein he already owns
 *  costs him nothing more to cook, so the grams he has are cancelled; an expensive non-essential (nuts, قشطة, imported
 *  cheese) only counts when he does not have it. A dish with no generated data fails closed, exactly like the generator. */
export const ESS_LIMIT_G = 100;
export type EconomyTag = { economy?: boolean; essG?: Record<string, number>; nonEssG?: Record<string, number> };

export function economyOk(e: EconomyTag, have: ReadonlySet<string>): boolean {
  if (e.economy) return true; // already cheap on its own
  if (!e.essG && !e.nonEssG) return false; // no data: fail closed
  const missing = Object.entries(e.essG ?? {}).reduce((n, [id, g]) => n + (have.has(id) ? 0 : g), 0);
  if (missing > ESS_LIMIT_G) return false;
  return Object.keys(e.nonEssG ?? {}).every((id) => have.has(id));
}
