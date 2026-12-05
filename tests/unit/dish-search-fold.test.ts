import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { searchDishes } from '@/lib/library/dishSearch';

describe('look-alike letters', () => {
  const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
  it('«كسري» finds only the كشري dishes, never كاري', () => {
    const names = searchDishes(idx, 'كسري', 6).map((h) => h.name);
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(n).toMatch(/^كشري/);
  });
  it('a plain typo with no look-alike swap still gets its fuzzy match', () => {
    expect(searchDishes(idx, 'كشرى', 6)[0]!.name).toBe('كشري');
  });
  it('«أرز أبيض مفلفل» (with the hamza) finds the dish رز أبيض مفلفل', () => {
    expect(searchDishes(idx, 'أرز أبيض مفلفل', 3)[0]!.id).toBe('eg-536');
  });
});
