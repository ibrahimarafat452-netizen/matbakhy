import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import { servePage } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

/** Ibrahim via main 2026-12-14 (point 7): the best five dishes sit across pages 1-4 with the best one fixed on page 1, and
 *  the five that enter with a step are spread across the pages, not piled up at the end. */
const RAW = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const TAGS = JSON.parse(readFileSync('public/library/tags.json', 'utf8')) as { id: string; pg?: number; min?: number; healthy?: boolean }[];
const T0 = new Map(TAGS.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min, healthy: T0.get(e.id)?.healthy }));
const FRIDGE = ['فراخ', 'طماطم', 'بصل', 'فلفل', 'باذنجان', 'جزر', 'كوسة', 'رز', 'عيش', 'مكرونة', 'لبن'];

const req = (step: number): GenerateRequest => ({
  ingredients: FRIDGE.map((name) => ({ name })), pantryIngredients: [], mealType: 'lunch', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3, rotationStep: step,
}) as GenerateRequest;

const served = (step: number): string[] => {
  const { ordered, ctx } = matchOnPhone(req(step), INDEX as never);
  return servePage(ordered, { ...ctx, rotation: step } as never).map((e) => e.id);
};
const pageOf = (i: number): number => Math.floor(i / 3) + 1;

describe('the rotation layout', () => {
  it('serves fifteen, five pages of three', () => {
    expect(served(0)).toHaveLength(15);
    expect(served(2)).toHaveLength(15);
  });

  it('keeps the best dish in the first slot on every step', () => {
    const first = served(0)[0];
    for (let s = 0; s < 4; s++) expect(served(s)[0]).toBe(first);
  });

  it('spreads the dishes that enter with a step across the pages instead of the end', () => {
    for (let s = 1; s <= 3; s++) {
      const before = served(s - 1);
      const now = served(s);
      const fresh = now.filter((id) => !before.includes(id));
      expect(fresh.length, `step ${s}`).toBeGreaterThan(2);
      const pages = new Set(fresh.map((id) => pageOf(now.indexOf(id))));
      expect(pages.size, `step ${s}: fresh dishes on pages ${[...pages].join(',')}`).toBeGreaterThanOrEqual(3);
      // 2026-12-14 (Ibrahim via main, the diversity cap): a step can now enter up to seven dishes instead of five, because the
      // quota swaps in up to three (the carry floor is seven of fifteen) and a swap enters at the tail - it replaces the
      // weakest of the page, not the best. So the last page can hold two of the fresh ones. Measured on these three steps:
      // 2, 1 and 1, with the fresh dishes still landing on three pages or more (asserted above).
      expect(fresh.filter((id) => pageOf(now.indexOf(id)) === 5).length).toBeLessThanOrEqual(2);
    }
  });

  it('page one opens with the top of the ranking itself', () => {
    for (const step of [0, 1, 3]) {
      const { ordered, ctx } = matchOnPhone(req(step), INDEX as never);
      const page = servePage(ordered, { ...ctx, rotation: step } as never);
      expect(page[0]!.id, `step ${step}`).toBe(ordered[0]!.id);
    }
  });
});
