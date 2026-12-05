import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { searchDishes, type DishEntry } from '@/lib/library/dishSearch';

/** Owner 2026-12-05 (Ibrahim, live): «عشا» returned four dishes, all of them «بالأعشاب» - the matcher was finding the
 *  query inside a word. A dish name is matched from the start of a word, and the search folds the hamza, so «عشاء» and
 *  «عشا» are the same word to the matcher (the same for «غداء»/«غدا»). */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as DishEntry[];
const names = (q: string) => searchDishes(index, q, 8).map((h) => h.name);

describe('dish search matches words, not the inside of words', () => {
  it('«عشا» never returns a dish that only has «بالأعشاب» in its name', () => {
    expect(names('عشا').filter((n) => n.includes('الأعشاب'))).toEqual([]);
    expect(names('عشاء').filter((n) => n.includes('الأعشاب'))).toEqual([]);
  });

  it('the dish is still found by the word it actually carries', () => {
    expect(names('بالأعشاب').length).toBeGreaterThan(0);
    expect(names('أعشاب').some((n) => n.includes('الأعشاب'))).toBe(true);
  });

  it('hamza and taa marbuta are folded: «عشاء» = «عشا», «غداء» = «غدا»', () => {
    expect(names('عشاء')).toEqual(names('عشا'));
    expect(names('غداء')).toEqual(names('غدا'));
  });

  it('a real dish name still answers', () => {
    expect(names('كشري').some((n) => n.includes('كشري'))).toBe(true);
    expect(names('كشري')).toEqual(names('كشرى'));
  });
});
