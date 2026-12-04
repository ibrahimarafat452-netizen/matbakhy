import { describe, expect, it } from 'vitest';
import { cairoNow, DEFAULT_REMINDER, dueMeal, dueMinutes, lastDayKey, MEAL_TIMES, MEALS, quietPick } from '../../src/lib/reminder';
import { U } from '../../src/ui/components/ux2/copy';

describe('meal-time reminder', () => {
  it('reads a wall-clock time and rejects junk', () => {
    expect([dueMinutes('08:00'), dueMinutes('20:30'), dueMinutes(' 7:05 '), dueMinutes('23:59')]).toEqual([480, 1230, 425, 1439]);
    expect([dueMinutes('24:00'), dueMinutes('12:60'), dueMinutes(''), dueMinutes('8'), dueMinutes('abc')]).toEqual([null, null, null, null, null]);
  });

  it('fires each meal on its own time, once per meal per day', () => {
    const base = { enabled: true, times: { ...MEAL_TIMES }, today: '2026-12-03', lastDays: {} as Partial<Record<'breakfast' | 'lunch' | 'dinner', string | null>> };
    expect(dueMeal({ ...base, nowMin: 7 * 60 + 59 })).toBeNull(); // before the first meal
    expect(dueMeal({ ...base, nowMin: 8 * 60 })).toBe('breakfast'); // exactly on time
    expect(dueMeal({ ...base, nowMin: 14 * 60 })).toBe('lunch'); // a different meal, its own fire
    expect(dueMeal({ ...base, nowMin: 20 * 60 + 180 })).toBe('dinner'); // still inside the window
    expect(dueMeal({ ...base, nowMin: 20 * 60 + 181 })).toBeNull(); // too late to be about dinner
    // فطار firing does not suppress غدا, and each meal remembers its own day
    expect(dueMeal({ ...base, nowMin: 14 * 60, lastDays: { breakfast: '2026-12-03' } })).toBe('lunch');
    expect(dueMeal({ ...base, nowMin: 14 * 60, lastDays: { lunch: '2026-12-03' } })).toBeNull();
    expect(dueMeal({ ...base, nowMin: 14 * 60, lastDays: { lunch: '2026-12-02' } })).toBe('lunch'); // yesterday does not block today
    expect(dueMeal({ ...base, enabled: false, nowMin: 14 * 60 })).toBeNull(); // opt-in only
    expect(dueMeal({ ...base, times: { ...MEAL_TIMES, lunch: 'nope' }, nowMin: 14 * 60 })).toBeNull(); // junk time is skipped
    expect(MEALS.map(lastDayKey)).toEqual(['reminder:lastDay:breakfast', 'reminder:lastDay:lunch', 'reminder:lastDay:dinner']);
  });

  it('is off by default and defaults to a real meal time', () => {
    expect(DEFAULT_REMINDER.enabled).toBe(false);
    expect(MEALS.map((m) => DEFAULT_REMINDER.times[m])).toEqual(MEALS.map((m) => MEAL_TIMES[m]));
    expect(Object.values(MEAL_TIMES).every((t) => dueMinutes(t) !== null)).toBe(true);
  });

  it('reads the day and the minute in Egypt, not on the device clock', () => {
    expect(cairoNow(new Date('2026-12-03T06:00:00Z'))).toEqual({ day: '2026-12-03', minutes: 8 * 60 });
    expect(cairoNow(new Date('2026-12-03T21:30:00Z'))).toEqual({ day: '2026-12-03', minutes: 23 * 60 + 30 });
    expect(cairoNow(new Date('2026-12-03T22:10:00Z'))).toEqual({ day: '2026-12-04', minutes: 10 }); // past midnight in Cairo
  });

  it('refuses a pick inside quiet hours instead of storing a time that can never fire', () => {
    expect([quietPick('23:00'), quietPick('02:30'), quietPick('05:59')]).toEqual([true, true, true]);
    expect([quietPick('06:00'), quietPick('22:59'), quietPick('08:00'), quietPick('nope'), quietPick('')]).toEqual([false, false, false, false, false]);
  });

  it('the copy carries no counters and no forbidden words', () => {
    const all = JSON.stringify(U.reminder);
    expect(/[0-9٠-٩]/.test(all)).toBe(false); // no numbers: a cue, not a counter
    for (const bad of ['العداد', 'الفار', 'الفأر']) expect(all.includes(bad), bad).toBe(false);
    expect(all.includes('الآيفون')).toBe(true); // the iOS caveat is in the copy, not implied
  });
});
