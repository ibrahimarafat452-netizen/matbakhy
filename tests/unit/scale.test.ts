import { describe, expect, it } from 'vitest';
import { scaleQuantity, scaleRecipe } from '../../src/lib/recipe-engine/scale';
import { formatQuantity, TO_TASTE } from '../../src/lib/recipe-engine/format';
import type { Recipe, Unit } from '../../src/lib/recipe-engine/schema';
import { recipe } from '../helpers/fixtures';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the rounding, the fractions, the plurals - is unchanged.

const sq = (q: number | null, u: Unit | null, ratio: number, name = '') => scaleQuantity(q, u, ratio, name);

describe('scaleQuantity (25+ cases)', () => {
  it('1 ratio 1 returns the input unchanged (even odd values)', () => {
    expect(sq(137, 'g', 1)).toEqual({ quantity: 137, unit: 'g' });
  });
  it('2 grams under 100 round to 5', () => {
    expect(sq(37, 'g', 1.5)).toEqual({ quantity: 55, unit: 'g' });
  });
  it('3 grams from 100 round to 10', () => {
    expect(sq(300, 'g', 1.5)).toEqual({ quantity: 450, unit: 'g' });
  });
  it('4 grams 125 x 2 -> 250', () => {
    expect(sq(125, 'g', 2).quantity).toBe(250);
  });
  // QA 2026-12-08: the conversion is up to the next 100 g, not to a quarter kilo (was 1.25 for 1250 g)
  it('5 grams crossing 1000 convert to kg on 100 g steps', () => {
    expect(sq(500, 'g', 2.5)).toEqual({ quantity: 1.3, unit: 'kg' });
  });
  it('6 ml crossing 1000 convert to l', () => {
    expect(sq(400, 'ml', 3)).toEqual({ quantity: 1.2, unit: 'l' });
  });
  it('7 ml under 100 round to 5', () => {
    expect(sq(60, 'ml', 0.5)).toEqual({ quantity: 30, unit: 'ml' });
  });
  it('8 tiny grams keep the 5 minimum', () => {
    expect(sq(10, 'g', 0.2).quantity).toBe(5);
  });
  it('9 kg snaps to 100 g', () => {
    expect(sq(1, 'kg', 1.6).quantity).toBe(1.6);
  });
  it('10 kg minimum is 100 g', () => {
    expect(sq(0.5, 'kg', 0.1).quantity).toBe(0.1);
  });
  it('11 liters snap to 100 ml', () => {
    expect(sq(1, 'l', 1.3).quantity).toBe(1.3);
  });
  it('12 tbsp snaps to a quarter (1 -> 1.5 for ratio 1.4)', () => {
    expect(sq(1, 'tbsp', 1.4).quantity).toBe(1.5);
  });
  it('13 tsp 0.5 x 1.5 = 0.75', () => {
    expect(sq(0.5, 'tsp', 1.5).quantity).toBe(0.75);
  });
  it('14 tsp minimum is a quarter', () => {
    expect(sq(0.25, 'tsp', 0.25).quantity).toBe(0.25);
  });
  it('15 cup 1 x 2.5 = 2.5', () => {
    expect(sq(1, 'cup', 2.5).quantity).toBe(2.5);
  });
  it('16 cup 0.5 x 1.5 = 0.75', () => {
    expect(sq(0.5, 'cup', 1.5).quantity).toBe(0.75);
  });
  it('17 cup 1 x 1.1 snaps to 1', () => {
    expect(sq(1, 'cup', 1.1).quantity).toBe(1);
  });
  it('18 eggs are whole: 2 x 1.5 = 3', () => {
    expect(sq(2, 'piece', 1.5, 'بيض').quantity).toBe(3);
  });
  it('19 eggs are never halved: 2 x 1.25 = 3 (2.5 rounds to 3)', () => {
    expect(sq(2, 'piece', 1.25, 'بيض').quantity).toBe(3);
  });
  it('20 eggs minimum 1', () => {
    expect(sq(2, 'piece', 0.1, 'بيض').quantity).toBe(1);
  });
  it('21 onion pieces may be halved: 1 x 1.5 = 1.5', () => {
    expect(sq(1, 'piece', 1.5, 'بصل').quantity).toBe(1.5);
  });
  it('22 onion 1 x 0.5 keeps minimum 1', () => {
    expect(sq(1, 'piece', 0.5, 'بصل').quantity).toBe(1);
  });
  it('23 garlic cloves are whole: 2 x 1.5 = 3', () => {
    expect(sq(2, 'clove', 1.5).quantity).toBe(3);
  });
  it('24 cans are whole and min 1', () => {
    expect(sq(1, 'can', 3).quantity).toBe(3);
    expect(sq(1, 'can', 0.2).quantity).toBe(1);
  });
  it('25 pinch never scales', () => {
    expect(sq(1, 'pinch', 4)).toEqual({ quantity: 1, unit: 'pinch' });
  });
  it('26 null quantity (to taste) never scales', () => {
    expect(sq(null, null, 4)).toEqual({ quantity: null, unit: null });
  });
  it('27 bunch and handful use halves with a 0.5 minimum', () => {
    expect(sq(1, 'bunch', 1.5).quantity).toBe(1.5);
    expect(sq(1, 'handful', 0.1).quantity).toBe(0.5);
  });
  it('28 floating point noise is cleaned (0.1+0.2 style ratios)', () => {
    expect(sq(3, 'tsp', 1 / 3).quantity).toBe(1);
  });
});

