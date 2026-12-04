import { describe, expect, it } from 'vitest';
import { ingredientAmount, ingredientLine, isByTaste } from '../../src/ui/components/ux2/ingredientLine';
import { stepIngredients } from '../../src/ui/components/ux2/stepIngredients';

/** The amounts the user reads. The library stores them in quantity/unit (never inside the name), so these
 *  tests pin the scaled text for the two dishes QA checked: rice and chicken, at 2, 4 and 8 servings. */

const ing = (name: string, quantity: number | null, unit: string | null) => ({ name, quantity, unit });

describe('ingredientLine', () => {
  it('scales rice from a 4-serving base to 2, 4 and 8', () => {
    const rice = ing('أرز', 2, 'cup'); // 2 cups for 4
    expect(ingredientLine(rice, 2 / 4)).toBe('كوباية أرز');
    expect(ingredientLine(rice, 1)).toBe('كوبايتين أرز');
    expect(ingredientLine(rice, 2)).toBe('4 كوبايات أرز');
  });
  it('scales chicken from a 4-serving base to 2, 4 and 8', () => {
    const chicken = ing('فراخ', 1, 'kg');
    expect(ingredientLine(chicken, 0.5)).toBe('نص كيلو فراخ');
    expect(ingredientLine(chicken, 1)).toBe('كيلو فراخ');
    expect(ingredientLine(chicken, 2)).toBe('2 كيلو فراخ');
  });
  it('uses spoken fractions for small counts and plain numbers for grams', () => {
    expect(ingredientLine(ing('ثوم مفروم', 2, 'clove'), 0.5)).toBe('فص ثوم مفروم');
    expect(ingredientLine(ing('لحمة مفرومة', 500, 'g'), 0.5)).toBe('250 جرام لحمة مفرومة');
  });
  it('reads «حسب الذوق» for salt and pepper with no number, and never invents one', () => {
    expect(ingredientLine(ing('ملح', null, null))).toBe('حسب الذوق ملح');
    expect(isByTaste('فلفل أسود', null)).toBe(true);
    expect(isByTaste('ملح', 1)).toBe(false);
  });
  it('never renders an empty amount for a row that has one', () => {
    expect(ingredientAmount(ing('أرز', 2, 'cup'), 2)).toBe('4 كوبايات');
    expect(ingredientAmount(ing('ملح', null, null))).toBe('حسب الذوق');
    expect(ingredientAmount(ing('كزبرة', null, null))).toBe('');
  });
});

describe('stepIngredients', () => {
  const ingredients = [ing('أرز', 2, 'cup'), ing('فراخ', 1, 'kg'), ing('ملح', null, null)];
  it('shows the scaled amount in the step chips, not a bare name', () => {
    const out = stepIngredients('هنحط الأرز مع الفراخ والملح', ingredients, 2);
    expect(out).toContain('4 كوبايات أرز');
    expect(out).toContain('2 كيلو فراخ');
    expect(out).toContain('حسب الذوق ملح');
  });
  it('keeps the chips to names only when there is no amount', () => {
    const out = stepIngredients('نضيف الكزبرة', [ing('كزبرة', null, null)], 1);
    expect(out).toEqual(['كزبرة']);
  });
});
