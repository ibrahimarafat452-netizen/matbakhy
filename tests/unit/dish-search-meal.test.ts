import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { mealDishes, mealTypeOf, searchDishesDetailed, type DishEntry } from '@/lib/library/dishSearch';

/** Owner 2026-12-05 (Ibrahim, via main): «لو المستخدم كتب عشاء في البحث هيظهر إيه» - a meal word answers with that
 *  meal's dishes. The words that can mean something else stay a name search: «حلو» (بطاطا حلوة) and «لقمة» (لقمة القاضي). */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as DishEntry[];
const names = (q: string) => searchDishesDetailed(index, q, 6).hits.map((h) => h.name);
const total = (q: string) => searchDishesDetailed(index, q, 6).meal?.total;

describe('a meal word answers with the meal', () => {
  it('reads every spelling of the five meals and مخللات', () => {
    for (const w of ['فطار', 'إفطار', 'افطار', 'فطور']) expect(mealTypeOf(w)).toBe('breakfast');
    for (const w of ['غدا', 'غداء']) expect(mealTypeOf(w)).toBe('lunch');
    for (const w of ['عشاء', 'عشا']) expect(mealTypeOf(w)).toBe('dinner');
    for (const w of ['لقمة خفيفة', 'لقمه خفيفه', 'سناك']) expect(mealTypeOf(w)).toBe('snack');
    for (const w of ['حلويات', 'تحلية']) expect(mealTypeOf(w)).toBe('dessert');
    expect(mealTypeOf('مخللات')).toBe('pickles');
  });

  it('leaves the words that can be a dish name alone', () => {
    expect(mealTypeOf('حلو')).toBeNull();
    expect(mealTypeOf('لقمة')).toBeNull();
    expect(mealTypeOf('كشري')).toBeNull();
    expect(mealTypeOf('بطاطا حلوة')).toBeNull();
  });

  it('counts the dishes of each meal (the number the sheet prints)', () => {
    expect(mealDishes(index, 'breakfast').length).toBe(115);
    expect(mealDishes(index, 'lunch').length).toBe(452);
    expect(mealDishes(index, 'dinner').length).toBe(314);
    expect(mealDishes(index, 'snack').length).toBe(56);
    expect(mealDishes(index, 'dessert').length).toBe(54);
    expect(mealDishes(index, 'pickles').length).toBe(4);
  });

  it('«عشاء» answers with dinner dishes and says how many there are', () => {
    const hits = searchDishesDetailed(index, 'عشاء', 6);
    expect(hits.hits.length).toBe(6);
    expect(total('عشاء')).toBe(314);
    const dinner = new Set(mealDishes(index, 'dinner').map((e) => e.id));
    for (const h of hits.hits) expect(dinner.has(h.id)).toBe(true);
  });

  it('inside a meal a main dish leads, then soup, then starters, then sides', () => {
    const late = new Set(['soup', 'salad', 'dip', 'side']);
    for (const q of ['عشاء', 'غدا', 'فطار', 'حلويات']) {
      const hits = searchDishesDetailed(index, q, 6).hits;
      for (const h of hits) expect(late.has(index.find((e) => e.id === h.id)?.dishType ?? '')).toBe(false);
    }
  });

  it('a bare meal word follows the owner order, not a name hit', () => {
    // Ibrahim (main 2026-12-05): «فول، طعمية، بيض، جبنة، فطير» - the filling food first, in turn, and a dessert never shows
    expect(names('فطار').slice(0, 5)).toEqual(['فول شامي', 'طعمية', 'بيض بالسجق', 'جبنة قديمة بالطماطم', 'فطير مشلتت']);
    expect(total('فطار')).toBe(109);
  });

  it('a meal word plus a word narrows inside the meal', () => {
    const hits = searchDishesDetailed(index, 'عشاء فراخ', 6);
    const dinner = new Set(mealDishes(index, 'dinner').map((e) => e.id));
    expect(hits.hits.length).toBeGreaterThan(0);
    for (const h of hits.hits) { expect(dinner.has(h.id)).toBe(true); expect(h.name).toContain('فراخ'); }
    expect(hits.meal?.total).toBe(35);
  });

  it('«فطور» no longer answers with mushroom dishes (فطر)', () => {
    expect(names('فطور').filter((n) => n.includes('فطر'))).toEqual([]);
  });

  it('«حلو» and a plain dish name keep the old name search', () => {
    expect(names('حلو')).toContain('بطاطا حلوة بالفرن');
    expect(names('كشري')[0]).toBe('كشري');
    expect(total('كشري')).toBeUndefined();
  });
});
