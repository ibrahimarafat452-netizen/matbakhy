import type { Recipe } from '../../contract';

/** How far a dish is from the cook's pantry, for the stove's own ready-first ordering of a «غيّرهم» batch. */
export function readyRank(r: Recipe): number {
  return r.matchStatus === 'needs_small_addition' ? (r.optionalAdditions?.length ?? 1) : 0;
}

/** Full matches first, then «ناقصك مكون أو اتنين»; the sort is stable, so equal dishes keep the order they arrived in. */
export function readyFirst<T extends Recipe>(list: T[]): T[] {
  return list.map((r, i) => ({ r, i })).sort((a, b) => readyRank(a.r) - readyRank(b.r) || a.i - b.i).map((x) => x.r);
}

/**
 * The stove's list, in the order the server (or the phone matcher) sent it - unchanged.
 *
 * The final order is one total order over every candidate: the meal, then the fewest missing core items (0, then 1, then 2),
 * then the meal fit. It is computed once, over the whole library, on every request - so a later «غيّرهم» batch arrives
 * already ranked against everything before it, and a dish that was shown keeps its place because it is excluded, not moved.
 *
 * This function used to re-sort everything after the first answer ready-first. That re-sort is what QA 2026-12-08 measured
 * on staging: a ready dish pulled above a dish missing one item, then missing again on the next page (breakfast فول مدمس
 * ready below two missing dishes, lunch شيش طاووق missing one above six ready dishes). The complaint it was added for
 * (main 2026-12-05: «a «غيّرهم» batch restarted at ready dishes») is now handled by the server order itself, so the client
 * no longer sorts at all: one order, no client-side re-ranking, bands hold across every page.
 */
export function stoveOrder<T extends Recipe>(list: T[], _off = 0, _spreadEnd = 0): T[] {
  void _off;
  void _spreadEnd;
  return [...list];
}
