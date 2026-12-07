/** The economy test, in one place (main 2026-12-06, tags wiring note §4; re-decided by Ibrahim 2026-12-07).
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

export function economyOk(e: EconomyTag, _have?: ReadonlySet<string>): boolean {
  if (!e.essG && !e.nonEssG) return e.economy === true; // no data: only the generated verdict, never a rescue
  // Ibrahim 2026-12-07 (via main, after testing the live filter): the chip has to be the dish on its own - no expensive
  // non-essential of any weight, and every expensive essential inside its per-person limit. The fridge-aware version that
  // came before (owned grams cancelled the cap) made the filter a no-op on the live screen: with «فراخ» picked, a dish
  // with 225 g of chicken per person still came back under «اقتصادية», and the same 14 dishes returned with and without
  // the chip. His words: «نفس المدخلات لازم ترجع مجموعة أصغر وكلها ≤١٠٠ جرام/فرد». `have` stays in the signature because
  // every caller already passes it, and it is deliberately not read.
  return withinGrades(e.essG, e.nonEssG);
}
