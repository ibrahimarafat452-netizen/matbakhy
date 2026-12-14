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
    // 2026-12-14 (Ibrahim via main, point 8): 110 - 12 dishes that lost the breakfast tag + 4 that gained it (eg-028, mt-041,
    // tb-039, eg-128) = 102. The list is in the review sheet; eg-129 stays a dessert, not a breakfast.
    expect(mealDishes(index, 'breakfast').length).toBe(102);
    const bf = index.filter((e) => e.hasContent !== false && (e.mealTypes ?? []).includes('breakfast') && e.dishType !== 'dessert').length;
    expect(mealDishes(index, 'breakfast').length).toBe(bf); // breakfast tags minus the dessert-typed
    expect(mealDishes(index, 'breakfast').some((e) => e.dishType === 'dessert')).toBe(false);
    // 2026-12-12: 452 after the three foreign dishes left the library (recounted from the index).
    expect(mealDishes(index, 'lunch').length).toBe(452);
    // 2026-12-11: the meal-tag review moved 228 dishes onto their second meal. 2026-12-12: 540 after the three removed dishes.
    expect(mealDishes(index, 'dinner').length).toBe(540);
    expect(mealDishes(index, 'snack').length).toBe(24); // 2026-12-06 desserts item: the 36 desserts left snack (60 -> 24) and carry 'dessert'
    expect(mealDishes(index, 'dessert').length).toBe(54);
    expect(mealDishes(index, 'pickles').length).toBe(4);
  });

  it('«عشاء» answers with dinner dishes and says how many there are', () => {
    const hits = searchDishesDetailed(index, 'عشاء', 6);
    expect(hits.hits.length).toBe(6);
    expect(total('عشاء')).toBe(540);
    const dinner = new Set(mealDishes(index, 'dinner').map((e) => e.id));
    for (const h of hits.hits) expect(dinner.has(h.id)).toBe(true);
  });

  it('dinner stays light: soups lead and no heavy main reaches the first six (2026-12-06 meal ordering)', () => {
    // the dinner course table now puts soup and sandwiches first, and the six feast dishes are lunch-only,
    // so مخاصي and its family can no longer lead عشاء
    const hits = searchDishesDetailed(index, 'عشاء', 6).hits;
    const types = hits.map((h) => index.find((e) => e.id === h.id)?.dishType ?? '');
    expect(types.slice(0, 2).every((t) => t === 'soup')).toBe(true);
    for (const t of types) expect(['grill', 'stuffed', 'stew', 'pasta', 'rice']).not.toContain(t);
  });

  it('a bare meal word follows the owner order, not a name hit', () => {
    // Ibrahim (main 2026-12-05): «فول، طعمية، بيض، جبنة، فطير» - the filling food first, in turn, and a dessert never shows.
    // 2026-12-06: the fame tiers now pick WHICH dish of each family leads (فول مدمس، بيض بالبسطرمة).
    expect(names('فطار').slice(0, 5)).toEqual(['فول مدمس', 'طعمية', 'بيض بالبسطرمة', 'جبنة قديمة بالطماطم', 'فطير مشلتت']);
    expect(total('فطار')).toBe(102); // 2026-12-14 point 8: see the note in the count case above
  });

  it('a meal word plus a word narrows inside the meal', () => {
    const hits = searchDishesDetailed(index, 'عشاء فراخ', 6);
    const dinner = new Set(mealDishes(index, 'dinner').map((e) => e.id));
    expect(hits.hits.length).toBeGreaterThan(0);
    for (const h of hits.hits) { expect(dinner.has(h.id)).toBe(true); expect(h.name).toContain('فراخ'); }
    expect(hits.meal?.total).toBe(67); // 2026-12-11: the meal-tag review put 228 dishes on their second meal, so «عشاء فراخ» has more to narrow
  });

  it("lunch leads with Ibrahim's own order, then the course order", () => {
    // owner 2026-12-06 (approved through main): غدا يبدأ بكشري، ملوخية، محشي ورق عنب، بامية باللحمة، مسقعة، فتة بالخل والثوم،
    // كفتة بالطاسة، روز معمر - ids in his order, then the course order
    const firsts = searchDishesDetailed(index, 'غدا', 10).hits.map((h) => h.name.split(' ')[0]);
    expect(firsts.slice(0, 7)).toEqual(['كشري', 'ملوخية', 'محشي', 'بامية', 'مسقعة', 'فتة', 'كفتة']);
  });
  it('dinner opens with lentil soup, and مخاصي is no longer a dinner dish at all', () => {
    // owner 2026-12-06: the six feast dishes are lunch-only, so عشاء leads with شوربة عدس
    const firsts = searchDishesDetailed(index, 'عشاء', 5).hits.map((h) => h.name);
    expect(firsts[0]).toBe('شوربة عدس');
    const dinner = new Set(mealDishes(index, 'dinner').map((e) => e.id));
    // 2026-12-11 (main): the meal-tag rule wins - every dish its fit data supports carries the tag, so مخاصي (eg-553) and
    // فتة كوارع (eg-555) are dinner dishes again. The four feast dishes below stay lunch-only: grill and stuffed sit in the
    // last course tier for dinner, which the rule never crosses.
    for (const id of ['eg-540', 'eg-541', 'eg-546', 'eg-547']) expect(dinner.has(id), id).toBe(false);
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
