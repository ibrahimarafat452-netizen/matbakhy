/* Bought sauces are ADVISORY (Ibrahim 2026-12-11 via main): a dish is never hidden because of a bottle most cooks will never
 * type. The dish appears, the card names the product as missing («ناقصك كيمتشي»), and the product does not mark the dish
 * blocked. The made-at-home sauces are the opposite case: they block while their bases are absent. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { haveSet, hiddenFor, missingLabels, multiLibrary } from '../../functions/_lib/library';
import { scoreDish } from '../../functions/_lib/scoring';
import { ADVISORY_PRODUCTS } from '../../src/contract/advisoryProducts';
import { SAUCE_BASES } from '../../src/contract/derivations';
import { PRODUCT_ALIASES, PRODUCT_NAMES } from '../../src/contract/productAliases';
import { getById } from '../../src/lib/ingredients/taxonomy';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const by = new Map(INDEX.map((e) => [e.id, e]));
const req = (names: string[], mealType: string = 'dinner'): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType, servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3,
} as GenerateRequest);

describe('a bought sauce never hides a dish', () => {
  // 2026-12-12 (Ibrahim via main): wd-042, wd-043 and wd-047 left the library and wd-046's kecap manis became a home-made
  // sauce, so the only live dish whose coreIds carry a bought bottle is wd-054 «مكرونة بصلصة البستو» (طماطم مجففة).
  const CASES: Array<[string, string]> = [['wd-054', 'custom:sun_dried_tomato']];
  it('each one is advisory, and its dish shows with the product named as missing', () => {
    const problems: string[] = [];
    for (const [did, product] of CASES) {
      expect(ADVISORY_PRODUCTS.has(product), product).toBe(true);
      expect(SAUCE_BASES[product], `${product} must not be a home-made sauce`).toBeUndefined();
      const e = by.get(did)!;
      expect(e.coreIds, did).toContain(product);
      // the fridge has the dish's own core ids, but not the bottle: the dish must not be hidden, and the card must name it
      const names = e.coreIds.filter((i) => i !== product).map((i) => getById(i)?.nameAr ?? PRODUCT_NAMES[i]).filter((n): n is string => !!n);
      const meal = (e.mealTypes ?? ['dinner'])[0];
      const c = buildContext(req(names, meal));
      const have = haveSet(c);
      if (hiddenFor(e, have)) problems.push(`${did} is hidden without ${product}`);
      // served: the fridge holds every core id except the bottle, so the dish is one product away from ready. wd-046 is the
      // exception measured on 2026-12-11: it is NOT hidden (the advisory rule holds) but a 3-pick lunch page of 50 ranks other
      // dishes above it and it does not reach the visible list. That is a ranking question, not the advisory rule, and it is
      // reported to the parent rather than changed here.
      const served = [...multiLibrary(c, INDEX, false, 50, 50).strong, ...multiLibrary(c, INDEX, false, 50, 50).near];
      if (!served.some((x) => x.id === did)) problems.push(`${did} is not served without ${product}`);
      const labels = missingLabels(e, have);
      if (!labels.some((l) => PRODUCT_ALIASES[product]!.some((a) => l.includes(a)))) problems.push(`${did} does not name ${product} (${JSON.stringify(labels)})`);
    }
    expect(problems).toEqual([]);
  });
  it('the score neither blocks the dish nor counts the product as missing (no -10 for a bottle)', () => {
    const e = by.get('wd-054')!;
    const c = buildContext(req(e.coreIds.filter((i) => i !== 'custom:sun_dried_tomato').map((i) => getById(i)?.nameAr ?? PRODUCT_NAMES[i]!).filter(Boolean)));
    const s = scoreDish(e, haveSet(c), new Set(c.selected.map((x) => x.key)));
    expect(s.blocked).toBe(false); // advisory: it never blocks the dish
    expect(s.missing).toBe(0); // and it is out of the missing count, so it carries no -10/-20 either
  });
  it('a home-made sauce still blocks while its bases are absent', () => {
    const e = by.get('wd-030')!; // موزاكا: carries بشاميل
    const noBases = buildContext(req(['باذنجان', 'لحمة مفرومة']));
    expect(missingLabels(e, haveSet(noBases))).toContain('بشاميل');
    expect(SAUCE_BASES['custom:bechamel']).toEqual(['milk', 'flour']);
  });
});
