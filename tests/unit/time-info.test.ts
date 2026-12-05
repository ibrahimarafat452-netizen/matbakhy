import { describe, expect, it } from 'vitest';
import { timeInfo } from '../../src/ui/components/ux2/cookTime';

const steps = (...t: string[]) => t.map((instruction) => ({ instruction }));
describe('timeInfo rest split', () => {
  it('rest longer than the total: cooking time + the rest on top', () => {
    expect(timeInfo({ totalTimeMinutes: 45, steps: steps('وسيبها في التلاجة ساعتين على الأقل') })).toBe('حوالي ٤٥ دقيقة + راحة ساعتين');
  });
  it('rest inside the total keeps the old split', () => {
    expect(timeInfo({ totalTimeMinutes: 200, steps: steps('سيبها في التلاجة ساعتين') })).toBe('طبخ ساعة و٢٠ دقيقة + راحة ساعتين');
  });
  it('no rest step and zero total stay plain/empty', () => {
    expect(timeInfo({ totalTimeMinutes: 30, steps: steps('قلّب') })).toBe('حوالي ٣٠ دقيقة');
    expect(timeInfo({ totalTimeMinutes: 0, steps: steps('قلّب') })).toBe('');
  });
});

it('Egyptian minute words: 5 دقايق, 10 دقايق, 15 دقيقة; hours keep the same rule (QA 3 item 3)', () => {
  expect(timeInfo({ totalTimeMinutes: 5, steps: steps('قلّب') })).toBe('حوالي ٥ دقايق');
  expect(timeInfo({ totalTimeMinutes: 10, steps: steps('قلّب') })).toBe('حوالي ١٠ دقايق');
  expect(timeInfo({ totalTimeMinutes: 15, steps: steps('قلّب') })).toBe('حوالي ١٥ دقيقة');
  expect(timeInfo({ totalTimeMinutes: 65, steps: steps('قلّب') })).toBe('حوالي ساعة و٥ دقايق');
});