describe('scaleRecipe', () => {
  const base = { ...recipe(), id: 'x', matchStatus: 'fully_matched' } as Recipe;
  it('scales 2 -> 4 servings and updates servings', () => {
    const s = scaleRecipe(base, 4);
    expect(s.servings).toBe(4);
    expect(s.ingredients.find((i) => i.name === 'فراخ')).toMatchObject({ quantity: 600, unit: 'g' });
    expect(s.ingredients.find((i) => i.name === 'رز')).toMatchObject({ quantity: 2, unit: 'cup' });
    expect(s.ingredients.find((i) => i.name === 'بصل')).toMatchObject({ quantity: 2, unit: 'piece' });
    expect(s.ingredients.find((i) => i.name === 'ملح')).toMatchObject({ quantity: null });
  });
  it('does not mutate the original and keeps times and steps', () => {
    const s = scaleRecipe(base, 6);
    expect(base.servings).toBe(2);
    expect(s.totalTimeMinutes).toBe(base.totalTimeMinutes);
    expect(s.steps).toEqual(base.steps);
  });
  it('scaling back down (4 -> 2) restores the original quantities', () => {
    expect(scaleRecipe(scaleRecipe(base, 4), 2).ingredients.map((i) => i.quantity)).toEqual(
      base.ingredients.map((i) => i.quantity),
    );
  });
  it('rejects servings outside 1..12 or non-integers', () => {
    expect(() => scaleRecipe(base, 0)).toThrow();
    expect(() => scaleRecipe(base, 13)).toThrow();
    expect(() => scaleRecipe(base, 2.5)).toThrow();
  });
});

