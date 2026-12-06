// main 2026-12-06 (Ibrahim typed «كحك» in dish search and the library's كعك never came up): spelling variants, one-letter
// typos and the honest fall-through. The exact-name behaviour must not move.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { searchDishes, closestDishes, type DishEntry } from '../../src/lib/library/dishSearch';

const INDEX = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as DishEntry[];
const names = (q: string) => searchDishes(INDEX, q, 6).map((h) => h.name);
const has = (q: string, want: RegExp) => names(q).some((n) => want.test(n));

describe('dish name search: variants, typos and the fall-through', () => {
  it('«كحك» finds the library’s كعك', () => {
    expect(has('كحك', /كعك/)).toBe(true);
  });
  it('a one-letter typo still finds the dish', () => {
    expect(has('شكشوكا', /شكشوك/)).toBe(true); // شكشوكة with the last letter dropped
  });
  it('an unrelated word finds nothing, so the screen falls through to سندس', () => {
    for (const q of ['شيزكيك', 'دونات', 'كرواسون']) {
      expect(searchDishes(INDEX, q, 6), q).toEqual([]);
      expect(closestDishes(INDEX, q, 4), q).toEqual([]);
    }
  });
  it('an exact name returns the same top dish as today', () => {
    expect(names('كشري')[0]).toMatch(/كشري/);
    expect(names('مسقعة')[0]).toMatch(/مسقعة/);
  });
});
