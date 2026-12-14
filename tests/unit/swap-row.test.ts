import { describe, expect, it } from 'vitest';
import { nextPress, swapArrow, swapState } from '@/ui/pages/swapRow';
import { MAX_EXCLUDED } from '@/ui/hooks/useRecipes';
import { U } from '@/ui/components/ux2/copy';

// Owner ruling 2026-12-04 (via main): «خلصت اختياراتك» must never show while Sundus can still make a dish.
describe('the stove swap row', () => {
  it('pages the library while it still has dishes', () => {
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'swap' });
  });
  it('the server saying the library is dry turns the press into a Sundus generation, with no line above it', () => {
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('a press that came back with nothing usable does the same, so no end line shows', () => {
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('with the library dry and no generations left it is the one end line and a faded arrow', () => {
    // main 2026-12-06: the allowance message is gone; «مفيش غير دول» is the only sentence the swap area says
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: false })).toEqual({ line: 'libraryEmpty', offer: 'disabled' });
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: false })).toEqual({ line: 'libraryEmpty', offer: 'disabled' });
  });
  it('a dry library with the allowance still there is a silent Sundus round: no line, no separate offer', () => {
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('a short library keeps the quiet «غيّرهم» first; Sundus only after a press that came back empty', () => {
    // owner voice 2026-12-04 4:29: no Sundus button next to the first results, however few dishes there are
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'swap' });
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('the last page always offers Sundus, whether the library is dry or not', () => {
    // Ibrahim via main 2026-12-15, his words: «عاوز يشتغل بعد غيّرها بعد آخر خمس صفحات». This replaces the 2026-12-14 rule
    // where the fifteen-card ceiling turned the arrow off with «مفيش غير دول»: five pages of three is still the promise, and
    // at the ceiling the Sundus round swaps the last three cards instead of appending a sixteenth.
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true, capped: true, lastPage: true })).toEqual({ line: null, offer: 'sundus' });
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true, capped: true, lastPage: true })).toEqual({ line: null, offer: 'sundus' });
    // a poor fridge: three cards, one page, library dry - the same offer
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true, capped: false, lastPage: true })).toEqual({ line: null, offer: 'sundus' });
    // away from the last page the quiet «غيّرها» keeps paging the library exactly as before
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true, capped: false, lastPage: false })).toEqual({ line: null, offer: 'swap' });
    // Ibrahim 2026-12-15, in his own words: «الخامسة مش هيكون فيها غيرها - هيكون الزرار [سندس]». Page five never offers
    // «غيّرها» at all, in any combination of library and allowance state: the four pages before it are where paging lives.
    for (const libraryDry of [true, false]) for (const exhausted of [true, false]) for (const quotaLeft of [true, false]) {
      expect(swapState({ libraryDry, exhausted, quotaLeft, capped: false, lastPage: true }).offer, `${libraryDry}/${exhausted}/${quotaLeft}`).not.toBe('swap');
    }
  });
  it('a spent allowance keeps the button on screen, locked, with the quota line under it', () => {
    const state = swapState({ libraryDry: false, exhausted: false, quotaLeft: false, capped: true, lastPage: true });
    const arrow = swapArrow({ state, fail: null });
    expect(arrow).toEqual({ show: true, label: 'sundus', line: 'quota', locked: true });
  });
  it('with the allowance spent the last page says so in words instead of hiding the button', () => {
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: false, capped: true, lastPage: true })).toEqual({ line: 'quota', offer: 'disabled' });
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: false, capped: false, lastPage: true })).toEqual({ line: 'quota', offer: 'disabled' });
  });
  it('says one sentence at most, and only when nothing is left', () => {
    for (const libraryDry of [true, false]) for (const exhausted of [true, false]) for (const quotaLeft of [true, false]) {
      const s = swapState({ libraryDry, exhausted, quotaLeft });
      expect([null, 'libraryEmpty', 'quota']).toContain(s.line);
      if (s.line) expect(s.offer).toBe('disabled');
    }
  });
});

describe('the exclusion list sent with every request', () => {
  it('is the contract cap, so the server can see every dish already shown', () => {
    expect(MAX_EXCLUDED).toBe(200);
  });
});

import { it as it2, expect as expect2 } from 'vitest';
it2('ended: nothing left anywhere reads «مفيش غير دول» and the button stops', () => {
  expect2(swapState({ libraryDry: true, exhausted: true, quotaLeft: true, ended: true })).toEqual({ line: 'libraryEmpty', offer: 'disabled' });
});

describe('one press of the quiet arrow: page cached results or ask the server', () => {
  // Ibrahim 2026-12-07 (via main): the press must never turn a page of dishes already seen once the library is dry - that
  // loop showed two saved groups forever, never asked the server and never reached a Sundus round.
  it('pages while the results in hand still cover the next page and the library is not dry', () => {
    expect(nextPress({ n: 9, off: 0, libraryDry: false, exhausted: false })).toBe('page');
    expect(nextPress({ n: 6, off: 0, libraryDry: false, exhausted: false })).toBe('page');
  });
  it('asks the server when the next page is not covered', () => {
    expect(nextPress({ n: 6, off: 3, libraryDry: false, exhausted: false })).toBe('request');
    expect(nextPress({ n: 3, off: 0, libraryDry: false, exhausted: false })).toBe('request');
  });
  it('asks the server as soon as the library is dry, even with results left in hand', () => {
    expect(nextPress({ n: 99, off: 0, libraryDry: true, exhausted: false })).toBe('request');
    expect(nextPress({ n: 99, off: 0, libraryDry: false, exhausted: true })).toBe('request');
  });
  it('the arrow says what the press will do once the library is done', () => {
    // Ibrahim 2026-12-12 (via main): «مش عاجبك؟ خلّي سندس تعمل حاجة تانية» replaces the old wording on the same button.
    expect(U.results.sundusOffer).toBe('مش عاجبك؟ خلّي سندس تعمل حاجة تانية');
    expect(U.results.swap).toBe('غيّرها');
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true }).offer).toBe('sundus');
  });
});

describe('the arrow after a failed Sundus round', () => {
  // Ibrahim 2026-12-07 (via main): a failed human check must never hide the arrow or leave the screen silent - the arrow
  // stays, says «حاول تاني», and the line above it names what happened. A spent allowance says its own thing.
  it('a failed check keeps the arrow, labels it «حاول تاني» and puts the check line above it', () => {
    const state = swapState({ libraryDry: true, exhausted: false, quotaLeft: false });
    expect(swapArrow({ state, fail: 'challenge' })).toEqual({ show: true, label: 'retry', line: 'challenge', locked: false });
  });
  it('a spent allowance keeps the arrow too, with its own line', () => {
    const state = swapState({ libraryDry: true, exhausted: false, quotaLeft: false });
    expect(swapArrow({ state, fail: 'quota' })).toEqual({ show: true, label: 'retry', line: 'quota', locked: false });
  });
  it('with no failure the arrow is exactly what the state says', () => {
    expect(swapArrow({ state: swapState({ libraryDry: true, exhausted: false, quotaLeft: true }), fail: null })).toEqual({ show: true, label: 'sundus', line: null, locked: false });
    expect(swapArrow({ state: swapState({ libraryDry: false, exhausted: false, quotaLeft: true }), fail: null })).toEqual({ show: true, label: 'swap', line: null, locked: false });
    expect(swapArrow({ state: swapState({ libraryDry: true, exhausted: false, quotaLeft: false }), fail: null })).toEqual({ show: false, label: 'swap', line: 'libraryEmpty', locked: true });
  });
});
