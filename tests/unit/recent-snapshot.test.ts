import { describe, expect, it } from 'vitest';
import { fridgeKey, pushRecent, readRecent, readRecentSnapshot, refreshRecentSnapshot } from '../../src/ui/hooks/recentDishes';

/** main 2026-12-08 (QA: 11 of 13 reloads identical, 2 moved): the request's recent list is frozen per fridge, so the
 *  same ingredients and meal always send the same body - and a reload (which is also a first mount) does not re-freeze
 *  the list it has just grown. */
describe('the recent list a request carries', () => {
  it('is frozen for one fridge and follows a different one', () => {
    const a = fridgeKey([{ id: 'bean' }, { id: 'egg' }], 'breakfast');
    const b = fridgeKey([{ id: 'bean' }, { id: 'egg' }], 'lunch');
    pushRecent(['بيض بالبسطرمة']);
    refreshRecentSnapshot(a);
    expect(readRecentSnapshot(a)).toEqual(['بيض بالبسطرمة']);
    // a generation happens: the served dish joins the live list
    pushRecent(['عيش بلدي']);
    // the frozen list does not move, so the reload sends the same body
    expect(readRecentSnapshot(a)).toEqual(['بيض بالبسطرمة']);
    // a remount with the same key is a no-op, even though the live list grew
    refreshRecentSnapshot(a);
    expect(readRecentSnapshot(a)).toEqual(['بيض بالبسطرمة']);
    // another fridge (here: another meal) gets the live list
    expect(readRecentSnapshot(b)).toEqual(['بيض بالبسطرمة', 'عيش بلدي']);
    refreshRecentSnapshot(b);
    expect(readRecentSnapshot(b)).toEqual(['بيض بالبسطرمة', 'عيش بلدي']);
  });

  it('re-freezes on demand, which is what a finished cook does', () => {
    const k = fridgeKey([{ id: 'chicken' }], 'dinner');
    refreshRecentSnapshot(k, true);
    pushRecent(['شاورما فراخ']);
    expect(readRecentSnapshot(k)).not.toContain('شاورما فراخ');
    refreshRecentSnapshot(k, true);
    expect(readRecentSnapshot(k)).toContain('شاورما فراخ');
    expect(readRecent()).toContain('شاورما فراخ');
  });
});
