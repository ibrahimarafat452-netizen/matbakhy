import { describe, expect, it } from 'vitest';
import { resolveInput } from '../../src/lib/ingredients/taxonomy';

/** QA step 3, typo tolerance: a pick typed one letter off still lands on the ingredient, so it never becomes a custom
 *  name with no dishes behind it. «سمكه» used to fall through to custom and came back 422. */
const id = (s: string): string | undefined => { const r = resolveInput(s, {}); return r.kind === 'catalog' ? r.ingredient.id : undefined; };
describe('typo tolerance', () => {
  it('a trailing ه or ة is the same ingredient', () => { expect(id('سمكه')).toBe('fish'); expect(id('لحمه')).toBe('beef'); expect(id('بيضه')).toBe('eggs'); });
  it('a doubled final letter is the same ingredient', () => { expect(id('فراخخ')).toBe('chicken'); expect(id('بطاطسس')).toBe('potato'); });
  it('a transposition is the same ingredient', () => { expect(id('فخراخ')).toBe('chicken'); });
  it('the common spellings of rice are one ingredient', () => { expect(id('رز')).toBe('rice'); expect(id('أرز')).toBe('rice'); expect(id('ارز')).toBe('rice'); });
  it('a real word is never bent into another ingredient', () => { expect(id('كبده')).toBe('liver'); expect(id('كوسه')).toBe('zucchini'); });
});
