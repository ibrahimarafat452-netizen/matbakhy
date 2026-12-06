/** The fridge-aware economy test, in one place (main 2026-12-06, tags wiring note §4).
 *  Ibrahim's rule (via main 2026-12-06): ingredient grades, no money anywhere. The generated tag answers «is this dish
 *  cheap on its own»: no expensive non-essential ingredient of any weight, and no expensive essential one over its
 *  per-person limit. The cook's fridge changes that, exactly as the owner described it:
 *   - a dish that needs an expensive non-essential he does not have is out (nuts, cream, romi, mozzarella, parmesan);
 *   - the expensive essential grams he already owns are what count against the limit; the grams he does not own do not.
 *  Butter and ghee are in neither list, so they never count either way. A dish with no generated data fails closed. */
export const ESS_LIMIT_DEFAULT = 100; // grams per person
export const ESS_LIMIT_G: Record<string, number> = {
  fish: 120, // a whole fish is not all meat
  tuna_can: 120, // canned tuna, drained
  shrimp: 100, // peeled
  squid: 100, // كاليماري
};
export const essLimit = (id: string): number => ESS_LIMIT_G[id] ?? ESS_LIMIT_DEFAULT;
/** The dish on its own, no fridge: no expensive non-essential at all, and every expensive essential inside its limit.
 *  This is the same rule scripts/library-tags.py applies when it writes the tag; the two read the same limits. */
export const withinGrades = (essG: Record<string, number> = {}, nonEssG: Record<string, number> = {}): boolean =>
  Object.keys(nonEssG).length === 0 && Object.entries(essG).every(([id, g]) => g <= essLimit(id));
export type EconomyTag = { economy?: boolean; essG?: Record<string, number>; nonEssG?: Record<string, number> };

export function economyOk(e: EconomyTag, have: ReadonlySet<string>): boolean {
  if (!e.essG && !e.nonEssG) return e.economy === true; // no data: only the generated verdict, never a rescue
  // an expensive non-essential of any weight is out when it is not in his kitchen
  if (Object.keys(e.nonEssG ?? {}).some((id) => !have.has(id))) return false;
  // what he owns of an expensive essential is what the limit applies to
  return Object.entries(e.essG ?? {}).every(([id, g]) => (have.has(id) ? g <= essLimit(id) : true));
}
