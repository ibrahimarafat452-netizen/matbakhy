import { describe, expect, it } from 'vitest';
import { cuesFor, CURIOSITY, dayIndex, pickCue, TITLES } from '../../src/lib/reminderCopy';
import type { Meal } from '../../src/lib/reminder';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the rounding, the fractions, the plurals - is unchanged.

describe('meal-time cue copy', () => {
  const meals: Meal[] = ['breakfast', 'lunch', 'dinner'];

  it('gives three variants per meal, each in the app voice', () => {
    for (const m of meals) {
      const cues = cuesFor(m);
      expect(cues).toHaveLength(3);
      for (const c of cues) {
        expect(c.title).toBe(TITLES[m]);
        expect(c.body.length).toBeGreaterThan(10);
      }
      expect(new Set(cues.map((c) => c.body)).size).toBe(3); // no repeated line
      const all = JSON.stringify(cues);
      expect(/[0-90-9]/.test(all)).toBe(false); // no counters
      for (const bad of ['العداد', 'الفار', 'الفأر']) expect(all.includes(bad), bad).toBe(false);
    }
  });

  it('never names a dish or an ingredient: curiosity only', () => {
    for (const m of meals) {
      const all = CURIOSITY[m].join(' ');
      // no dish names and no pantry words: the line must stay true for a nearly empty fridge
      for (const word of ['كشري', 'ملوخية', 'بيض', 'فراخ', 'لحمة', 'رز', 'طماطم', 'عندك', 'تلاجتك']) {
        expect(all.includes(word), `${m}: ${word}`).toBe(false);
      }
    }
  });

  it('picks one cue per day, stable inside the day', () => {
    const cues = cuesFor('dinner');
    expect(pickCue(cues, '2026-12-03')).toEqual(pickCue(cues, '2026-12-03'));
    expect(dayIndex('2026-12-03', 3)).toBeGreaterThanOrEqual(0);
    expect(dayIndex('2026-12-03', 3)).toBeLessThan(3);
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
    expect(new Set(days.map((d) => pickCue(cues, d)!.body)).size).toBeGreaterThan(1); // it is not the same line forever
    expect(pickCue([], '2026-12-03')).toBeNull();
  });

});
