import { describe, expect, it } from 'vitest';
import { S } from '../../src/ui/strings/ar';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the plurals, the counts - is unchanged.

/** LOW 5 (2026-12-05): the fridge's category head said «5 صنف», which is not how Arabic counts 3 to 10. */
describe('Arabic counts read the way a cook would say them', () => {
  it('says مكون واحد / مكونين for one and two', () => {
    expect(S.fridge.catCount(1)).toBe('مكون واحد');
    expect(S.fridge.catCount(2)).toBe('مكونين');
  });
  it('uses مكونات from three to ten', () => {
    expect(S.fridge.catCount(3)).toBe('3 مكونات');
    expect(S.fridge.catCount(5)).toBe('5 مكونات');
    expect(S.fridge.catCount(10)).toBe('10 مكونات');
  });
  it('goes back to مكون above ten', () => {
    expect(S.fridge.catCount(11)).toBe('11 مكون');
    expect(S.fridge.catCount(24)).toBe('24 مكون');
  });
});
