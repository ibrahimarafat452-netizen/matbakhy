import { describe, expect, it } from 'vitest';
import { ingredientAmount, ingredientLine, isByTaste } from '../../src/ui/components/ux2/ingredientLine';
import { stepIngredients } from '../../src/ui/components/ux2/stepIngredients';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the fractions, the counts - is unchanged.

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
  it('a step that calls the ingredient another name still shows its amount (Ibrahim 2026-12-07)', () => {
    // «الفراخ» in the step, «فرخة (أو أوراك)» in the list: the catalog knows they are the same thing
    const out = stepIngredients('هنحط الفراخ في الحلة ونغطيها', [ing('فرخة (أو أوراك)', 0.5, 'piece'), ing('بصلة', 1, 'piece')], 1);
    expect(out).toContain('نص فرخة (أو أوراك)');
    expect(out).not.toContain('واحد بصلة'); // this step never mentions an onion
    expect(stepIngredients('نشوح البصل الأول', [ing('بصلة', 1, 'piece')], 1)).toEqual(['واحدة بصلة']);
    expect(stepIngredients('نضيف الطماطم', [ing('طماطم', 2, 'piece')], 1)).toEqual(['اتنتين طماطم']);
  });
  it('keeps the chips to names only when there is no amount', () => {
    const out = stepIngredients('نضيف الكزبرة', [ing('كزبرة', null, null)], 1);
    expect(out).toEqual(['كزبرة']);
  });
});
