/** Bought sauces are ADVISORY (Ibrahim 2026-12-11, via main): a dish is never hidden because of a bottle most cooks will
 *  never type. The dish is served normally, the card names what is missing («ناقصك كيمتشي»), and the product is not a
 *  blocking essential - it does not stop the dish and it does not mark the dish blocked in the score.
 *  The made-at-home sauces are the opposite case: src/contract/derivations.ts, they block while their bases are absent. */
export const ADVISORY_PRODUCTS: ReadonlySet<string> = new Set([
  'custom:kimchi',
  'custom:gochujang',
  'custom:kecap_manis',
  'custom:coconut_milk',
  'custom:sun_dried_tomato',
]);
