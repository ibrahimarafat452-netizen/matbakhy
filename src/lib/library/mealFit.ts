/** One meal-fit order for every screen that lists dishes (owner 2026-12-05, via main).
 *
 *  Two facts about the dish itself, never about the cook's fridge:
 *  - icon: how famous the dish is inside its meal. 3 = the dish that defines the meal, 2 = a famous regular,
 *    1 = ordinary, 0 = filler. Seeded from the dishes Ibrahim named; promoting a dish is adding its id here.
 *    This is the only quality signal in the order. `reviewed` means "a source URL is on file" and is never read
 *    as quality.
 *  - course: where the dish sits in the meal, so عشاء leads with something light and غدا leads with a main.
 *
 *  Both screens read the same table: the search box sorts by name match, then meal fit; the suggestions screen keeps
 *  its ready / one-missing / two-missing ladder and uses meal fit as the tiebreaker inside each step.
 */

/** Fame tier 3: the dishes that define the meal. فطار: فول، طعمية، فطير، بيض، جبنة. غدا: his ten (كشري، ملوخية، محشي،
 *  بامية، مسقعة، فتة، كفتة، رز معمر، سمك، مشويات). عشاء: soups and sandwiches, because dinner is the light meal. */
const TIER_3 = [
  'eg-003', 'eg-002', 'eg-091', 'eg-058', 'eg-004', 'eg-099',
  'eg-001', 'eg-011', 'eg-015', 'eg-019', 'eg-018', 'eg-021', 'eg-031', 'eg-048', 'eg-051', 'eg-538',
  'eg-067', 'eg-069', 'gl-026', 'gl-027',
];

/** Fame tier 2: famous regulars - the second row of each family, never the dish that defines the meal. */
const TIER_2 = [
  'eg-005', 'eg-006', 'eg-059', 'eg-593', 'hm-048', 'eg-118', 'eg-577', 'ar-015', 'gl-028', 'eg-061',
  'eg-013', 'eg-014', 'eg-016', 'eg-017', 'mt-030', 'mt-031', 'mt-001', 'hm-024', 'mt-036', 'eg-032',
  'mt-014', 'eg-100', 'eg-102', 'eg-116', 'gl-006', 'eg-037', 'eg-126', 'eg-052', 'eg-054', 'eg-041',
  'eg-022', 'eg-024', 'eg-553', 'eg-555', 'eg-540', 'eg-546', 'eg-547', 'mt-003', 'eg-125',
  'eg-070', 'eg-071', 'eg-068', 'eg-023', 'gl-029', 'eg-130', 'hm-010',
];

const TIER: Record<string, number> = Object.fromEntries([
  ...TIER_3.map((id) => [id, 3] as const),
  ...TIER_2.map((id) => [id, 2] as const),
]);

/** Fame tier of a dish by id: 3 signature, 2 famous, 1 ordinary, 0 filler (not in either list). */
export const iconRank = (id: string): number => TIER[id] ?? 0;

/** Course order per meal. A meal word never shows a drink or a dessert, and each meal has its own order:
 *  فطار leads with what fills you, then the bakery; غدا leads with the main dish, then rice/pasta, then soup, then
 *  salad and mezze; عشاء leads with sandwiches and soups, then egg and dairy, and a heavy stew/grill/rice last. */
export const MEAL_COURSE: Record<string, Record<string, number>> = {
  breakfast: { legumes: 0, eggs: 0, fried: 0, pastry: 0, generic: 0, dip: 1, sandwich: 1, salad: 2, side: 3 },
  lunch: { stew: 0, grill: 0, fish: 0, stuffed: 0, fried: 0, generic: 0, rice: 1, pasta: 1, soup: 2, salad: 3, dip: 3, legumes: 3, sandwich: 3, pastry: 3, side: 4 },
  dinner: { sandwich: 0, soup: 0, eggs: 1, dip: 1, legumes: 1, salad: 1, generic: 1, fish: 2, fried: 2, pasta: 2, rice: 2, stew: 2, grill: 3, stuffed: 3, side: 3, pastry: 3 },
  dessert: {},
  snack: {},
  pickles: {},
};

/** Where the dish sits in this meal. Unknown meal or type sits in the middle, never first and never last. */
export const courseRank = (meal: string, dishType?: string): number => MEAL_COURSE[meal]?.[dishType ?? ''] ?? 1;

/** The served order keeps two blocks in every meal (main 2026-12-08, QA): the main dishes read first, and a soup, a salad,
 *  a dip or a side reads below them - at dinner too, where soups used to lead by design. Inside each block nothing changes:
 *  fame, then course, then readiness. */
const STARTER_TYPES = new Set(['soup', 'salad', 'dip', 'side']);
export const starterClass = (dishType?: string): number => (STARTER_TYPES.has(dishType ?? '') ? 1 : 0);
