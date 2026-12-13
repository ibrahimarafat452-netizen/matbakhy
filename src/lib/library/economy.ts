/** The economy test, in one place (main 2026-12-06, tags wiring note §4; re-decided by Ibrahim 2026-12-07).
 *  Ibrahim's rule (via main 2026-12-06, re-decided 2026-12-07): ingredient grades, no money anywhere, and the chip is
 *  «بالنسبة لك» - judged against what he actually picked:
 *   - an expensive essential he did NOT pick is out: he would have to buy it, so the dish is not economical for him;
 *   - an expensive essential he DID pick must stay small: at most its per-person limit (100 g, fish 120 g, shrimp 100 g);
 *   - an expensive non-essential of any weight is out (nuts, cream, romi, mozzarella) - zero tolerance, as he set it.
 *  The cuts of one bird or animal count as the same expensive thing: picking «فراخ» covers صدر/ورك/قطع فراخ (FAMILY below).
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

/** A picked ingredient covers its own cuts and species of the same animal: a cook who picked «فراخ» owns the breast and
 *  the thigh, and a dish that uses them uses what he has. Without this, «فراخ» picked still left every صدر فراخ dish out,
 *  which is not what «بالنسبة لك» means. Keys are the ones the tag generator writes (scripts/library-tags.py). */
const FAMILY: Record<string, string> = {
  chicken_breast: 'chicken', chicken_thigh: 'chicken', chicken_cut: 'chicken', turkey: 'chicken', duck: 'chicken', pigeon: 'chicken',
  minced_beef: 'beef', lamb: 'beef', lamb_ribs: 'beef', lamb_leg: 'beef', oxtail: 'beef', trotters: 'beef', liver: 'beef', sausage: 'beef',
  liver_beef: 'liver', liver_chicken: 'liver',
  tuna_can: 'fish', renga: 'fish', sardines: 'fish', tilapia: 'fish', mullet: 'fish', seabass: 'fish', mackerel: 'fish', salmon: 'fish', fesikh: 'fish',
};
const covered = (id: string, have: ReadonlySet<string>): boolean => have.has(id) || (FAMILY[id] !== undefined && have.has(FAMILY[id]!));

export function economyOk(e: EconomyTag, have: ReadonlySet<string> = new Set()): boolean {
  if (!e.essG && !e.nonEssG) return e.economy === true; // no data: only the generated verdict, never a rescue
  if (Object.keys(e.nonEssG ?? {}).length) return false; // an expensive non-essential of any weight is out, always
  return Object.entries(e.essG ?? {}).every(([id, g]) => covered(id, have) && g <= essLimit(id));
}
