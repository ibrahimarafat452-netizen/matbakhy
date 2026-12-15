/** The stove's page trail (main 2026-12-06, Ibrahim's spec, via main): one quiet arrow on the right brings three new
 *  dishes, and from the first press a second arrow on the left walks back through the groups already seen. A Sundus round is
 *  added as one more group, so the left arrow walks back from it into the library. There is no counter and no «١ من ٣»: how
 *  many pages exist is deliberately unknown to the cook. */
export type Trail = { pages: number[]; at: number; sizes?: number[]; sundus?: number[] };

export const startTrail = (): Trail => ({ pages: [0], at: 0, sizes: [3], sundus: [] });
export const pageOf = (t: Trail): number => t.pages[t.at] ?? 0;
/** Ibrahim via main 2026-12-15: a page is not always three cards. The Sundus page starts with one and grows to three, so
 *  the trail carries each page's own size; a trail built before this field existed reads as three, the library size. */
export const sizeOf = (t: Trail): number => t.sizes?.[t.at] ?? 3;
/** true while the cook is standing on the Sundus page, which grows by one plate per press instead of turning a page. */
export const onSundusPage = (t: Trail): boolean => (t.sundus ?? []).includes(t.at);
export const canBack = (t: Trail): boolean => t.at > 0;
/** Ibrahim via main 2026-12-15: a press made after walking back returns to the page already in memory, and asks the server
 *  for nothing. Before this the press spent a generation and stayed where it was, so the Sundus page the cook had just
 *  left could not be reached again at all. */
export const canWalkForward = (t: Trail): boolean => t.at < t.pages.length - 1;

/** Move to `next`. If the cook walked back first, moving forward returns to the group already in memory instead of asking
 *  the server again, and nothing is appended twice. Every group is kept: the trail never drops the oldest one, because a
 *  dropped group is what made a press past the end come back to a group the cook had already seen (Ibrahim, 2026-12-07:
 *  «مفيش لف ومفيش رجوع لمجموعة قديمة»). The array holds page offsets only, so keeping them all costs nothing. */
export function forward(t: Trail, next: number, size = 3, sundus = false): Trail {
  if (t.at < t.pages.length - 1) return { pages: t.pages, at: t.at + 1, sizes: t.sizes, sundus: t.sundus };
  return {
    pages: [...t.pages, next],
    at: t.pages.length,
    sizes: [...(t.sizes ?? t.pages.map(() => 3)), size],
    sundus: sundus ? [...(t.sundus ?? []), t.pages.length] : (t.sundus ?? []),
  };
}

/** The Sundus page grows in place: one more plate beside the ones already on it, same page, same place in the trail. */
export function grow(t: Trail, by = 1): Trail {
  const sizes = [...(t.sizes ?? t.pages.map(() => 3))];
  sizes[t.at] = (sizes[t.at] ?? 3) + by;
  return { pages: t.pages, at: t.at, sizes, sundus: t.sundus };
}

/** Walk back one group, or null when the first group is already showing. */
export function back(t: Trail): Trail | null {
  return t.at > 0 ? { pages: t.pages, at: t.at - 1, sizes: t.sizes, sundus: t.sundus } : null;
}
