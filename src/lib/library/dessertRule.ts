/**
 * Desserts are a name-search dish family only (owner, via main 2026-12-05).
 *
 * His rule: a dessert can be found by typing its name, and it appears nowhere else - not in فطار, غدا or عشا, not in the
 * «لقمة خفيفة» route, not in «فاجئني», not in any suggestion a meal produces. بان كيك and وافل stay dessert-typed on
 * purpose: the breakfast flow loses them and that is his call, not a bug to fix by reclassifying them.
 *
 * ONE SWITCH. Flip DESSERTS_IN_MEALS to true and desserts come back to every meal route exactly as they were before
 * this rule (they used to be allowed for فطار, «لقمة خفيفة» and «أي وقت»). No other edit is needed, and the name
 * search never reads this switch, so it keeps finding desserts either way.
 */
export const DESSERTS_IN_MEALS = false;

/** The type the library tags a dessert with. */
export const isDessertType = (dishType?: string | null): boolean => dishType === 'dessert';

/** Names that are a dessert whatever their tag says. The same list the library matcher already used, so the surprise
 *  and the fridge results cannot disagree about what counts as one. */
export const DESSERT_WORDS = ['كحك', 'بسبوسة', 'بقلاوة', 'أم علي', 'ام علي', 'غريبة', 'كنافة', 'مهلبية', 'بسبوسه', 'حلوى', 'كيك', 'بسكويت', 'مربى', 'كريم كراميل', 'رز بلبن',
  // main 2026-12-05 (Ibrahim): the sweet crepe family is a dessert too - its tag says pastry, its name says otherwise
  'كريب حلو', 'كريب باللبن والعسل'];

/** A dessert: its type says so, or its name does. */
export const isDessertDish = (d: { dishType?: string | null; name?: string }): boolean =>
  isDessertType(d.dishType) || DESSERT_WORDS.some((w) => (d.name ?? '').includes(w));

/** Whether a meal or suggestion route may offer this dish. The name search never calls this. */
export const allowedOnMealRoute = (d: { dishType?: string | null; name?: string }): boolean =>
  DESSERTS_IN_MEALS || !isDessertDish(d);
