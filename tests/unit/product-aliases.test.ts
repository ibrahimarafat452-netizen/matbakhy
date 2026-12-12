/* Typed products (Ibrahim via main, 2026-12-11): ten dishes wait on a product the fridge cannot list - تيرياكي، كيمتشي،
 * جوجوتشانج، كيتشاب مانيس، زبدة فول سوداني، حليب جوز هند، طماطم مجففة، دبس ليمون، عجينة بيتزا، بستو. Typing the product name
 * is the only way in, so the text must resolve to the id the dish carries (src/contract/productAliases.ts). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { multiLibrary } from '../../functions/_lib/library';
import { getById, matchCatalog } from '../../src/lib/ingredients/taxonomy';
import { PRODUCT_ALIASES, PRODUCT_NAMES, productFor } from '../../src/contract/productAliases';
import type { LibraryIndexEntry } from '../../src/contract/library';
import { addCustom, getCustom, removeCustom } from '../../src/ui/components/ux2/customStore';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const req = (names: string[]): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: 'dinner', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3,
} as GenerateRequest);

describe('typed products: the alias map', () => {
  it('resolves every product the parent listed, in the wording a cook uses', () => {
    for (const [typed, id] of [['تيرياكي', 'custom:teriyaki_sauce'], ['كيمتشي', 'custom:kimchi'],
      ['جوجوتشانج', 'custom:gochujang'], ['كيتشاب مانيس', 'custom:kecap_manis'],
      ['زبدة فول سوداني', 'custom:peanut_butter'], ['حليب جوز هند', 'custom:coconut_milk'],
      ['طماطم مجففة', 'custom:sun_dried_tomato'], ['دبس ليمون', 'custom:dried_lime'],
      ['عجينة بيتزا', 'custom:pizza_dough'], ['بستو', 'custom:pesto']] as const) {
      expect(productFor(typed), typed).toBe(id);
    }
    // the catalog's own items keep going through the catalog (فطر/مشروم، برغل are not products)
    expect(matchCatalog('فطر')?.id).toBe('mushroom');
    expect(matchCatalog('مشروم')?.id).toBe('mushroom');
    expect(matchCatalog('برغل')?.id).toBe('bulgur');
    expect(productFor('فطر')).toBeUndefined();
  });
  it('covers every product id the library actually carries', () => {
    const used = new Set<string>();
    for (const e of INDEX) for (const id of [...e.coreIds, ...(e.defIds ?? [])]) if (id.startsWith('custom:')) used.add(id);
    const missing = [...used].filter((id) => !PRODUCT_NAMES[id]);
    expect(missing, 'custom ids with no typed name').toEqual([]);
    for (const id of Object.keys(PRODUCT_NAMES)) expect(PRODUCT_ALIASES[id]?.length, id).toBeGreaterThan(0);
  });
  it('buildContext selects the product, not a dead custom: text', () => {
    const c = buildContext(req(['تيرياكي']));
    expect(c.selected.map((s) => s.key)).toEqual(['custom:teriyaki_sauce']);
    expect(c.selected[0]!.role).toBe('main');
    expect(buildContext(req(['حاجة غريبة'])).selected[0]!.key).toContain('custom:');
  });
});

describe('typed products: the fridge entry accepts them', () => {
  it('the free-text box adds «تيرياكي» as the product the dishes carry, not as an unknown word', () => {
    const r = addCustom('تيرياكي');
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.ing.id).toBe('custom:teriyaki_sauce'); expect(r.known).toBe(true); removeCustom(r.ing.id); }
    expect(getCustom().some((c) => c.id === 'custom:teriyaki_sauce')).toBe(false);
    expect(addCustom('ززززززززز')).toMatchObject({ ok: false });
  });
});

describe('typed products: the ten dishes open when the product is typed', () => {
  // 2026-12-12: wd-042, wd-043 and wd-047 were removed from the library, and wd-041 (صوص تيرياكي) and wd-046 (كيكاب مانيس)
  // no longer carry a typed product at all - their sauces are made at home now - so the typed-product cases are the six that
  // still carry one.
  const CASES = ['ar-021', 'ar-023', 'lt-009', 'wd-054', 'wd-061', 'wd-062'];
  it('every one of them is served from its own ingredients, product included', () => {
    const missed: string[] = [];
    for (const did of CASES) {
      const e = INDEX.find((x) => x.id === did)!;
      const ids = [...e.coreIds, ...(e.defIds ?? []), ...((e.anyOf ?? []).slice(0, 1) as string[])];
      const names = ids.map((id) => getById(id)?.nameAr ?? PRODUCT_NAMES[id]).filter((n): n is string => !!n);
      const m = multiLibrary(buildContext(req(names)), INDEX, false, 50, 50);
      if (![...m.strong, ...m.near].some((x) => x.id === did)) missed.push(`${did} ${e.name} from [${names.join('، ')}]`);
    }
    expect(missed).toEqual([]);
  });
});
