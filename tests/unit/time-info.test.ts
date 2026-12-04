import { describe, expect, it } from 'vitest';
import { timeInfo } from '../../src/ui/components/ux2/cookTime';

const steps = (...t: string[]) => t.map((instruction) => ({ instruction }));
describe('timeInfo rest split', () => {
  it('rest longer than the total: cooking time + the rest on top', () => {
    expect(timeInfo({ totalTimeMinutes: 45, steps: steps('وسيبها في التلاجة ساعتين على الأقل') })).toBe('حوالي 45 دقيقة + راحة ساعتين');
  });
  it('rest inside the total keeps the old split', () => {
    expect(timeInfo({ totalTimeMinutes: 200, steps: steps('سيبها في التلاجة ساعتين') })).toBe('طبخ ساعة و20 دقيقة + راحة ساعتين');
  });
  it('no rest step and zero total stay plain/empty', () => {
    expect(timeInfo({ totalTimeMinutes: 30, steps: steps('قلّب') })).toBe('حوالي 30 دقيقة');
    expect(timeInfo({ totalTimeMinutes: 0, steps: steps('قلّب') })).toBe('');
  });
});
