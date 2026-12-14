import { describe, expect, it } from 'vitest';
import { timeLabel, timeLines, waitBadge, activeMinutes, activeShown, prepShown, cookShown, totalLine } from '../../src/ui/components/ux2/cookTime';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the rounding, the fractions, the plurals - is unchanged.

// items 6 and 10: the wait comes from the data. The old text-regex split (timeInfo) and its fixed «راحة ساعة» are gone.
const r = (prep: number, cook: number, steps: { waitMinutes?: number; waitType?: string }[] = [{}]) => ({ prepTimeMinutes: prep, cookTimeMinutes: cook, steps });
describe('time lines from data', () => {
  it('the dish page splits prep and cook, and the card carries their sum (Ibrahim 2026-12-07)', () => {
    expect(timeLines(r(20, 55))).toEqual(['تحضير 20 دقايق', 'طبخ 55 دقايق']);
    expect(totalLine(r(20, 55))).toBe('الإجمالي ساعة وربع');
    expect(activeShown(r(20, 55))).toBe(75);
    expect(waitBadge(r(20, 55))).toBe('');
  });
  it('each part is rounded to five first, so the total is exactly their sum and never a number like 61 or 17', () => {
    const x = r(5, 56); // eg-604 طاجن عدس بالخضار
    expect(timeLines(x)).toEqual(['تحضير 5 دقايق', 'طبخ 55 دقايق']);
    expect(activeShown(x)).toBe(60);
    expect(totalLine(x)).toBe('الإجمالي ساعة');
    expect(activeMinutes(x)).toBe(61); // the data keeps its own number for the quick rule and the tags
    for (const n of [prepShown(x), cookShown(x), activeShown(x)]) expect(n % 5, String(n)).toBe(0);
    expect(prepShown(r(2, 15)) + cookShown(r(2, 15))).toBe(20); // a 17-minute dish reads 20, never 17
  });
  it('a wait adds its own line named by the activity, and the badge', () => {
    const x = r(20, 55, [{ waitMinutes: 60, waitType: 'تتبيل' }, {}]);
    expect(timeLines(x)).toEqual(['تحضير 20 دقايق', 'طبخ 55 دقايق', 'تتبيل ساعة']);
    expect(waitBadge(x)).toBe('+ تتبيل ساعة');
  });
  it('several wait types are each listed with their length', () => {
    const x = r(10, 20, [{ waitMinutes: 30, waitType: 'نقع' }, { waitMinutes: 120, waitType: 'تبريد' }]);
    expect(timeLines(x)).toEqual(['تحضير 10 دقايق', 'طبخ 20 دقايق', 'نقع 30 دقايق', 'تبريد ساعتين']);
    expect(activeMinutes(x)).toBe(30);
  });
  it('a dish with no wait never prints a rest: the old fixed «راحة ساعة» came from the text, not the data', () => {
    for (const x of [r(20, 55), r(20, 90), r(25, 95)]) expect(timeLines(x).join(' ') + waitBadge(x)).not.toMatch(/راحة/);
  });
});

it('one word for the minute: 5 دقايق, 15 دقايق, 20 دقايق - never «15 دقيقة» beside them (Ibrahim via main 2026-12-08)', () => {
  expect(timeLabel(5)).toBe('حوالي 5 دقايق');
  expect(timeLabel(10)).toBe('حوالي 10 دقايق');
  expect(timeLabel(15)).toBe('حوالي 15 دقايق');
  expect(timeLabel(65)).toBe('حوالي ساعة و5 دقايق');
});

it('eleven hours and more say ساعة, not ساعات (af-017 printed «12 ساعات»)', () => {
  expect(timeLabel(720)).toBe('حوالي 12 ساعة');
  expect(timeLabel(600)).toBe('حوالي 10 ساعات');
  expect(timeLabel(660)).toBe('حوالي 11 ساعة');
});
