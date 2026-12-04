// Zero tolerance on haram terms (owner rule: nothing haram, not one word).
// The deny list must catch every form a cook or a model can write, in Arabic and Latin, with Arabic prefixes,
// and it must never fire on innocent words that share letters (كبيرة / خميرة).
import { describe, expect, it } from 'vitest';
import { haramHit } from '../../functions/_lib/enrich';
import { sanitizeRequest } from '../../functions/_lib/sanitize';

const HIT = [
  'خنزير', 'لحم خنزير', 'شحم الخنزير', 'جامبون', 'بالجامبون', 'كاربونارا بالجامبون', 'تشوريزو', 'سلامي', 'ببروني',
  'بيبروني', 'بانسيتا', 'بروشوتو', 'لارد', 'بيكون', 'لحم مقدد', 'جيلاتين خنزير',
  'نبيذ', 'خمر', 'خمور', 'بيرة', 'بيره', 'ويسكي', 'ويسكى', 'فودكا', 'كحول', 'كحولية', 'مسكر', 'مسكرة', 'روم', 'ساكي',
  'براندي', 'كونياك', 'شمبانيا', 'ليكيور', 'سيدر', 'تيكيلا',
  'pork', 'bacon', 'ham', 'jamon', 'jambon', 'lard', 'pancetta', 'prosciutto', 'salami', 'pepperoni', 'chorizo',
  'gelatin', 'wine', 'beer', 'lager', 'stout', 'cider', 'vodka', 'whiskey', 'rum', 'brandy', 'sake', 'tequila', 'soju',
];

const CLEAN = ['كبيرة', 'خميرة', 'كحكة', 'كحك مقلي بالسكر', 'فراخ', 'أرز بالصلصة', 'بسطرمة', 'حلويات', 'بيتزا مارجريتا', 'شاورما فراخ', 'hamsi', 'salad'];

describe('halal deny list', () => {
  it.each(HIT)('flags %s', (t) => { expect(haramHit(t), t).toBe(true); });
  it.each(CLEAN)('does not flag %s', (t) => { expect(haramHit(t), t).toBe(false); });
  it('catches a term inside a sentence', () => {
    expect(haramHit('ضيف شوية نبيذ أحمر للصوص')).toBe(true);
    expect(haramHit('صوص بالكريمة والببروني')).toBe(true);
    expect(haramHit('صوص بالكريمة')).toBe(false);
  });
});

describe('a typed-in ingredient that names a haram product never reaches a provider', () => {
  const base = {
    ingredients: [{ name: 'فراخ' }, { name: 'خنزير' }, { name: 'بيرة' }, { name: 'بصل' }],
    pantryIngredients: ['ملح'],
    excludedRecipeNames: [],
  };
  it('drops only the haram names, keeps the rest in order', () => {
    const out = sanitizeRequest(base as never) as unknown as { ingredients: { name: string }[] };
    expect(out.ingredients.map((i) => i.name)).toEqual(['فراخ', 'بصل']);
  });
  it('keeps innocent names that share letters', () => {
    const out = sanitizeRequest({ ...base, ingredients: [{ name: 'كبيرة' }, { name: 'خميرة' }] } as never) as unknown as { ingredients: { name: string }[] };
    expect(out.ingredients.map((i) => i.name)).toEqual(['كبيرة', 'خميرة']);
  });
});
