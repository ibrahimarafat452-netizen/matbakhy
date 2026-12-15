import { describe, expect, it } from 'vitest';
import { back, canBack, canWalkForward, forward, grow, onSundusPage, pageOf, sizeOf, startTrail } from '@/ui/pages/swapTrail';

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

// Ibrahim via main 2026-12-15: the Sundus round is a page of its own after the library, and it grows in place - one plate
// on the first press, two on the second, three on the third - instead of replacing the library's last three cards.
describe('the Sundus page in the trail', () => {
  it('opens after the library page with one plate, and back walks into the library', () => {
    let t = forward(startTrail(), 15, 1, true);
    expect(pageOf(t)).toBe(15);
    expect(sizeOf(t)).toBe(1);
    expect(onSundusPage(t)).toBe(true);
    t = back(t)!;
    expect(pageOf(t)).toBe(0);
    expect(sizeOf(t)).toBe(3);
    expect(onSundusPage(t)).toBe(false);
  });

  it('grows in place to three plates without moving in the trail', () => {
    let t = forward(startTrail(), 15, 1, true);
    t = grow(t);
    expect(pageOf(t)).toBe(15);
    expect(sizeOf(t)).toBe(2);
    t = grow(t);
    expect(sizeOf(t)).toBe(3);
    expect(t.at).toBe(1);
    expect(t.pages).toEqual([0, 15]);
  });

  it('walking back and forward again keeps the grown page, not a fresh one-plate page', () => {
    let t = grow(forward(startTrail(), 15, 1, true));
    t = back(t)!;
    t = forward(t, 99);
    expect(pageOf(t)).toBe(15);
    expect(sizeOf(t)).toBe(2);
    expect(onSundusPage(t)).toBe(true);
  });

  // Ibrahim via main 2026-12-15: measured on the preview, a forward press after walking back spent a generation and left the
  // cook on the page she had walked back from. The trail already held the answer; the press has to ask it first.
  it('a press made after walking back knows the next page is in memory, so it spends nothing', () => {
    let t = grow(forward(startTrail(), 15, 1, true));
    expect(canWalkForward(t)).toBe(false);
    t = back(t)!;
    expect(canWalkForward(t)).toBe(true);
    t = forward(t, 0);
    expect(pageOf(t)).toBe(15);
    expect(onSundusPage(t)).toBe(true);
    expect(canWalkForward(t)).toBe(false);
  });

  it('a library page still reads as three, and an old trail without sizes does too', () => {
    expect(sizeOf(startTrail())).toBe(3);
    expect(sizeOf({ pages: [0, 3], at: 1 })).toBe(3);
    expect(onSundusPage({ pages: [0, 3], at: 1 })).toBe(false);
  });
});
