import { describe, expect, it } from 'vitest';
import { mockValidRecipes } from '../../functions/_lib/mock';
import {
  cachedRecipe,
  clearAllData,
  favoritesStore,
  HISTORY_CAP,
  historyStore,
  pantryNames,
  pantryStore,
  recordHistory,
  removeHistory,
  togglePantry,
  type StoredRecipe,
} from '../../src/services/storage';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const req = (pantry: string[] = ['ملح', 'زيت']): GenerateRequest => ({
  ingredients: [{ name: 'فراخ' }, { name: 'رز' }],
  pantryIngredients: pantry,
  mealType: 'lunch',
  servings: 2,
  preferences: { light: false, quick: false, difficulty: 'any' },
  excludedRecipeNames: [],
  count: 3,
});
const stored = (name: string, n = 0): StoredRecipe => ({
  ...mockValidRecipes(req(), 3)[0]!,
  id: `r-${name}-${n}`,
  name,
  matchStatus: 'fully_matched',
});

describe('history store', () => {
  it('records newest-first, dedupes by id, and caps at 50 with oldest evicted', () => {
    clearAllData();
    for (let i = 0; i < 60; i++) recordHistory(stored(`وصفة ${i}`, i), i); // at ascending
    const h = historyStore.load();
    expect(h).toHaveLength(HISTORY_CAP);
    expect(h[0]!.recipe.name).toBe('وصفة 59'); // newest first
    expect(h.some((e) => e.recipe.name === 'وصفة 9')).toBe(false); // oldest 10 evicted
    recordHistory(stored('وصفة 30', 30), 999); // re-open an existing one
    const h2 = historyStore.load();
    expect(h2).toHaveLength(HISTORY_CAP); // dedupe: no growth
    expect(h2[0]!.recipe.name).toBe('وصفة 30'); // moved to top
    expect(h2.filter((e) => e.recipe.name === 'وصفة 30')).toHaveLength(1);
  });
  it('removeHistory drops one entry; cachedRecipe still opens a recipe only in history', () => {
    clearAllData();
    const r = stored('فراخ مع رز');
    recordHistory(r);
    expect(cachedRecipe(r.id)?.name).toBe('فراخ مع رز'); // history fallback, offline-openable
    removeHistory(r.id);
    expect(historyStore.load()).toHaveLength(0);
    expect(cachedRecipe(r.id)).toBeUndefined();
  });
});

describe('pantry store', () => {
  it('defaults to all taxonomy pantry items and toggles one off', () => {
    clearAllData();
    const initial = pantryStore.load();
    expect(initial).toContain('salt');
    expect(initial).toContain('oil');
    expect(pantryNames()).toContain('ملح');
    togglePantry('salt');
    expect(pantryStore.load()).not.toContain('salt');
    expect(pantryNames()).not.toContain('ملح');
    expect(pantryNames()).toContain('زيت');
  });
  it('mock recipes include only pantry staples the user has', () => {
    const withSalt = mockValidRecipes(req(['ملح', 'زيت']), 1)[0]!;
    expect(withSalt.ingredients.map((i) => i.name)).toContain('ملح');
    expect(withSalt.ingredients.map((i) => i.name)).toContain('زيت');
    const without = mockValidRecipes(req(['زيت']), 1)[0]!;
    expect(without.ingredients.map((i) => i.name)).not.toContain('ملح');
    expect(without.ingredients.map((i) => i.name)).toContain('زيت');
    const none = mockValidRecipes(req([]), 1)[0]!;
    expect(none.ingredients.every((i) => i.ingredientType !== 'pantry')).toBe(true);
  });
});

describe('clearAllData', () => {
  it('wipes every store', () => {
    clearAllData();
    recordHistory(stored('x'));
    favoritesStore.save({ x: { ...stored('x'), savedAt: 1 } });
    togglePantry('salt');
    clearAllData();
    expect(historyStore.load()).toHaveLength(0);
    expect(Object.keys(favoritesStore.load())).toHaveLength(0);
    expect(pantryStore.load()).toContain('salt'); // back to defaults
  });
});
