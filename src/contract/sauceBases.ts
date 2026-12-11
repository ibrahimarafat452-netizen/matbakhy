/** Ibrahim 2026-12-11 (via main): a home-made sauce is available when its bases are. A dish that carries «بشاميل» is not
 *  blocked because the cook has no carton of bechamel - they have milk and flour, which is the same thing. Bought sauces
 *  (gochujang, kimchi, kecap manis, coconut milk, sun-dried tomato) are not here: the cook reaches those by typing them.
 *  One map, data only: adding a sauce is a line in this file, not a code change. */
export const SAUCE_BASES: Readonly<Record<string, readonly string[]>> = {
  'custom:bechamel': ['milk', 'flour'],
  'custom:pesto': ['basil', 'walnuts', 'garlic'],
  'custom:pickled_carrot': ['carrot', 'vinegar'],
  'custom:teriyaki_sauce': ['soy_sauce', 'sugar'],
  'custom:peanut_butter': ['peanuts', 'oil'],
};
