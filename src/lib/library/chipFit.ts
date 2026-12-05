import { fitsPrefs, type PrefFlags } from '@/contract/library';
import { economyOk } from './economy';

/** The chips the cook has on, as one filter object. «سفرة»/complete are not chips and stay out of it. */
export const chipFilter = (prefs: { healthy?: boolean; quick?: boolean; economy?: boolean }): PrefFlags => ({
  ...(prefs.healthy ? { healthy: true } : {}), ...(prefs.quick ? { quick: true } : {}), ...(prefs.economy ? { economy: true } : {}),
});
export const anyChip = (prefs: { healthy?: boolean; quick?: boolean; economy?: boolean }): boolean => !!(prefs.healthy || prefs.quick || prefs.economy);

/** QA 2026-12-05: the stove showed eg-044 طاجن كبدة (quick=false) while «سريعة» was on. The matcher was right; what reached the
 *  screen was a page served before the chip (or from the session's saved dishes). So the guard sits where the list enters the
 *  store: with a chip on, a dish that fails it is dropped before it can be rendered, whatever path served it. An untagged dish
 *  never fits a chip - the same rule the matcher applies. */
export function chipFit<T extends { id: string }>(
  recipes: T[],
  prefs: { healthy?: boolean; quick?: boolean; economy?: boolean },
  tags: Map<string, { healthy: boolean; quick: boolean; economy: boolean; essG?: Record<string, number>; nonEssG?: Record<string, number> }>,
  have?: ReadonlySet<string>,
): T[] {
  if (!anyChip(prefs)) return recipes;
  const f = chipFilter(prefs);
  return recipes.filter((r) => {
    const t = tags.get(r.id);
    if (!t) return false;
    // main 2026-12-06: with the fridge known, économie is the fridge-aware verdict the server used, not the static tag,
    // otherwise this guard would drop a dish the server just served because the cook already owns its protein.
    const fit = have && prefs.economy ? { ...t, economy: economyOk(t, have) } : t;
    return fitsPrefs(fit, f);
  });
}
