import { describe, expect, it } from 'vitest';
import tips from '../../src/ui/components/dailyTip/tips.json';
import { dayOfYear, tipForDate } from '../../src/ui/components/dailyTip/DailyTipCard';

describe('daily tip', () => {
  it('has the 32 reviewed tips with labels', () => {
    expect(tips).toHaveLength(32);
    expect(tips.every((t) => t.label && t.text)).toBe(true);
  });
  it('is the same all day and rotates by day of year', () => {
    const a = new Date(2026, 11, 2, 0, 5), b = new Date(2026, 11, 2, 23, 50);
    expect(tipForDate(a).id).toBe(tipForDate(b).id);
    expect(dayOfYear(new Date(2026, 11, 2))).toBe(336);
    expect(tipForDate(new Date(2026, 11, 3)).id).not.toBe(tipForDate(a).id);
  });
});
