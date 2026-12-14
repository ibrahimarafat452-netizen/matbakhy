import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { haveSet, mealRankOf, missingIds, unlockHint, usesPick } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim via main 2026-12-14 (point 1): the dry-library line names what to add instead of only saying «مفيش غير دول». */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctxFor = (names: string[], mealType = 'lunch') => buildContext({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType, servings: 2,
  preferences: {}, excludedRecipeNames: [], count: 3,
} as never);

describe('the line that says what to add', () => {
  it('names at most three things, each one opening more than one dish of this meal', () => {
    const ctx = ctxFor(['بصل', 'طماطم']);
    const hint = unlockHint(ctx, index);
    expect(hint.length).toBeGreaterThan(0);
    expect(hint.length).toBeLessThanOrEqual(3);
    for (const h of hint) {
      expect(h.name.length).toBeGreaterThan(0);
      expect(h.dishes).toBeGreaterThanOrEqual(2);
    }
  });

  it('each name really is the last missing item of that many dishes', () => {
    const ctx = ctxFor(['بصل', 'طماطم']);
    const have = haveSet(ctx);
    const sel = new Set(ctx.selected.map((s) => s.key));
    for (const h of unlockHint(ctx, index)) {
      const unlocked = index.filter((e) => {
        const miss = missingIds(e, have);
        return miss.length === 1 && miss[0] === h.id && !usesPick(e, sel) && mealRankOf(e, 'lunch') <= 1;
      });
      expect(unlocked.length, h.name).toBe(h.dishes);
    }
  });

  it('never suggests something already in the kitchen', () => {
    const fridge = ['فراخ', 'رز', 'بصل', 'طماطم'];
    const ctx = ctxFor(fridge);
    const have = haveSet(ctx);
    for (const h of unlockHint(ctx, index)) expect(have.has(h.id), h.name).toBe(false);
  });

  it('stays inside the meal: every hinted name opens dishes of this meal or its nearest one', () => {
    const bctx = ctxFor(['بيض'], 'breakfast');
    const have = haveSet(bctx);
    const bsel = new Set(bctx.selected.map((s) => s.key));
    const hint = unlockHint(bctx, index);
    expect(hint.length).toBeGreaterThan(0);
    for (const h of hint) {
      // the count the line stands on comes from dishes this meal can reach; a dinner-only id would stand on zero
      const inReach = index.filter((e) => {
        const miss = missingIds(e, have);
        return miss.length === 1 && miss[0] === h.id && mealRankOf(e, 'breakfast') <= 1 && !usesPick(e, bsel);
      });
      expect(inReach.length, h.name).toBe(h.dishes);
    }
  });
});
