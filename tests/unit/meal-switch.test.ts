import { describe, expect, it } from 'vitest';
import { switchMeal } from '../../src/ui/app/store';

/** Owner rule (Ibrahim, 11 Dec 2026, via main): the picks belong to the meal they were chosen for.
 *  A meal change clears them; the same meal keeps them (so editing inside one meal loses nothing). */
describe('switchMeal', () => {
  const picked = [{ id: 'eggs', nameAr: 'بيض' }, { id: 'bread', nameAr: 'عيش' }];
  const base = { mealType: 'breakfast', selection: picked, lastSelection: picked } as never;

  it('clears the picks when the meal changes', () => {
    expect(switchMeal(base, 'dinner')).toEqual({ mealType: 'dinner', selection: [], lastSelection: [] });
    expect(switchMeal(base, 'lunch')).toEqual({ mealType: 'lunch', selection: [], lastSelection: [] });
  });

  it('keeps the picks when the meal is the same', () => {
    expect(switchMeal(base, 'breakfast')).toEqual({ mealType: 'breakfast' });
  });
});
