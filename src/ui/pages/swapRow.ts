/** The stove's swap control as one decision the tests can read.
 *  main 2026-12-06 (Ibrahim's call, via main): «غيّرها» is gone from the screen. One quiet arrow on the right of the cards
 *  pages the library, and when the library is dry the same arrow spends one generation on a Sundus round - with no line,
 *  no label and no announcement of its own. The arrow stops only when the library and the allowance are both gone, and
 *  that is the only line it ever shows: «مفيش غير دول». */
export type SwapState = {
  /** the line above the arrow; null means no line */
  line: 'libraryEmpty' | null;
  /** sundus: the next press spends a generation; swap: pages the library; disabled: nothing left to show */
  offer: 'sundus' | 'swap' | 'disabled';
};

export function swapState(o: { libraryDry: boolean; exhausted: boolean; quotaLeft: boolean; ended?: boolean }): SwapState {
  // a press that found nothing in the library AND nothing from Sundus is the end of the road: say so, stop offering (2026-12-05)
  if (o.ended) return { line: 'libraryEmpty', offer: 'disabled' };
  const noNewInLibrary = o.libraryDry || o.exhausted;
  if (!noNewInLibrary) return { line: null, offer: 'swap' };
  // main 2026-12-06: the arrow works until the library AND the allowance are both gone. Only then does it stop, and the
  // one line is «مفيش غير دول» - the allowance message that used to sit here said the same thing in more words.
  if (!o.quotaLeft) return { line: 'libraryEmpty', offer: 'disabled' };
  // Owner ruling 2026-12-04 (voice 4:29): a short library is not a reason to offer Sundus before the cook asks. The quiet
  // arrow is there from the first view; the Sundus round happens behind a press that came back with nothing new, and the
  // press itself looks the same - Ibrahim 2026-12-06 removed the separate offer.
  return { line: null, offer: 'sundus' };
}
