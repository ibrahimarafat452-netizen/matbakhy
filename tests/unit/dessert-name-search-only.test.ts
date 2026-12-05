import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { multiLibrary } from '../../functions/_lib/library';
import { searchDishes } from '../../src/lib/library/dishSearch';
import { DESSERTS_IN_MEALS, allowedOnMealRoute, isDessertDish } from '../../src/lib/library/dessertRule';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

/** Owner rule, via main 2026-12-05: a dessert is found by typing its name and appears in no meal route - not فطار,
 *  غدا, عشا, not «لقمة خفيفة», not «أي وقت», not «فاجئني». بان كيك and وافل stay dessert-typed on purpose, so the
 *  breakfast flow loses them. One switch: src/lib/library/dessertRule.ts. */
const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const req = (names: string[], over: Partial<GenerateRequest> = {}): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: 'lunch', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3, ...over,
} as GenerateRequest);

describe('desserts: name search only (owner 2026-12-05)', () => {
  it('the switch is off in this build', () => {
    expect(DESSERTS_IN_MEALS).toBe(false);
  });

  it('reads a dessert by type or by its name, so a re-tagged sweet cannot slip through', () => {
    expect(isDessertDish({ dishType: 'dessert', name: 'أي حاجة' })).toBe(true);
    expect(isDessertDish({ dishType: 'pastry', name: 'بقلاوة بالمكسرات' })).toBe(true);
    expect(isDessertDish({ dishType: 'stew', name: 'ملوخية' })).toBe(false);
    expect(allowedOnMealRoute({ dishType: 'dessert', name: 'بان كيك' })).toBe(false);
  });

  it('no meal route offers a dessert, بان كيك and وافل included', () => {
    for (const mealType of ['breakfast', 'lunch', 'dinner', 'snack', 'any'] as const) {
      const c = buildContext(req(['دقيق', 'لبن', 'بيض'], { mealType }));
      const r = multiLibrary(c, INDEX, false);
      const served = [...r.strong, ...r.near];
      expect(served.length, `${mealType}: the pick got no answer at all`).toBeGreaterThan(0);
      for (const e of served) expect(isDessertDish(e), `${mealType} served ${e.id} ${e.name}`).toBe(false);
    }
  });

  it('«فاجئني» cannot draw a dessert', () => {
    const withContent = INDEX.filter((e) => e.hasContent === true);
    const desserts = withContent.filter((e) => e.dishType === 'dessert');
    expect(desserts.length, 'the index has no dessert with content, so this test proves nothing').toBeGreaterThan(0);
    for (const d of desserts) expect(allowedOnMealRoute(d), `${d.id} ${d.name}`).toBe(false);
  });

  it('the name search still finds them', () => {
    const idx = INDEX.map((e) => ({ id: e.id, name: e.name, hasContent: e.hasContent, reviewed: e.reviewed }));
    expect(searchDishes(idx, 'بان كيك', 6).map((h) => h.id)).toContain('wd-036');
    expect(searchDishes(idx, 'كنافة', 6).length).toBeGreaterThan(0);
    expect(searchDishes(idx, 'أم علي', 6).length).toBeGreaterThan(0);
  });
});
