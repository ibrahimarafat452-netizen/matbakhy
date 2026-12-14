import { describe, expect, it } from 'vitest';
import { S } from '../../src/ui/strings/ar';

/** LOW 5 (2026-12-05): the fridge's category head said «5 صنف», which is not how Arabic counts 3 to 10. */
describe('Arabic counts read the way a cook would say them', () => {
  it('says مكون واحد / مكونين for one and two', () => {
    expect(S.fridge.catCount(1)).toBe('مكون واحد');
    expect(S.fridge.catCount(2)).toBe('مكونين');
  });
  it('uses مكونات from three to ten', () => {
    expect(S.fridge.catCount(3)).toBe('٣ مكونات');
    expect(S.fridge.catCount(5)).toBe('٥ مكونات');
    expect(S.fridge.catCount(10)).toBe('١٠ مكونات');
  });
  it('goes back to مكون above ten', () => {
    expect(S.fridge.catCount(11)).toBe('١١ مكون');
    expect(S.fridge.catCount(24)).toBe('٢٤ مكون');
  });
});
