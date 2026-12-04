import { describe, expect, it } from 'vitest';
import lib from '../../src/data/dish-library.json';
import { DISH_TYPES } from '@/contract/schema';

describe('dish library (wheel only)', () => {
  it('has about 100 unique dishes with valid types and no recipe steps or claims', () => {
    expect(lib.dishes.length).toBeGreaterThanOrEqual(95);
    expect(new Set(lib.dishes.map((d) => d.name)).size).toBe(lib.dishes.length);
    expect(new Set(lib.dishes.map((d) => d.id)).size).toBe(lib.dishes.length);
    for (const d of lib.dishes) {
      expect(DISH_TYPES).toContain(d.dishType);
      expect(['breakfast', 'lunch', 'dinner', 'snack', 'any']).toContain(d.mealType);
      expect(d.mainIngredients.length).toBeGreaterThan(0);
      expect(Object.keys(d).sort()).toEqual(['dishType', 'id', 'mainIngredients', 'mealType', 'name']);
    }
  });
});
