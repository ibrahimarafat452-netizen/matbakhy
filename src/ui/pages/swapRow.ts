/** The stove's swap control as one decision the tests can read.
 *  main 2026-12-06 (Ibrahim's call, via main): «غيّرها» is gone from the screen. One quiet arrow on the right of the cards
 *  pages the library, and when the library is dry the same arrow spends one generation on a Sundus round - with no line,
 *  no label and no announcement of its own. The arrow stops only when the library and the allowance are both gone, and
 *  that is the only line it ever shows: «مفيش غير دول». */
export type SwapState = {
  /** the line above the arrow; null means no line. 'quota' says the day's three are spent, in words, instead of hiding the
   *  offer (Ibrahim via main 2026-12-15). */
  line: 'libraryEmpty' | 'quota' | null;
  /** sundus: the next press spends a generation; swap: pages the library; disabled: nothing left to show */
  offer: 'sundus' | 'swap' | 'disabled';
};

/** Ibrahim via main 2026-12-14: fifteen cards is the ceiling, five pages of three. Past the fifth page the arrow has
 *  nothing left to add - before this it asked the server for a new batch and appended it, so a breakfast fridge reached 42
 *  dishes in 14 pages. */
export const MAX_DISHES = 15;

export function swapState(o: { libraryDry: boolean; exhausted: boolean; quotaLeft: boolean; ended?: boolean; capped?: boolean; lastPage?: boolean }): SwapState {
  // a press that found nothing in the library AND nothing from Sundus is the end of the road: say so, stop offering (2026-12-05)
  if (o.ended) return { line: 'libraryEmpty', offer: 'disabled' };
  // Ibrahim via main 2026-12-15 (his words: «عاوز يشتغل بعد غيّرها بعد آخر خمس صفحات»): the last page always offers Sundus,
  // whether the library still has dishes or not, so the screen never ends in a dead end. When the fifteen cards are already
  // in hand the round replaces the last three rather than appending a sixteenth, so the five-page promise still holds.
  if (o.lastPage || o.capped) {
    // the allowance is spent: say it in words, do not make the button vanish
    if (!o.quotaLeft) return { line: 'quota', offer: 'disabled' };
    return { line: null, offer: 'sundus' };
  }
  const noNewInLibrary = o.libraryDry || o.exhausted;
  if (!noNewInLibrary) return { line: null, offer: 'swap' };
  // main 2026-12-06: the arrow works until the library AND the allowance are both gone. Only then does it stop, and the
  // one line is «مفيش غير دول» - the allowance message that used to sit here said the same thing in more words.
  if (!o.quotaLeft) return { line: 'libraryEmpty', offer: 'disabled' };
  // Owner ruling 2026-12-04 (voice 4:29): a short library is not a reason to offer Sundus before the cook asks. The quiet
  // arrow is there from the first view; the Sundus round happens behind a press that came back with nothing new.
  // Ibrahim 2026-12-07: the arrow is the same button in the same place, and only its words change once the library is done.
  return { line: null, offer: 'sundus' };
}

/** One press of the quiet arrow: page through dishes already in hand, or ask the server for new ones.
 *  Ibrahim 2026-12-07 (via main): the press never turns a page in cached results once the library is dry - that paging loop
 *  showed the cook groups she had already seen and never reached a Sundus round. A dry library or a press that came back
 *  with nothing new sends the press straight to the server. */
export function nextPress(o: { n: number; off: number; libraryDry: boolean; exhausted: boolean }): 'page' | 'request' {
  if (o.libraryDry || o.exhausted) return 'request';
  return o.off + 3 + 3 <= o.n ? 'page' : 'request';
}

/** What the arrow shows after a Sundus round failed (Ibrahim, 2026-12-07 via main): a failed human check never hides the arrow
 *  and never leaves the screen silent - the arrow stays, says «حاول تاني», and the line above it names what happened. */
export type SwapFail = 'challenge' | 'quota' | null;

export function swapArrow(o: { state: SwapState; fail: SwapFail }): { show: boolean; label: 'swap' | 'sundus' | 'retry'; line: 'libraryEmpty' | 'challenge' | 'quota' | null; locked: boolean } {
  if (o.fail) return { show: true, label: 'retry', line: o.fail, locked: false };
  // Ibrahim via main 2026-12-15: «لو الحصة خلصت، الزرار يفضل ظاهر ومقفول مع سطر الحصة». A spent allowance keeps the Sundus
  // button on the screen, in its own words and visibly locked, instead of removing it and leaving only a line.
  const locked = o.state.line === 'quota';
  return { show: o.state.offer !== 'disabled' || locked, label: o.state.offer === 'sundus' || locked ? 'sundus' : 'swap', line: o.state.line, locked: o.state.offer === 'disabled' };
}
