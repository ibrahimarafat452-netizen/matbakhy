// Ibrahim via main 2026-12-08 (rule 4 of the dinner order): after 8 PM Cairo the fastest dish comes first.
import { describe, expect, it } from 'vitest';
import { fastHour } from '../../src/lib/library/fastHour';
import { finalOrder, haveSet, servedScore } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const ctx = (keys: string[], mealType = 'dinner'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);
const e = (o: Partial<LibraryIndexEntry> & { id: string; coreIds: string[] }): LibraryIndexEntry =>
  ({ name: 'طبق ' + o.id, reviewed: true, hasContent: true, dishType: 'stew', mealTypes: ['dinner'], ...o } as LibraryIndexEntry);
const ids = (list: LibraryIndexEntry[]): string[] => list.map((x) => x.id);
const at = (s: string) => Date.parse(s);

describe('rule 4: after 8 PM Cairo the fastest dish leads', () => {
  it('8 PM is the turn, and the late night counts as the same evening', () => {
    expect(fastHour(at('2026-12-08T19:59:00+02:00'))).toBe(false);
    expect(fastHour(at('2026-12-08T20:00:00+02:00'))).toBe(true);
    expect(fastHour(at('2026-12-08T23:30:00+02:00'))).toBe(true);
    expect(fastHour(at('2026-12-09T02:00:00+02:00'))).toBe(true);
    expect(fastHour(at('2026-12-09T04:00:00+02:00'))).toBe(false);
  });
  it('the same two dishes: before 8 PM the order is unchanged, after 8 PM the 30-minute one leads', () => {
    const slow = e({ id: 'slow', coreIds: ['chicken'], min: 60 });
    const fast = e({ id: 'fast', coreIds: ['chicken'], min: 30 });
    const have = haveSet(ctx(['chicken']));
    expect(ids(finalOrder([slow, fast], 'dinner', have))).toEqual(['slow', 'fast']);
    expect(servedScore(fast, 'dinner', have, false)).toBe(servedScore(slow, 'dinner', have, false));
    // the 8 PM rule lives in servedScore (fastFirst), which the server applies before the order
    expect(servedScore(fast, 'dinner', have, true)).toBeGreaterThan(servedScore(slow, 'dinner', have, true));
  });
  it('a dish with no minutes on it does not jump the queue in that hour', () => {
    const unknown = e({ id: 'unknown', coreIds: ['chicken'] });
    const slow = e({ id: 'slow', coreIds: ['chicken'], min: 60 });
    const have = haveSet(ctx(['chicken']));
    // a dish with no minutes reads as the default 60 in that hour, so it never jumps a real 60-minute dish
    expect(servedScore(unknown, 'dinner', have, true)).toBe(servedScore(slow, 'dinner', have, true));
  });
});
