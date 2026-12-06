/** The stove's page trail (main 2026-12-06, Ibrahim's spec, via main): one quiet arrow on the right brings three new
 *  dishes, and from the first press a second arrow on the left walks back through the groups already seen. A Sundus round is
 *  added as one more group, so the left arrow walks back from it into the library. There is no counter and no «١ من ٣»: how
 *  many pages exist is deliberately unknown to the cook. */
export type Trail = { pages: number[]; at: number };

export const startTrail = (): Trail => ({ pages: [0], at: 0 });
export const pageOf = (t: Trail): number => t.pages[t.at] ?? 0;
export const canBack = (t: Trail): boolean => t.at > 0;

/** Move to `next`. If the cook walked back first, moving forward returns to the group already in memory instead of asking
 *  the server again, and nothing is appended twice. Every group is kept: the trail never drops the oldest one, because a
 *  dropped group is what made a press past the end come back to a group the cook had already seen (Ibrahim, 2026-12-07:
 *  «مفيش لف ومفيش رجوع لمجموعة قديمة»). The array holds page offsets only, so keeping them all costs nothing. */
export function forward(t: Trail, next: number): Trail {
  if (t.at < t.pages.length - 1) return { pages: t.pages, at: t.at + 1 };
  return { pages: [...t.pages, next], at: t.pages.length };
}

/** Walk back one group, or null when the first group is already showing. */
export function back(t: Trail): Trail | null {
  return t.at > 0 ? { pages: t.pages, at: t.at - 1 } : null;
}
