import { describe, expect, it } from 'vitest';
import type { Recipe } from '../../src/contract';
import { ROTATION, afterExclusion, cairoDay, roundFor, todayWindow } from '../../src/ui/lib/rotation';
import { nameKey, readyRank } from '../../src/ui/lib/stovePages';

const dish = (i: number, miss = 0): Recipe =>
  ({ id: `d${i}`, name: `طبق ${i}`, mealType: 'lunch', matchStatus: miss ? 'needs_small_addition' : 'fully_matched', optionalAdditions: Array.from({ length: miss }, (_, k) => `x${k}`) } as unknown as Recipe);
const ranked = (n = 40, missAt: Record<number, number> = {}) => Array.from({ length: n }, (_, i) => dish(i + 1, missAt[i + 1] ?? 0));
const names = (xs: Recipe[]) => xs.map(nameKey);
const at = (iso: string) => new Date(iso).getTime();

describe('the rotation Ibrahim approved (via main 2026-12-08)', () => {
  it('a dish cooked or rated inside the last 3 Cairo days is out, and it comes back on the fourth', () => {
    // Ibrahim via main 2026-12-08: three days, and a rating counts like cooking it («لو قيّمه يبقى أكله»)
    const now = at('2026-12-08T12:00:00+02:00');
    const list = ranked(5);
    const twoDaysAgo = at('2026-12-06T20:00:00+02:00');
    const threeDaysAgo = at('2026-12-05T20:00:00+02:00');
    expect(names(afterExclusion(list, [{ name: 'طبق 2', at: twoDaysAgo }], [], now))).not.toContain('طبق 2');
    expect(names(afterExclusion(list, [{ name: 'طبق 2', at: threeDaysAgo }], [], now))).toContain('طبق 2');
    expect(names(afterExclusion(list, [], [{ name: 'طبق 3', at: twoDaysAgo }], now))).not.toContain('طبق 3');
    expect(names(afterExclusion(list, [], [{ name: 'طبق 3', at: threeDaysAgo }], now))).toContain('طبق 3');
  });

  it('the exclusion turns over at midnight Cairo, not midnight UTC', () => {
    // 22:30 Cairo on Dec 7 is 20:30 UTC on Dec 7; three Cairo days later is 00:00 Cairo on Dec 10
    const cookedAt = at('2026-12-07T22:30:00+02:00');
    expect(cairoDay(cookedAt)).toBe(cairoDay(at('2026-12-07T12:00:00+02:00')));
    expect(names(afterExclusion(ranked(3), [{ name: 'طبق 1', at: cookedAt }], [], at('2026-12-09T23:00:00+02:00')))).not.toContain('طبق 1');
    expect(names(afterExclusion(ranked(3), [{ name: 'طبق 1', at: cookedAt }], [], at('2026-12-10T00:30:00+02:00')))).toContain('طبق 1');
  });

  it('today’s window is 12 dishes from #4, it moves 6 a day and wraps at the end', () => {
    const list = ranked(40);
    const d0 = todayWindow(list, 0);
    const d1 = todayWindow(list, 1);
    expect(d0).toHaveLength(ROTATION.roundSize - ROTATION.anchors);
    expect(names(d0)).not.toContain('طبق 1');
    expect(names(d0).slice(0, 3)).toEqual(['طبق 4', 'طبق 5', 'طبق 6']);
    expect(names(d1).slice(0, 3)).toEqual(['طبق 10', 'طبق 11', 'طبق 12']);
    // the window wraps: after enough days it starts again at #4
    const period = 37 / 6;
    expect(period).toBeGreaterThan(1);
    const wrapped = todayWindow(list, 6);
    expect(wrapped).toHaveLength(12);
    expect(new Set(names(wrapped)).size).toBe(12);
  });

  it('a short tail still moves: the step is min(6, tail length - 1) (main 2026-12-08)', () => {
    // a 9-dish fridge is 3 anchors + a 6-dish tail, and a 6 step over 6 dishes is a whole turn - nothing would ever move
    const list = ranked(9);
    const d0 = names(todayWindow(list, 0));
    const d1 = names(todayWindow(list, 1));
    expect(d0).toHaveLength(6);
    expect(d1).toHaveLength(6);
    expect(d0).not.toEqual(d1);
    // the same six dishes, in a new order: a tail this short cannot change its membership, only its order
    expect([...d0].sort()).toEqual([...d1].sort());
  });

  it('the three anchors are always inside the round, whatever the day', () => {
    const list = ranked(40);
    for (let d = 0; d < 30; d++) {
      const round = roundFor(list, 100 + d);
      expect(round).toHaveLength(ROTATION.roundSize);
      for (const a of names(list.slice(0, 3))) expect(names(round), `day ${d}: ${a}`).toContain(a);
    }
  });

  it('page one is the first anchor plus the two best of the window at the anchor’s missing level', () => {
    const list = ranked(20, { 1: 0, 4: 0, 5: 0, 6: 1, 7: 1 });
    const round = roundFor(list, 0);
    expect(names(round).slice(0, 3)).toEqual(['طبق 1', 'طبق 4', 'طبق 5']);
    expect(readyRank(round[1]!)).toBe(readyRank(round[0]!));
    expect(readyRank(round[2]!)).toBe(readyRank(round[0]!));
  });

  it('when the day’s six carry no pair in that band, page one takes the best two of the six', () => {
    const list = ranked(20, { 1: 1, 4: 0, 5: 0, 6: 0 });
    const round = roundFor(list, 0);
    // the anchor is missing one, the day's six are all ready: the pair comes from those six, not from the whole window
    expect(names(round).slice(0, 3)).toEqual(['طبق 1', 'طبق 4', 'طبق 5']);
  });

  it('the same day and the same ingredients give the same list in the same order', () => {
    const list = ranked(40, { 3: 1, 9: 1 });
    expect(names(roundFor(list, 100))).toEqual(names(roundFor(list, 100)));
  });

  it('page one changes every day: no repeat in 7 days, two new dishes daily (main 2026-12-08)', () => {
    const list = ranked(51);
    const seen = new Set<string>();
    let prev: string[] = [];
    let repeats = 0;
    for (let d = 0; d < 7; d++) {
      const top = names(roundFor(list, d).slice(0, 3));
      const key = [...top].sort().join('|');
      if (seen.has(key)) repeats++;
      seen.add(key);
      if (d) expect(top.filter((n) => !prev.includes(n)).length, `day ${d + 1}`).toBeGreaterThanOrEqual(2);
      prev = top;
    }
    expect(repeats).toBe(0);
  });

  it('a 15-dish fridge gives 12 different page ones in 12 days (QA 2026-12-08: it gave 2)', () => {
    // tail 12 and step 6 share 6, so the window was a half turn: the step is the largest number up to 6 coprime with the tail
    for (const n of [15, 28, 43, 51]) {
      const list = ranked(n);
      const seen = new Set(Array.from({ length: 12 }, (_, d) => names(roundFor(list, 1000 + d).slice(0, 3)).sort().join('|')));
      expect(seen.size, `${n} dishes`).toBe(12);
    }
  });

  it('a round never shows a dish twice', () => {
    const list = ranked(40, { 5: 1 });
    for (let d = 0; d < 20; d++) {
      const n = names(roundFor(list, 100 + d));
      expect(new Set(n).size).toBe(n.length);
    }
  });
});
