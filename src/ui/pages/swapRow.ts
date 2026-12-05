/** The stove's swap row as one decision the tests can read (owner ruling 2026-12-04, via main: «خلصت اختياراتك»
 *  must never show while Sundus can still make a dish). When the library has nothing new - whether the server said so
 *  or a press came back with nothing usable - the row offers a Sundus generation instead of an end line. */
export type SwapState = {
  /** the line above the button; null means no line */
  line: 'libraryEmpty' | 'allowanceGone' | null;
  /** sundus: the next press spends a generation; swap: pages the library; disabled: no quota left */
  offer: 'sundus' | 'swap' | 'disabled';
};

export function swapState(o: { libraryDry: boolean; exhausted: boolean; quotaLeft: boolean; ended?: boolean }): SwapState {
  // a press that found nothing in the library AND nothing from Sundus is the end of the road: say so, stop offering (2026-12-05)
  if (o.ended) return { line: 'libraryEmpty', offer: 'disabled' };
  const noNewInLibrary = o.libraryDry || o.exhausted;
  if (!noNewInLibrary) return { line: null, offer: 'swap' };
  if (!o.quotaLeft) return { line: 'allowanceGone', offer: 'disabled' };
  // Owner ruling 2026-12-04 (voice 4:29, replaces the at-once offer): a short library is not a reason to offer Sundus
  // before the cook asks. The quiet «غيّرهم» is there from the first view; Sundus appears only after a press that came
  // back with nothing new. No Sundus button next to the first results, and no endless swap loop.
  // Ibrahim 2026-12-04: the «مفيش جديد في المكتبة» line is gone - when a press finds nothing new, only the Sundus pill
  // shows. No line above it.
  return { line: null, offer: 'sundus' };
}
