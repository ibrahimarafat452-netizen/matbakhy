import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { haveSet, multiLibrary, servePage, zoneSort } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim via main 2026-12-14: the requested meal leads the page. A dish outside the meal may still answer - a chicken
 *  fridge has no breakfast - but it belongs after every dish of the meal, never between them. */
const RAW = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const TAGS = JSON.parse(readFileSync('public/library/tags.json', 'utf8')) as { id: string; pg?: number; min?: number; healthy?: boolean }[];
const T0 = new Map(TAGS.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min, healthy: T0.get(e.id)?.healthy }));

const page = (fridge: string[], meal: string, step = 0): LibraryIndexEntry[] => {
  const clean = {
    ingredients: fridge.map((name) => ({ name })), pantryIngredients: [], mealType: meal, servings: 4,
    preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3, rotationStep: step,
  } as never;
  const ctx = buildContext(clean) as never as { selected: { role: string; key: string }[]; mealType?: string };
  const picks = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const m = multiLibrary(ctx as never, INDEX as never, true, 30, 30, (clean as { preferences: never }).preferences);
  const ordered = zoneSort([...m.strong, ...m.near], haveSet(ctx as never), picks, ctx.mealType as never);
  return servePage(ordered, ctx as never).slice(0, 15);
};
const inMeal = (e: LibraryIndexEntry, meal: string): boolean => !(e.mealTypes ?? []).length || (e.mealTypes ?? []).includes(meal as never);

describe('the requested meal leads the page (Ibrahim via main 2026-12-14)', () => {
  const BREAKFAST_FRIDGE = ['بيض', 'فول', 'جبنة بيضاء', 'طماطم', 'بصل'];

  it('a fridge that has breakfast opens on breakfast: the first card and the first five', () => {
    for (const step of [0, 1, 2]) {
      const p = page(BREAKFAST_FRIDGE, 'breakfast', step);
      expect(p.length, `step ${step}`).toBe(15);
      expect(inMeal(p[0]!, 'breakfast'), `first card at step ${step}`).toBe(true);
      expect(p.slice(0, 5).every((e) => inMeal(e, 'breakfast')), `first five at step ${step}`).toBe(true);
    }
  });

  it('a dish outside the meal never sits above a dish of the meal', () => {
    // this fridge holds breakfast food AND chicken, so both answer: the chicken dishes belong at the end
    const mixed = ['بيض', 'فراخ', 'طماطم', 'بصل', 'رز'];
    for (const step of [0, 1, 2]) {
      const p = page(mixed, 'breakfast', step);
      // before the fix this page led with عجة, سلطة طماطم, then «فراخ بالأرز المعمر» third: three of the first five.
      // Only asserted when the page holds five breakfast dishes at all; a page with four cannot fill five slots with them.
      if (p.filter((e) => inMeal(e, 'breakfast')).length >= 5) {
        expect(p.slice(0, 5).every((e) => inMeal(e, 'breakfast')), `first five at step ${step}`).toBe(true);
      }
      const firstOutside = p.findIndex((e) => !inMeal(e, 'breakfast'));
      if (firstOutside < 0) continue;
      expect(p.slice(firstOutside).some((e) => inMeal(e, 'breakfast')), `step ${step}`).toBe(false);
    }
  });

  it('a chicken-only fridge answers with chicken and does not break', () => {
    const p = page(['فراخ'], 'breakfast');
    expect(p.length).toBe(15);
    expect(p.some((e) => inMeal(e, 'breakfast'))).toBe(false);
  });

  it('lunch keeps breakfast out of the lead', () => {
    const p = page(BREAKFAST_FRIDGE, 'lunch');
    expect(p.length).toBe(15);
    const firstOutside = p.findIndex((e) => !inMeal(e, 'lunch'));
    if (firstOutside >= 0) expect(p.slice(firstOutside).some((e) => inMeal(e, 'lunch'))).toBe(false);
  });
});
