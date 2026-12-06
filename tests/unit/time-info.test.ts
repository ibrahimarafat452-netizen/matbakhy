import { describe, expect, it } from 'vitest';
import { timeLabel, timeLines, waitBadge, activeMinutes } from '../../src/ui/components/ux2/cookTime';

// items 6 and 10: the wait comes from the data. The old text-regex split (timeInfo) and its fixed «راحة ساعة» are gone.
const r = (prep: number, cook: number, steps: { waitMinutes?: number; waitType?: string }[] = [{}]) => ({ prepTimeMinutes: prep, cookTimeMinutes: cook, steps });
describe('time lines from data', () => {
  it('active only: one line, no badge', () => {
    expect(timeLines(r(20, 55))).toEqual(['طبخ ساعة وربع']);
    expect(waitBadge(r(20, 55))).toBe('');
  });
  it('a wait adds its own line named by the activity, and the badge', () => {
    const x = r(20, 55, [{ waitMinutes: 60, waitType: 'تتبيل' }, {}]);
    expect(timeLines(x)).toEqual(['طبخ ساعة وربع', 'تتبيل ساعة']);
    expect(waitBadge(x)).toBe('+ تتبيل ساعة');
  });
  it('several wait types are each listed with their length', () => {
    const x = r(10, 20, [{ waitMinutes: 30, waitType: 'نقع' }, { waitMinutes: 120, waitType: 'تبريد' }]);
    expect(timeLines(x)).toEqual(['طبخ ٣٠ دقيقة', 'نقع ٣٠ دقيقة', 'تبريد ساعتين']);
    expect(activeMinutes(x)).toBe(30);
  });
  it('a dish with no wait never prints a rest: the old fixed «راحة ساعة» came from the text, not the data', () => {
    for (const x of [r(20, 55), r(20, 90), r(25, 95)]) expect(timeLines(x).join(' ') + waitBadge(x)).not.toMatch(/راحة/);
  });
});

it('Egyptian minute words: 5 دقايق, 10 دقايق, 15 دقيقة; hours keep the same rule (QA 3 item 3)', () => {
  expect(timeLabel(5)).toBe('حوالي ٥ دقايق');
  expect(timeLabel(10)).toBe('حوالي ١٠ دقايق');
  expect(timeLabel(15)).toBe('حوالي ١٥ دقيقة');
  expect(timeLabel(65)).toBe('حوالي ساعة و٥ دقايق');
});

it('eleven hours and more say ساعة, not ساعات (af-017 printed «١٢ ساعات»)', () => {
  expect(timeLabel(720)).toBe('حوالي ١٢ ساعة');
  expect(timeLabel(600)).toBe('حوالي ١٠ ساعات');
  expect(timeLabel(660)).toBe('حوالي ١١ ساعة');
});
