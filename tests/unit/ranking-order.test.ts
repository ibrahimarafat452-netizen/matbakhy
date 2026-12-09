// Ibrahim via main 2026-12-08: the ranking order, one test per item of the build order.
// 1 meal first (فطار -> عشاء -> غداء, غداء -> عشاء -> فطار, عشاء -> غداء -> فطار) · 2 one missing before two ·
// 3 the same fridge reads the same way every time · 4 the first three cards from three families ·
// 7 onion and tomato assumed present unless the dish names them.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { finalOrder, haveSet, mealRankOf, multiLibrary, spreadFamilies, mealFitScore } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const ctx = (keys: string[], mealType = 'lunch'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);
const e = (o: Partial<LibraryIndexEntry> & { id: string; coreIds: string[] }): LibraryIndexEntry =>
  ({ name: 'طبق ' + o.id, reviewed: true, hasContent: true, dishType: 'stew', mealTypes: ['lunch'], ...o } as LibraryIndexEntry);
const ids = (list: LibraryIndexEntry[]): string[] => list.map((x) => x.id);

describe('item 1: the meal the cook chose leads, then the near meal, then the far one', () => {
  const b = e({ id: 'b', coreIds: ['eggs'], mealTypes: ['breakfast'], dishType: 'eggs' });
  const d = e({ id: 'd', coreIds: ['eggs'], mealTypes: ['dinner'], dishType: 'stew' });
  const l = e({ id: 'l', coreIds: ['eggs'], mealTypes: ['lunch'], dishType: 'rice' });
  const have = haveSet(ctx(['eggs']));
  it('فطار: فطار, then عشاء, then غداء', () => {
    expect(ids(finalOrder([l, d, b], 'breakfast', have))).toEqual(['b', 'd', 'l']);
    expect([mealRankOf(b, 'breakfast'), mealRankOf(d, 'breakfast'), mealRankOf(l, 'breakfast')]).toEqual([0, 1, 2]);
  });
  it('غداء: غداء, then عشاء, then فطار', () => {
    expect(ids(finalOrder([b, l, d], 'lunch', have))).toEqual(['l', 'd', 'b']);
    expect([mealRankOf(l, 'lunch'), mealRankOf(d, 'lunch'), mealRankOf(b, 'lunch')]).toEqual([0, 1, 2]);
  });
  it('عشاء: عشاء, then غداء, then فطار', () => {
    expect(ids(finalOrder([b, d, l], 'dinner', have))).toEqual(['d', 'l', 'b']);
    expect([mealRankOf(d, 'dinner'), mealRankOf(l, 'dinner'), mealRankOf(b, 'dinner')]).toEqual([0, 1, 2]);
  });
  it('a dish of the meal wins even when the other one is ready, famous and Egyptian', () => {
    const ready = e({ id: 'ready', coreIds: ['rice'], mealTypes: ['lunch'], cuisine: 'مصري', min: 10 });
    const ofMeal = e({ id: 'ofmeal', coreIds: ['rice', 'chicken'], mealTypes: ['dinner'], cuisine: 'عالمي', min: 90 });
    expect(ids(finalOrder([ready, ofMeal], 'dinner', haveSet(ctx(['rice']))))).toEqual(['ofmeal', 'ready']);
  });
});

describe('item 1/2: one missing always reads before two, whatever else the dish scores', () => {
  it('an unfamous dish missing one beats a famous Egyptian dish missing two', () => {
    const one = e({ id: 'one', coreIds: ['rice', 'lentils'], cuisine: 'عالمي', min: 90 });
    const two = e({ id: 'two', coreIds: ['rice', 'chicken', 'yogurt'], cuisine: 'مصري', min: 5 });
    const have = haveSet(ctx(['rice']));
    expect(ids(finalOrder([two, one], 'lunch', have))).toEqual(['one', 'two']);
  });
  it('inside one missing count the Egyptian dish comes first (the tasteFor slot)', () => {
    const foreign = e({ id: 'foreign', coreIds: ['rice', 'chicken'], cuisine: 'إيطالي' });
    const egypt = e({ id: 'egypt', coreIds: ['rice', 'chicken'], cuisine: 'مصري' });
    const have = haveSet(ctx(['rice']));
    expect(mealFitScore(egypt, 'lunch')).toBeGreaterThan(mealFitScore(foreign, 'lunch'));
    expect(ids(finalOrder([foreign, egypt], 'lunch', have))).toEqual(['egypt', 'foreign']);
  });
  it('three keys only: minutes and picks used never move a dish (Ibrahim via main 2026-12-08)', () => {
    const slowFewPicks = e({ id: 'slow', coreIds: ['rice'], allIds: ['rice'], min: 90 });
    const fastManyPicks = e({ id: 'fast', coreIds: ['rice'], allIds: ['rice', 'chicken', 'onion'], min: 5 });
    const have = haveSet(ctx(['rice', 'chicken', 'onion']));
    // same meal, same missing count, same fit: the order they arrived in is the order they keep
    expect(ids(finalOrder([slowFewPicks, fastManyPicks], 'lunch', have))).toEqual(['slow', 'fast']);
    expect(ids(finalOrder([fastManyPicks, slowFewPicks], 'lunch', have))).toEqual(['fast', 'slow']);
  });
});

