import { fitsPrefs, type PrefFlags } from '@/contract/library';
import { economyOk } from './economy';

/** The chips the cook has on, as one filter object. «سفرة»/complete are not chips and stay out of it.
 *  main 2026-12-08 (Ibrahim): the healthy dimension is NOT here any more. The verdict is the reviewed classification
 *  (src/data/health.json, applied in src/ui/components/recipe/healthConditions.ts where the stove builds its list), so a
 *  dish the review calls healthy is never dropped by an old tag number, and a dish it calls unhealthy never slips through
 *  a tag that says otherwise. «سريعة» and «اقتصادية» keep their tags. */
export const chipFilter = (prefs: { healthy?: boolean; quick?: boolean; economy?: boolean }): PrefFlags => ({
  ...(prefs.quick ? { quick: true } : {}), ...(prefs.economy ? { economy: true } : {}),
});
export const anyChip = (prefs: { healthy?: boolean; quick?: boolean; economy?: boolean }): boolean => !!(prefs.healthy || prefs.quick || prefs.economy);

/** QA 2026-12-05: the stove showed eg-044 طاجن كبدة (quick=false) while «سريعة» was on. The matcher was right; what reached the
 *  screen was a page served before the chip (or from the session's saved dishes). So the guard sits where the list enters the
 *  store: with a chip on, a dish that fails it is dropped before it can be rendered, whatever path served it.
 *  Ibrahim via main 2026-12-07: a dish with NO tags is not a dish that failed the chip. tags.json holds library ids only, so
 *  a generated dish (live: id) was never a key in that map and the guard deleted every one of them the moment any chip was
 *  on - with «اقتصادية» on, a real cook got no generated dish at all. An untagged dish now keeps its own grams as the only
 *  verdict it can have, and is let through when there is nothing to evaluate. A tagged dish that fails a chip is still
 *  dropped, which is what the «server ignores the chip» test depends on. */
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
    if (!t) {
      // nothing to evaluate: a generated dish carries no tags row. Judge it on its own grams when it has them, never delete it.
      const own = r as unknown as { essG?: Record<string, number>; nonEssG?: Record<string, number> };
      if (own.essG || own.nonEssG) return fitsPrefs({ ...(t as unknown as PrefFlags), economy: economyOk(own as never, have ?? new Set()) } as PrefFlags, f);
      return true;
    }
    // Ibrahim 2026-12-07: economy is the library tag on its own (see economy.ts), so the guard and the server agree again;
    // `have` is still passed for the call's shape and no longer changes the verdict.
    const fit = have && prefs.economy ? { ...t, economy: economyOk(t, have) } : t;
    return fitsPrefs(fit, f);
  });
}
