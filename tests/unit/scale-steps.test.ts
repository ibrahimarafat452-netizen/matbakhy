import { describe, expect, it } from 'vitest';
import { scaleStepText, scaleIngredientText } from '@/lib/recipe-engine/scaleQty';
describe('scaleStepText', () => {
  it('doubles measured amounts inside steps', () => {
    expect(scaleStepText('شوح البصل في 4 معالق من الزيت لحد ما يلينوا.', 2)).toContain('8 معالق من الزيت');
  });
  it('keeps times and unknown words', () => {
    const t = 'قلب دقيقتين وسيبها ساعة كاملة بمقدار صباعين';
    expect(scaleStepText(t, 2)).toBe(t);
  });
  it('fractions and duals', () => {
    expect(scaleStepText('ضيف نص كوب مية', 2)).toContain('1 كوب');
    expect(scaleStepText('ضيف معلقتين دقيق', 2)).toContain('4 معالق');
  });
  it('bare countable ingredient', () => { expect(scaleIngredientText('بصلة', 2)).toBe('بصلتين'); expect(scaleIngredientText('ملح', 2)).toBe('ملح'); });
});
