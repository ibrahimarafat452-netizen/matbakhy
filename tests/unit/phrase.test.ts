import { describe, expect, it } from 'vitest';
import { resolveIngredientId } from '../../src/lib/ingredients/phrase';

/** Recipe lines carry quantities and preparation words; the catalog carries bare names. */
describe('resolveIngredientId', () => {
  const cases: Array<[string, string]> = [
    ['نص كيلو لحمة مفرومة', 'beef'],
    ['بصلة صغيرة مبشورة ومعصورة من ميتها', 'onion'],
    ['2 فص ثوم مفروم', 'garlic'],
    ['علبة طماطم مطحونة (400 جرام)', 'tomato'],
    ['نص كوب كزبرة خضرا مفرومة', 'fresh_coriander'],
    ['معلقة صغيرة كمون مطحون', 'cumin'],
    ['سمكة بلطي متوسطة', 'tilapia'],
    ['3 بيضات', 'eggs'],
    ['2 معلقة كبيرة زيت زيتون', 'olive_oil'],
  ];
  for (const [line, id] of cases) it(`${line} -> ${id}`, () => expect(resolveIngredientId(line)).toBe(id));
  it('returns null for a line that names nothing in the catalog', () => {
    expect(resolveIngredientId('أسياخ خشبية')).toBeNull();
    expect(resolveIngredientId('')).toBeNull();
  });
  it('prefers the longer, more specific name', () => {
    expect(resolveIngredientId('كوب زيت زيتون')).toBe('olive_oil');
    expect(resolveIngredientId('كوب زيت للقلي')).toBe('oil');
  });
});
