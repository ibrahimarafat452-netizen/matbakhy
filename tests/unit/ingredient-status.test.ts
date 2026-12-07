import { describe, expect, it } from 'vitest';
import { isMissing } from '../../src/ui/components/ux2/ingredientStatus';

const pan = new Set(['salt', 'oil', 'water']);

describe('what the cook screen calls missing (Ibrahim via main 2026-12-07 9:10pm)', () => {
  it('a staple is never missing; a bought ingredient is missing until it is picked', () => {
    expect(isMissing('ملح', new Set(['chicken']), pan)).toBe(false);
    expect(isMissing('بصل', new Set(['chicken']), pan)).toBe(true);
    expect(isMissing('بصل', new Set(['onion']), pan)).toBe(false);
  });
  it('the library name «فرخة (أو أوراك)» meets the catalog chicken', () => {
    expect(isMissing('فرخة (أو أوراك)', new Set(['chicken']), pan)).toBe(false);
    expect(isMissing('فرخة (أو أوراك)', new Set(), pan)).toBe(true);
  });
  it('an ingredient the catalog does not know is missing, never a staple', () => {
    expect(isMissing('حاجة غريبة خالص', new Set(), pan)).toBe(true);
  });
});
