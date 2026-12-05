/** Old finding 29 (re-raised 2026-12-05): a cold load of /stove or /results with nothing chosen showed «مفيش أكلة بالمكونات دي /
 *  ضيف مكوّن أساسي», which blames a choice the cook never made. With no picks and no dishes there is nothing to show, so the
 *  page hands back to the kitchen instead. A search that really came back empty keeps its picks, so it still gets the empty state. */
export function isColdLoad(selectionCount: number, resultsCount: number): boolean {
  return selectionCount === 0 && resultsCount === 0;
}
