/** What the kitchen can make from what it has (Ibrahim 2026-12-11, via main). Two separate ideas, kept apart on purpose:
 *
 *  SAUCE_BASES - a home-made SAUCE the dish carries is here when its bases are: the cook with milk and flour has the بشاميل,
 *  so the dish is not blocked on a carton. These sauces BLOCK while their bases are absent (the dish cannot be made without
 *  them) and are derived the moment the bases are in the fridge.
 *
 *  PICKLE_BASES - جزر مخلل is a PICKLE, not a sauce (Ibrahim, same day): carrots and vinegar make it, so it is derived the
 *  same way, but nothing here presents it as a sauce. It lives in its own map so no sauce list or sauce reasoning picks it up.
 *
 *  Bought sauces (kimchi, gochujang, kecap manis, coconut milk, sun-dried tomato) are NOT here: nobody makes them at home,
 *  and they are advisory rather than blocking - see src/contract/advisoryProducts.ts.
 *  Data only: a new sauce or pickle is a line in this file, never a code change. */
export const SAUCE_BASES: Readonly<Record<string, readonly string[]>> = {
  'custom:bechamel': ['milk', 'flour'],
  'custom:pesto': ['basil', 'walnuts', 'garlic'],
  'custom:teriyaki_sauce': ['soy_sauce', 'sugar'],
  'custom:peanut_butter': ['peanuts', 'oil'],
};

export const PICKLE_BASES: Readonly<Record<string, readonly string[]>> = {
  'custom:pickled_carrot': ['carrot', 'vinegar'],
};

/** everything the kitchen derives from its own ingredients */
export const DERIVED_BASES: Readonly<Record<string, readonly string[]>> = { ...SAUCE_BASES, ...PICKLE_BASES };
