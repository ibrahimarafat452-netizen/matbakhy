/* The tie between two dishes of the same score (Ibrahim 2026-12-13, via main, approved after the 100-fridge measurement).
 * Every ready dish of the meal scores exactly 100 (fitScore = meal fit - missing discount), so the old id tiebreak made the
 * visible order alphabetical: 59 of 100 real fridges led with an African dish while an Egyptian one was ready, a dish using
 * one pick led over a dish using two, and the picked protein was missing from the first card in 19 of 81 cases.
 * The tie now reads: picked protein -> nearer cuisine -> a dinner soup never leads -> a complete plate -> id.
 * The score itself is untouched, and there is no "usage share" and no pick count in it. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { fitScore, haveSet, missingIds, multiLibrary, servePage, zoneSort } from '../../functions/_lib/library';
import { FIT_WEIGHTS, tasteRank } from '../../functions/_lib/scoring';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const by = new Map(INDEX.map((e) => [e.id, e]));
const req = (names: string[], meal = 'dinner'): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: meal, servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3,
} as GenerateRequest);
const served = (names: string[], meal = 'dinner') => {
  const ctx = buildContext(req(names, meal));
  const have = haveSet(ctx);
  const sel = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const m = multiLibrary(ctx, INDEX, false, 30, 30);
  const ordered = servePage(zoneSort([...m.strong, ...m.near], have, sel, ctx.mealType), ctx);
  const strong = new Set(m.strong.map((e) => e.id));
  return { ctx, have, sel, ordered, strong };
};
const EGYPTIAN = new Set(['مصري', 'عربي', 'شرقي']);

describe('the tie between equal scores', () => {
  it('the score is untouched: ready dishes of the meal still score exactly 100, and no usage share is in it', () => {
    const { have, ordered } = served(['فراخ', 'رز', 'بصل']);
    const ready = ordered.filter((e) => missingIds(e, have).length === 0);
    expect(ready.length).toBeGreaterThan(5);
    for (const e of ready.slice(0, 5)) expect([e.id, fitScore(e, 'dinner', have)]).toEqual([e.id, 100]);
    expect(FIT_WEIGHTS.usage).toBe(0); // Ibrahim 2026-12-12: the usage share is out of the score, and stays out
  });
  it('the picked protein is in the first card (it used to be missing there in 19 of 81 fridges)', () => {
    const { ordered } = served(['فراخ', 'رز', 'بصل']);
    expect(ordered[0]!.id).toBeTruthy();
    expect(ordered[0]!.coreIds.concat(ordered[0]!.allIds ?? [])).toContain('chicken');
  });
  it('بوري alone opens the fish dishes and leads with one that uses it', () => {
    const { ordered, have } = served(['بوري', 'رز'], 'lunch');
    const fish = ordered.filter((e) => (e.allIds ?? e.coreIds).some((id) => ['mullet', 'fish'].includes(id)));
    expect(fish.length).toBeGreaterThan(0);
    expect(ordered[0]!.id).toBeTruthy();
    // the first card is a fish dish, not a rice dish that only matched the carb
    expect(missingIds(ordered[0]!, have).length).toBe(0);
    expect((ordered[0]!.allIds ?? ordered[0]!.coreIds).some((id) => ['mullet', 'fish', 'tilapia'].includes(id))).toBe(true);
  });
  it('an African dish does not lead while an Egyptian one is ready (صعيدي fridge)', () => {
    const { ordered } = served(['بامية', 'فول', 'عدس', 'لحمة'], 'lunch');
    expect(EGYPTIAN.has(String((ordered[0] as { cuisine?: string }).cuisine))).toBe(true);
    expect(ordered[0]!.name).not.toContain('إثيوبي');
    // and the nearer cuisine sorts above the international one at equal score
    expect(tasteRank('مصري')).toBeGreaterThan(tasteRank('إثيوبي'));
  });
  it('a dinner soup does not lead while an Egyptian non-soup dish is ready', () => {
    const { ordered } = served(['عدس', 'بصل', 'جزر']);
    const first = by.get(ordered[0]!.id)!;
    expect(first.dishType).not.toBe('soup');
  });
});