describe('item 1: the same fridge reads the same way every time (no day rotation)', () => {
  const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
  it('two runs of the same request give the same order', () => {
    const c = ctx(['chicken', 'rice', 'onion'], 'lunch');
    const a = multiLibrary(c, index, false, 14, 14, undefined, true);
    const b = multiLibrary(c, index, false, 14, 14, undefined, true);
    expect(ids([...a.strong, ...a.near])).toEqual(ids([...b.strong, ...b.near]));
    const have = haveSet(c);
    expect(ids(finalOrder([...a.strong, ...a.near], 'lunch', have)))
      .toEqual(ids(finalOrder([...b.strong, ...b.near], 'lunch', have)));
    expect(a.strong.length + a.near.length).toBeGreaterThan(0);
  });
  it('exactOrder hands back more near dishes than the old cut did, so the comparator can lift one', () => {
    const c = ctx(['chicken', 'rice'], 'lunch');
    const cut = multiLibrary(c, index, false, 14, 2, undefined, false);
    const whole = multiLibrary(c, index, false, 14, 2, undefined, true);
    expect(whole.near.length).toBeGreaterThanOrEqual(cut.near.length);
  });
});

describe('item 4: the first three cards come from three different families', () => {
  // The family is the dish's main ingredient, not its dishType (main 2026-12-08, from QA's measurement): the row read
  // بطاطس three times out of three while dishType said stew / generic / stew, and فول بالبيض (eggs) + فول بالطماطم والكزبرة
  // (legumes) are one family. Ingredients that are in everything (بصل، توم، طماطم، زيت، سمنة، ملح، بهارات، مية) never name one.
  const potatoSauce = e({ id: 'potatoSauce', coreIds: ['potato', 'tomato', 'onion'], dishType: 'stew' });
  const chickenPotato = e({ id: 'chickenPotato', coreIds: ['chicken', 'potato'], dishType: 'stew' });
  const potatoChickenTray = e({ id: 'potatoChickenTray', coreIds: ['chicken', 'potato', 'tomato'], dishType: 'stew' });
  const favaTomato = e({ id: 'favaTomato', coreIds: ['fava', 'tomato', 'garlic'], dishType: 'legumes' });
  const favaEggs = e({ id: 'favaEggs', coreIds: ['fava', 'eggs'], dishType: 'eggs' });
  const chickenOnly = e({ id: 'chickenOnly', coreIds: ['chicken'], dishType: 'grill' });
  it('an ingredient that is in everything never names the family', () => {
    // بطاطس بالصلصة is a بطاطس dish, not a طماطم one: it clashes with the other potato dishes and is skipped
    expect(ids(spreadFamilies([potatoSauce, chickenPotato, potatoChickenTray, favaTomato, chickenOnly]))).toEqual(['potatoSauce', 'favaTomato', 'potatoChickenTray', 'chickenPotato', 'chickenOnly']);
  });
  it('two dishTypes built from the same ingredient are one family', () => {
    expect(ids(spreadFamilies([favaTomato, favaEggs, chickenOnly]))).toEqual(['favaTomato', 'chickenOnly', 'favaEggs']);
  });
  it('a band that cannot give three families accepts fewer, and never reaches into the next band', () => {
    const tier = (x: LibraryIndexEntry) => (x.id === 'chickenOnly' ? 1 : 0); // chickenOnly is the next band
    const list = [potatoSauce, chickenPotato, potatoChickenTray, chickenOnly];
    // every dish of the first band is a potato family, so the row keeps the band and repeats the family
    expect(ids(spreadFamilies(list, tier))).toEqual(['potatoSauce', 'chickenPotato', 'potatoChickenTray', 'chickenOnly']);
  });
  it('variety never jumps a missing tier: a missing-2 dish is not pulled above a missing-1 dish', () => {
    const ready1 = e({ id: 'ready1', coreIds: ['rice'], dishType: 'stew' });
    const ready2 = e({ id: 'ready2', coreIds: ['rice', 'milk'], dishType: 'stew' });
    const miss1 = e({ id: 'miss1', coreIds: ['rice', 'chicken'], dishType: 'rice' });
    const miss2 = e({ id: 'miss2', coreIds: ['rice', 'chicken', 'yogurt'], dishType: 'salad' });
    const list = [ready1, ready2, miss1, miss2];
    const tier = (x: LibraryIndexEntry) => x.coreIds.length; // stand-in for the missing count
    expect(ids(spreadFamilies(list, tier))).toEqual(['ready1', 'ready2', 'miss1', 'miss2']);
  });
});
