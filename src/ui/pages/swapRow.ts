/** The stove's swap row as one decision the tests can read (owner ruling 2026-12-04, via main: «خلصت اختياراتك»
 *  must never show while Sundus can still make a dish). When the library has nothing new - whether the server said so
 *  or a press came back with nothing usable - the row offers a Sundus generation instead of an end line. */
export type SwapState = {
  /** the line above the button; null means no line */
  line: 'libraryEmpty' | 'allowanceGone' | null;
  /** sundus: the next press spends a generation; swap: pages the library; disabled: no quota left */
  offer: 'sundus' | 'swap' | 'disabled';
};

export function swapState(o: { libraryDry: boolean; exhausted: boolean; quotaLeft: boolean; few?: boolean }): SwapState {
  const noNewInLibrary = o.libraryDry || o.exhausted;
  if (!noNewInLibrary && !o.few) return { line: null, offer: 'swap' };
  if (!o.quotaLeft) return { line: 'allowanceGone', offer: 'disabled' };
  // owner ruling 2026-12-04: when the library only had a few dishes, the Sundus offer is there at once, without a press first
  return { line: noNewInLibrary ? 'libraryEmpty' : null, offer: 'sundus' };
}
