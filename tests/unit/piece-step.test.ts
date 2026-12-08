import { describe, expect, it } from 'vitest';
import { formatQuantity, pieceStep } from '../../src/lib/recipe-engine/format';
import { ingredientAmount, ingredientLine } from '../../src/ui/components/ux2/ingredientLine';

/** Ibrahim via main 2026-12-07: how finely a thing counted by the piece may be cut depends on the thing itself.
 *  Vegetables and fruit are bought in halves («ربع بصلة» is not a quantity anyone buys), eggs are whole, and a bird or
 *  a cut of meat may be a quarter - «ربع فرخة» makes sense, «ثمن» does not. The rounding always goes UP. */
describe('pieceStep', () => {
  it('vegetables and fruit are counted in halves', () => {
    for (const n of ['بصلة', 'طماطم', 'بطاطس', 'ليمون', 'فلفل', 'كوسة', 'جزرة', 'باذنجان', 'خيار']) {
      expect(pieceStep(n), n).toBe(0.5);
    }
  });
  it('eggs are whole', () => {
    expect(pieceStep('بيض')).toBe(1);
    expect(pieceStep('بيضة')).toBe(1);
  });
  it('a bird or a cut of meat may be a quarter', () => {
    for (const n of ['فرخة', 'فراخ', 'لحمة', 'دجاج', 'كبدة فراخ']) expect(pieceStep(n), n).toBe(0.25);
  });
  it('anything the catalog cannot place keeps the quarter', () => {
    expect(pieceStep(undefined)).toBe(0.25);
    expect(pieceStep('حاجة غريبة خالص')).toBe(0.25);
  });
});

describe('a counted amount is cut as finely as its own kind allows', () => {
  it('three and three quarters of an onion is four onions, never «تلاتة وتلات ارباع»', () => {
    expect(formatQuantity(3.75, 'piece', 'بصلة')).toBe('أربعة');
    expect(formatQuantity(3.75, 'piece', 'طماطم')).toBe('أربعة');
  });
  it('eggs land on whole eggs', () => {
    expect(formatQuantity(2.5, 'piece', 'بيض')).toBe('تلاتة');
    expect(formatQuantity(0.4, 'piece', 'بيض')).toBe('واحد');
  });
  it('a chicken may be a quarter, and never an eighth', () => {
    expect(formatQuantity(0.125, 'piece', 'فرخة')).toBe('ربع');
    expect(formatQuantity(0.5, 'piece', 'فرخة')).toBe('نص');
  });
  it('the ingredient line uses the name it has', () => {
    expect(ingredientLine({ name: 'بصل', quantity: 1.9, unit: 'piece' }, 1)).toBe('اتنين بصل'); // spoken counts up to ten
    expect(ingredientLine({ name: 'بيض', quantity: 2.2, unit: 'piece' }, 1)).toBe('تلاتة بيض');
    expect(ingredientLine({ name: 'فراخ', quantity: 0.3, unit: 'piece' }, 1)).toBe('نص فراخ');
  });
});

/** Ibrahim via main 2026-12-08: in the amount column of a table whose next column already names the ingredient, a
 *  counted thing reads as the plain number - «١٫٧٥» beside «فرخة مقطعة», never «واحد وتلات ارباع فرخة». */
describe('the amount column of a table shows a counted amount as its number', () => {
  it('a chicken at seven servings is ١٫٧٥, not words', () => {
    expect(ingredientAmount({ name: 'فرخة مقطعة', quantity: 1, unit: 'piece' }, 1.75, true)).toBe('١٫٧٥');
  });
  it('five and a half stays ٥٫٥', () => {
    expect(ingredientAmount({ name: 'فرخة', quantity: 1, unit: 'piece' }, 5.5, true)).toBe('٥٫٥');
  });
  it('whole counts are digits too, and an onion keeps its half-step', () => {
    expect(ingredientAmount({ name: 'بصل', quantity: 1, unit: 'piece' }, 2, true)).toBe('٢');
    expect(ingredientAmount({ name: 'بصل', quantity: 1, unit: 'piece' }, 1.2, true)).toBe('١٫٥');
  });
  it('measured amounts are untouched: grams, spoons and kilos read exactly as before', () => {
    expect(ingredientAmount({ name: 'لحمة', quantity: 800, unit: 'g' }, 8 / 6, true)).toBe('١٠٧٥ جرام');
    expect(ingredientAmount({ name: 'زيت', quantity: 2, unit: 'tbsp' }, 1, true)).toBe('ملعقتين كبيرتين');
    expect(ingredientAmount({ name: 'بطاطس', quantity: 1, unit: 'kg' }, 1.5, true)).toBe('كيلو ونص');
  });
  it('inline prose keeps the spoken words', () => {
    expect(ingredientLine({ name: 'فرخة مقطعة', quantity: 1, unit: 'piece' }, 1.75)).toBe('واحد وتلات ارباع فرخة مقطعة');
  });
});
