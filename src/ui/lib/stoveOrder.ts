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
 * The stove's list: the server's own first answer keeps its order, because the server already spreads it one dish per pick
 * and a pick's dish must not fall behind another pick's dish (main 2026-12-05: the client re-sorted the first page by
 * readiness and سجق بالصلصة, a needs_small_addition dish, dropped to page two behind two okra dishes). Everything from the
 * current page onward is ready-first, which is what a «غيّرهم» batch needs. `spreadEnd` is how many dishes the first answer
 * held; dishes the cook has already seen keep their place too, so nothing moves under her finger.
 */
export function stoveOrder<T extends Recipe>(list: T[], off: number, spreadEnd: number): T[] {
  const keep = Math.max(off, spreadEnd);
  return [...list.slice(0, keep), ...readyFirst(list.slice(keep))];
}