describe('formatQuantity (Egyptian Arabic)', () => {
  it('spec examples', () => {
    expect(formatQuantity(0.5, 'none')).toBe('نص');
    expect(formatQuantity(1.5, 'none')).toBe('1.5'); // no ingredient named: the plain number, never a masculine guess
    expect(formatQuantity(2.5, 'piece')).toBe('2.5');
    expect(formatQuantity(1.25, 'tbsp')).toBe('ملعقة كبيرة وربع');
  });
  it('spoken tablespoon agreement: singular, dual, plural 3-10, singular 11+', () => {
    expect(formatQuantity(1, 'tbsp')).toBe('ملعقة كبيرة');
    expect(formatQuantity(2, 'tbsp')).toBe('ملعقتين كبيرتين');
    expect(formatQuantity(3, 'tbsp')).toBe('3 معالق كبيرة');
    expect(formatQuantity(10, 'tsp')).toBe('10 معالق صغيرة');
    expect(formatQuantity(11, 'tsp')).toBe('11 ملعقة صغيرة');
  });
  it('fractions before and after a whole', () => {
    expect(formatQuantity(0.25, 'cup')).toBe('ربع كوباية');
    expect(formatQuantity(0.5, 'cup')).toBe('نص كوباية');
    expect(formatQuantity(0.75, 'cup')).toBe('تلات ارباع كوباية');
    expect(formatQuantity(1.5, 'cup')).toBe('كوباية ونص');
    expect(formatQuantity(2.5, 'cup')).toBe('كوبايتين ونص');
    expect(formatQuantity(3.25, 'cup')).toBe('3 كوبايات وربع');
  });
  it('weights and volumes use digits with a singular noun; half and quarter kilo in words', () => {
    expect(formatQuantity(250, 'g')).toBe('250 جرام');
    expect(formatQuantity(500, 'ml')).toBe('500 مل');
    expect(formatQuantity(0.5, 'kg')).toBe('نص كيلو');
    expect(formatQuantity(1, 'kg')).toBe('كيلو');
    expect(formatQuantity(1.5, 'kg')).toBe('كيلو ونص');
    expect(formatQuantity(2, 'l')).toBe('2 لتر');
  });
  it('counted nouns', () => {
    expect(formatQuantity(1, 'clove')).toBe('فص');
    expect(formatQuantity(2, 'clove')).toBe('فصين');
    expect(formatQuantity(4, 'clove')).toBe('4 فصوص');
    expect(formatQuantity(1, 'pinch')).toBe('رشة');
    expect(formatQuantity(3, 'can')).toBe('3 علب');
    expect(formatQuantity(2, 'bunch')).toBe('حزمتين');
  });
  it('pieces come in quarters, halves, three quarters and wholes - never ثمن, never a raw decimal', () => {
    // Ibrahim via main 2026-12-07: «ثمن فرخة» and «0.33» are not cookable; the rounding goes UP so nobody is short.
    expect(formatQuantity(0.125, 'piece')).toBe('ربع');
    expect(formatQuantity(0.33, 'none')).toBe('نص');
    expect(formatQuantity(0.375, 'piece')).toBe('نص');
    expect(formatQuantity(1.1, 'piece')).toBe('1.25');
    expect(formatQuantity(0.05, 'piece')).toBe('ربع');
  });
  it('bare counts use spoken numbers up to ten and digits above', () => {
    expect(formatQuantity(3, 'piece')).toBe('3');
    expect(formatQuantity(12, 'piece')).toBe('12');
  });
  it('null or zero quantity is "to taste"', () => {
    expect(formatQuantity(null, null)).toBe(TO_TASTE);
    expect(formatQuantity(0, 'g')).toBe(TO_TASTE);
  });
  it('snaps a scaled amount to a fraction a cook can measure, never a raw decimal', () => {
    expect(formatQuantity(1.3, 'cup')).toBe('كوباية ونص');
    expect(formatQuantity(0.13, 'cup')).toBe('ملعقتين كبيرتين وربع'); // a fifth of a cup is spoons, not 0.13
    expect(formatQuantity(0.1, 'tbsp')).toBe('نص ملعقة صغيرة');
    expect(formatQuantity(0.06, 'cup')).toBe('ملعقة كبيرة'); // a sixteenth of a cup is one spoon
    expect(formatQuantity(0.015, 'cup')).toBe('تلات ارباع ملعقة صغيرة'); // below a spoon it drops to small spoons
    expect(formatQuantity(37, 'g')).toBe('40 جرام'); // grams land on a scale step, and the step rounds UP
  });
});
