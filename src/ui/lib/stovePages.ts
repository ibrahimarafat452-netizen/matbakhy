import type { Recipe } from '../../contract';
import { cardTitle } from '../../lib/library/shortNames';

/** How far a dish is from the cook's pantry: a full match first, then one «ناقصك مكون أو اتنين». */
export function readyRank(r: Recipe): number {
  return r.matchStatus === 'needs_small_addition' ? (r.optionalAdditions?.length ?? 1) : 0;
}

/** Three pots on the stove: one page is three dishes. */
export const PAGE = 3;

/**
 * A dish is what the card says it is. Two records can carry two full names and one card title (main 2026-12-08, measured
 * on staging 03407bc: breakfast p2 «شكشوكة مصرية | ناقصك فلفل», p3 «شكشوكة مصرية | كامل»), and to the cook that is the
 * same dish twice - so the card title is the key, not the full name.
 */
export const nameKey = (r: { id?: string; name?: string }): string =>
  cardTitle({ id: r.id, name: r.name ?? '' }).replace(/\s+/g, ' ').trim();

/** The meal rank: the meal the cook asked for first, then a dish of another meal (Ibrahim via main 2026-12-08). */
export const mealRank = (r: Recipe, meal?: string): number => (!meal || r.mealType === meal ? 0 : 1);

/**
 * The list the stove pages through, built over the whole list before any page is cut from it (main 2026-12-08 QA):
 * one card per dish, and the order the server computed - the meal, then the missing count - held across the whole list,
 * not only inside the batch that just arrived. Stable, so dishes the server ranked equally keep their arrival order.
 */
export function serveList<T extends Recipe>(list: T[], meal?: string): T[] {
  const seen = new Set<string>();
  const kept: { r: T; i: number }[] = [];
  list.forEach((r, i) => {
    const key = nameKey(r);
    if (!key || seen.has(key)) return;
    seen.add(key);
    kept.push({ r, i });
  });
  return kept
    .sort((a, b) => mealRank(a.r, meal) - mealRank(b.r, meal) || readyRank(a.r) - readyRank(b.r) || a.i - b.i)
    .map((x) => x.r);
}

/** The dishes of the page after `shown`: the first three of the served order the cook has not seen. */
export function nextPage<T extends Recipe>(list: T[], shown: string[]): T[] {
  const seen = new Set(shown);
  return list.filter((r) => !seen.has(nameKey(r))).slice(0, PAGE);
}
