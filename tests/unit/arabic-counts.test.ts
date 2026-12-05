import { describe, expect, it } from 'vitest';
import { S } from '../../src/ui/strings/ar';

/** LOW 5 (2026-12-05): the fridge's category head said «5 صنف», which is not how Arabic counts 3 to 10. */
describe('Arabic counts read the way a cook would say them', () => {
  it('says صنف واحد / صنفين for one and two', () => {
    expect(S.fridge.catCount(1)).toBe('صنف واحد');
    expect(S.fridge.catCount(2)).toBe('صنفين');
  });
  it('uses أصناف from three to ten', () => {
    expect(S.fridge.catCount(3)).toBe('3 أصناف');
    expect(S.fridge.catCount(5)).toBe('5 أصناف');
    expect(S.fridge.catCount(10)).toBe('10 أصناف');
  });
  it('goes back to صنف above ten', () => {
    expect(S.fridge.catCount(11)).toBe('11 صنف');
    expect(S.fridge.catCount(24)).toBe('24 صنف');
  });
});
