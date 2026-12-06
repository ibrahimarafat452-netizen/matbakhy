import { describe, expect, it } from 'vitest';
import { back, canBack, forward, pageOf, startTrail } from '@/ui/pages/swapTrail';

// main 2026-12-06 (Ibrahim's spec, via main): one arrow forward, one arrow back through the last five groups, no counter.
describe('the stove page trail', () => {
  it('starts on the first group with nothing to go back to', () => {
    const t = startTrail();
    expect(pageOf(t)).toBe(0);
    expect(canBack(t)).toBe(false);
    expect(back(t)).toBeNull();
  });

  it('four presses forward, then back walks the same groups in reverse', () => {
    let t = startTrail();
    for (const next of [3, 6, 9, 12]) t = forward(t, next);
    expect(pageOf(t)).toBe(12);
    expect(t.pages).toEqual([0, 3, 6, 9, 12]);
    for (const expected of [9, 6, 3, 0]) { t = back(t)!; expect(pageOf(t)).toBe(expected); }
    expect(canBack(t)).toBe(false);
  });

  it('going back and forward again does not ask for a new group', () => {
    let t = forward(forward(startTrail(), 3), 6);
    t = back(t)!;
    expect(pageOf(t)).toBe(3);
    t = forward(t, 99); // the component passes the next offset, but the group is already in memory
    expect(pageOf(t)).toBe(6);
    expect(t.pages).toEqual([0, 3, 6]);
  });

  it('keeps every group: nothing is dropped, so a late press never comes back to a group already seen', () => {
    // Ibrahim 2026-12-07 (via main): «مفيش لف ومفيش رجوع لمجموعة قديمة». The old trail held five groups and shifted the
    // oldest out, which is what made a press past the end show the first group again. It now keeps them all.
    let t = startTrail();
    const offsets = [3, 6, 9, 12, 15, 18];
    for (const next of offsets) t = forward(t, next);
    expect(t.pages).toEqual([0, ...offsets]);
    expect(pageOf(t)).toBe(18);
    for (let i = offsets.length; i > 0; i--) t = back(t) ?? t;
    expect(canBack(t)).toBe(false);
    expect(pageOf(t)).toBe(0);
  });

  it('a Sundus group is just another group, so back walks from it into the library', () => {
    let t = forward(startTrail(), 3); // the library page
    t = forward(t, 6); // the Sundus round appended after the library ran out
    expect(back(t)).not.toBeNull();
    expect(pageOf(back(t)!)).toBe(3);
  });
});
