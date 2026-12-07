import { describe, expect, it } from 'vitest';
import { formatQuantity, pieceStep } from '../../src/lib/recipe-engine/format';
import { ingredientLine } from '../../src/ui/components/ux2/ingredientLine';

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
