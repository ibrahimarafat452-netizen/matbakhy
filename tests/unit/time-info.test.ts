import { describe, expect, it } from 'vitest';
import { timeLabel, timeLines, waitBadge, activeMinutes, activeShown, prepShown, cookShown, totalLine } from '../../src/ui/components/ux2/cookTime';

// items 6 and 10: the wait comes from the data. The old text-regex split (timeInfo) and its fixed «راحة ساعة» are gone.
const r = (prep: number, cook: number, steps: { waitMinutes?: number; waitType?: string }[] = [{}]) => ({ prepTimeMinutes: prep, cookTimeMinutes: cook, steps });
// Ibrahim via main 2026-12-15: a card must never print «٠ دقيقة». A dish served without times has to round to zero here,
// which is the number the card now refuses to show, so the line is left out instead of reading as a broken card.
describe('a dish with no times', () => {
  it('reads as zero on the card, so no time line is drawn', () => {
    expect(Math.round(activeShown({ steps: [] }))).toBe(0);
    expect(Math.round(activeShown({ prepTimeMinutes: 0, cookTimeMinutes: 0, steps: [] }))).toBe(0);
    expect(Math.round(activeShown({ prepTimeMinutes: -5, cookTimeMinutes: 0, steps: [] }))).toBe(0);
  });
});

describe('time lines from data', () => {
  it('the dish page splits prep and cook, and the card carries their sum (Ibrahim 2026-12-07)', () => {
    expect(timeLines(r(20, 55))).toEqual(['تحضير ٢٠ دقايق', 'طبخ ٥٥ دقايق']);
    expect(totalLine(r(20, 55))).toBe('الإجمالي ساعة وربع');
    expect(activeShown(r(20, 55))).toBe(75);
    expect(waitBadge(r(20, 55))).toBe('');
  });
  it('each part is rounded to five first, so the total is exactly their sum and never a number like ٦١ or ١٧', () => {
    const x = r(5, 56); // eg-604 طاجن عدس بالخضار
    expect(timeLines(x)).toEqual(['تحضير ٥ دقايق', 'طبخ ٥٥ دقايق']);
    expect(activeShown(x)).toBe(60);
    expect(totalLine(x)).toBe('الإجمالي ساعة');
    expect(activeMinutes(x)).toBe(61); // the data keeps its own number for the quick rule and the tags
    for (const n of [prepShown(x), cookShown(x), activeShown(x)]) expect(n % 5, String(n)).toBe(0);
    expect(prepShown(r(2, 15)) + cookShown(r(2, 15))).toBe(20); // a 17-minute dish reads 20, never ١٧
  });
  it('a wait adds its own line named by the activity, and the badge', () => {
    const x = r(20, 55, [{ waitMinutes: 60, waitType: 'تتبيل' }, {}]);
    expect(timeLines(x)).toEqual(['تحضير ٢٠ دقايق', 'طبخ ٥٥ دقايق', 'تتبيل ساعة']);
    expect(waitBadge(x)).toBe('+ تتبيل ساعة');
  });
  it('several wait types are each listed with their length', () => {
    const x = r(10, 20, [{ waitMinutes: 30, waitType: 'نقع' }, { waitMinutes: 120, waitType: 'تبريد' }]);
    expect(timeLines(x)).toEqual(['تحضير ١٠ دقايق', 'طبخ ٢٠ دقايق', 'نقع ٣٠ دقايق', 'تبريد ساعتين']);
    expect(activeMinutes(x)).toBe(30);
  });
  it('a dish with no wait never prints a rest: the old fixed «راحة ساعة» came from the text, not the data', () => {
    for (const x of [r(20, 55), r(20, 90), r(25, 95)]) expect(timeLines(x).join(' ') + waitBadge(x)).not.toMatch(/راحة/);
  });
});

it('one word for the minute: ٥ دقايق, ١٥ دقايق, ٢٠ دقايق - never «١٥ دقيقة» beside them (Ibrahim via main 2026-12-08)', () => {
  expect(timeLabel(5)).toBe('حوالي ٥ دقايق');
  expect(timeLabel(10)).toBe('حوالي ١٠ دقايق');
  expect(timeLabel(15)).toBe('حوالي ١٥ دقايق');
  expect(timeLabel(65)).toBe('حوالي ساعة و٥ دقايق');
});

it('eleven hours and more say ساعة, not ساعات (af-017 printed «١٢ ساعات»)', () => {
  expect(timeLabel(720)).toBe('حوالي ١٢ ساعة');
  expect(timeLabel(600)).toBe('حوالي ١٠ ساعات');
  expect(timeLabel(660)).toBe('حوالي ١١ ساعة');
});
