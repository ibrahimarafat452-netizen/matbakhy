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
    expect(mealDishes(index, 'breakfast').length).toBe(109); // mt-109 بيتزا فراخ على العيش moved breakfast -> lunch/dinner in Ibrahim's corrections
    const bf = index.filter((e) => e.hasContent !== false && (e.mealTypes ?? []).includes('breakfast') && e.dishType !== 'dessert').length;
    expect(mealDishes(index, 'breakfast').length).toBe(bf); // breakfast tags minus the dessert-typed
    expect(mealDishes(index, 'breakfast').some((e) => e.dishType === 'dessert')).toBe(false);
    expect(mealDishes(index, 'lunch').length).toBe(454);
    expect(mealDishes(index, 'dinner').length).toBe(317);
    expect(mealDishes(index, 'snack').length).toBe(60);
    expect(mealDishes(index, 'dessert').length).toBe(54);
    expect(mealDishes(index, 'pickles').length).toBe(4);
  });

  it('«عشاء» answers with dinner dishes and says how many there are', () => {
    const hits = searchDishesDetailed(index, 'عشاء', 6);
    expect(hits.hits.length).toBe(6);
    expect(total('عشاء')).toBe(317);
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
    expect(hits.meal?.total).toBe(36); // 36 after mt-109 moved into dinner
  });

  it("lunch leads with Ibrahim's own order, then the course order", () => {
    // owner via main 2026-12-05: غدا يبدأ بثريد، حرشة، رنجة، هريس، قلقاس، كوارع، مخاصي - وبعدهم ترتيب الأطباق
    const firsts = searchDishesDetailed(index, 'غدا', 10).hits.map((h) => h.name.split(' ')[0]);
    expect(firsts.slice(0, 7)).toEqual(['ثريد', 'حرشة', 'رنجة', 'هريس', 'قلقاس', 'كوارع', 'مخاصي']);
  });
  it('dinner leads with مخاصي', () => {
    const firsts = searchDishesDetailed(index, 'عشاء', 5).hits.map((h) => h.name.split(' ')[0]);
    expect(firsts[0]).toBe('مخاصي');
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

describe('every meal sheet prints exactly the number the index tags, breakfast minus the dessert-typed (main 2026-12-05)', () => {
  const tagged = (m: string) => index.filter((e) => e.hasContent !== false && (e.mealTypes ?? []).includes(m) && !(m === 'breakfast' && e.dishType === 'dessert')).length;
  for (const [word, meal] of [['فطار', 'breakfast'], ['غدا', 'lunch'], ['عشاء', 'dinner'], ['لقمة خفيفة', 'snack'], ['مخللات', 'pickles']] as const) {
    it(`${word}: sheet total == index count`, () => {
      expect(total(word)).toBe(tagged(meal));
      expect(mealDishes(index, meal).length).toBe(tagged(meal));
    });
  }
  it('no dessert-typed dish is in فطار; the one side dish (hm-034) still is', () => {
    const ids = new Set(mealDishes(index, 'breakfast').map((e) => e.id));
    for (const id of ['ar-038', 'eg-129', 'hm-061', 'hm-062', 'wd-036', 'wd-037']) expect(ids.has(id), id).toBe(false);
    expect(ids.has('hm-034')).toBe(true);
  });
});
