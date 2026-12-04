import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { multiLibrary, thinLibrary, closestLibrary } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const req = (names: string[], mealType: 'lunch' | 'dinner') => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType, count: 3, servings: 4, preferences: { healthy: false, quick: false, economy: false }, excludedRecipeNames: [], recentRecipeNames: [],
}) as never;

const isBreakfastOnly = (e: LibraryIndexEntry) => {
  const m = e.mealTypes ?? [];
  return m.length > 0 && m.every((x) => x === 'breakfast' || x === 'snack');
};

describe('dinner is not a thin answer', () => {
  it('chicken alone at dinner offers at least three dishes, none of them breakfast-only', () => {
    const ctx = buildContext(req(['فراخ'], 'dinner'));
    const m = multiLibrary(ctx, index, false, 8, 6);
    const thin = thinLibrary(ctx, index, false, 3);
    const close = closestLibrary(ctx, index, false, 3, false);
    const served = [...new Set([...m.strong, ...m.near, ...thin, ...close].map((e) => e.id))];
    expect(served.length).toBeGreaterThanOrEqual(3);
    for (const id of served) {
      const e = index.find((x) => x.id === id)!;
      expect(isBreakfastOnly(e), `${e.id} ${e.name}`).toBe(false);
    }
  });

  it('rice alone at dinner never answers with a breakfast-only dish', () => {
    const ctx = buildContext(req(['رز'], 'dinner'));
    const m = multiLibrary(ctx, index, false, 8, 6);
    const thin = thinLibrary(ctx, index, false, 3);
    const close = closestLibrary(ctx, index, false, 3, false);
    for (const e of [...m.strong, ...m.near, ...thin, ...close]) {
      expect(isBreakfastOnly(e), `${e.id} ${e.name}`).toBe(false);
    }
  });

  it('chicken with rice at dinner has dinner chicken-rice dishes to serve', () => {
    const ctx = buildContext(req(['فراخ', 'رز'], 'dinner'));
    const m = multiLibrary(ctx, index, false, 8, 6);
    const ids = [...m.strong, ...m.near].map((e) => e.id);
    expect(ids.filter((id) => id.startsWith('mt-')).length).toBeGreaterThan(0);
    expect(ids.length).toBeGreaterThanOrEqual(3);
  });
});
