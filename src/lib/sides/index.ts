/** «كمّل سفرتك»: sides that go with a dish. Pure data access, no UI. The data (public/library/sides.json) is a static source today;
 *  anything that implements SidesSource (a backend later) serves the same SidesData shape without touching the components. */
export interface Side { dishId?: string; /** a cooked side that is also a real library dish: tapping it opens that dish's steps */ opens?: string; id: string; name: string; kind: 'carb' | 'salad' | 'protein' | 'pickle' | 'drink' | 'extra'; needs: string[]; servedAsIs?: boolean }
export interface SidesData {
  version: number;
  sides: Side[];
  pairings: { byDishType: Record<string, string[]>; byDishId: Record<string, string[]>; byMeal?: { breakfast?: { companion: string[]; sides: string[] }; dinner?: { sides: string[]; optional: string[] } } };
}
export interface SidesSource { load(): Promise<SidesData | null> }

export const staticSidesSource: SidesSource = {
  async load() {
    try {
      const r = await fetch('/library/sides.json');
      return r.ok ? ((await r.json()) as SidesData) : null;
    } catch { return null; }
  },
};

let source: SidesSource = staticSidesSource;
let cache: Promise<SidesData | null> | null = null;
export const setSidesSource = (s: SidesSource): void => { source = s; cache = null; };
export const loadSides = (): Promise<SidesData | null> => (cache ??= source.load());

import { fitFor } from './fit';
export { fitFor } from './fit';
export interface SpreadItem { side: Side; status: 'have' | 'missing'; missing: string[] }
/** The sides for one dish. A per-dish list wins over the dish-family list. `have` = ids the cook has (fridge picks plus pantry staples).
 *  An item is «have» when every ingredient it needs is available; otherwise «missing» with the ids that are not. Order: have first, then missing, each in data order. */
/** same list starting elsewhere; only used for companions and tiebreaks, never to pick sides that do not fit */
export const rotate = <T,>(xs: readonly T[], seed: number): T[] => { if (!xs.length) return []; const k = ((seed % xs.length) + xs.length) % xs.length; return [...xs.slice(k), ...xs.slice(0, k)]; };
export function sidesFor(data: SidesData, dish: { id?: string; name?: string; dishType?: string }, have: ReadonlySet<string>, limit = 4): SpreadItem[] {
  // a per-dish list wins; otherwise the sides are chosen to FIT the dish (fit.ts); the family list is only the fallback for types fit.ts does not cover
  const known = new Set(data.sides.map((x) => x.id));
  const fit = fitFor(dish)?.ids.filter((x) => known.has(x));
  const ids = (dish.id && data.pairings.byDishId[dish.id]) || (fit?.length ? fit : undefined) || (dish.dishType && data.pairings.byDishType[dish.dishType]) || [];
  const byId = new Map(data.sides.map((s) => [s.id, s]));
  const items: SpreadItem[] = [];
  for (const id of ids) {
    const side = byId.get(id);
    if (!side) continue;
    const missing = side.needs.filter((n) => !have.has(n));
    items.push({ side, status: missing.length ? 'missing' : 'have', missing });
  }
  return [...items.filter((i) => i.status === 'have'), ...items.filter((i) => i.status === 'missing')].slice(0, limit);
}

export interface SpreadPart extends SpreadItem { role: 'companion' | 'side' | 'optional' }

/** One reviewed library dish that could sit beside the anchor (shakshuka, an omelette, فول نابت...). */
export interface LibEntry { id: string; name: string; dishType?: string; mealTypes?: string[]; coreIds: string[]; reviewed?: boolean; hasContent?: boolean; servedAsIs?: boolean }
export interface Companion { id: string; name: string; missing: string[] }

/** Companion candidates from the library, ingredient-driven and rotated so one fridge does not always give the
 *  same spread. Only the meal's own dishes, never the anchor or its family. `allowMissing` is the caller's
 *  decision (the anchor is fully covered), and even then a candidate may miss at most one ingredient. */
export function companionsFor(
  library: LibEntry[],
  meal: string,
  anchor: { id?: string; dishType?: string },
  have: ReadonlySet<string>,
  seed: number,
  allowMissing: boolean,
  limit = 3,
): Companion[] {
  const fits = library
    .filter((d) => d.reviewed !== false && d.hasContent !== false)
    .filter((d) => !!d.mealTypes && d.mealTypes.includes(meal))
    .filter((d) => d.coreIds.length > 0)
    .filter((d) => d.id !== anchor.id)
    .filter((d) => !anchor.dishType || d.dishType !== anchor.dishType)
    .map((d) => ({ id: d.id, name: d.name, missing: d.coreIds.filter((i) => !have.has(i)) }))
    .filter((c) => c.missing.length === 0 || (allowMissing && c.missing.length === 1));
  const ready = fits.filter((c) => c.missing.length === 0).sort((a, b) => a.id.localeCompare(b.id));
  const short = fits.filter((c) => c.missing.length === 1).sort((a, b) => a.id.localeCompare(b.id));
  // A fully-covered companion always wins when one exists; the one-missing group is only the fallback
  // (main 2026-12-03: «one-missing stays the fallback, not the outcome when a covered option was excluded»).
  const ranked = ready.length ? ready : short;
  if (!ranked.length) return [];
  const start = ((seed % ranked.length) + ranked.length) % ranked.length;
  return [...ranked.slice(start), ...ranked.slice(0, start)].slice(0, limit);
}
const resolve = (data: SidesData, ids: string[], have: ReadonlySet<string>): SpreadItem[] => {
  const byId = new Map(data.sides.map((x) => [x.id, x]));
  const items: SpreadItem[] = [];
  for (const id of ids) {
    const side = byId.get(id);
    if (!side) continue;
    const missing = side.needs.filter((n) => !have.has(n));
    items.push({ side, status: missing.length ? 'missing' : 'have', missing });
  }
  return [...items.filter((i) => i.status === 'have'), ...items.filter((i) => i.status === 'missing')];
};
/** breakfast sides ordered by what suits the anchor: beans want fresh veg and tahini, eggs want veg, cheese and olives */
const BF: Record<string, string[]> = { legumes: ['tomato_cuke', 'tahini_salad', 'olives', 'pickles', 'white_cheese'], eggs: ['tomato_cuke', 'white_cheese', 'olives', 'tahini_salad', 'pickles'] };
const breakfastOrder = (ids: string[], dish: { dishType?: string }): string[] => { const pref = (dish.dishType && BF[dish.dishType]) || []; const rank = (id: string): number => { const i = pref.indexOf(id); return i < 0 ? 99 : i; }; return [...ids].sort((a, b) => rank(a) - rank(b)); };
/** The full «سفرة» for breakfast and dinner. Breakfast: the anchor (legumes) + one companion + two sides. Dinner: the hearty main + one salad or yogurt + an optional soup, shown only when the cook has it.
 *  Never padded: when the parts can't be filled the result is empty and the caller shows nothing. Other meals use sidesFor. */
export function spreadFor(
  data: SidesData,
  dish: { id?: string; name?: string; dishType?: string },
  meal: string | undefined,
  have: ReadonlySet<string>,
  companions: Companion[] = [],
): SpreadPart[] {
  const m = data.pairings.byMeal;
  if (meal === 'breakfast' && m?.breakfast) {
    const hasEgg = (dish.name ?? '').includes('بيض');
    // The companion is a library dish the cook can make when one fits (approved 2026-12-03); the fixed
    // sides stay as the plating layer. No library fit falls back to the old side-as-companion.
    const fromLibrary = companions[0];
    const comp = fromLibrary
      ? { side: { id: `lib:${fromLibrary.id}`, name: fromLibrary.name, kind: 'extra' as const, needs: [] }, status: (fromLibrary.missing.length ? 'missing' : 'have') as 'have' | 'missing', missing: fromLibrary.missing }
      : resolve(data, m.breakfast.companion.filter((id) => !(hasEgg && id === 'boiled_eggs')), have)[0];
    if (!comp) return [];
    const sides = resolve(data, breakfastOrder(m.breakfast.sides.filter((id) => id !== comp.side.id), dish), have).slice(0, 2);
    if (sides.length < 2) return [];
    return [{ ...comp, role: 'companion' }, ...sides.map((x) => ({ ...x, role: 'side' as const }))];
  }
  if (meal === 'dinner' && m?.dinner) {
    const fitIds = fitFor(dish)?.ids ?? [];
    const dn = m.dinner.sides;
    const salad = resolve(data, [...fitIds.filter((id) => dn.includes(id)), ...dn], have)[0];
    if (!salad) return [];
    const soup = resolve(data, m.dinner.optional, have).find((x) => x.status === 'have');
    const fromLibrary = companions[0];
    const comp: SpreadPart | null = fromLibrary
      ? { side: { id: `lib:${fromLibrary.id}`, name: fromLibrary.name, kind: 'extra', needs: [] }, status: fromLibrary.missing.length ? 'missing' : 'have', missing: fromLibrary.missing, role: 'companion' }
      : null;
    return [...(comp ? [comp] : []), { ...salad, role: 'side' as const }, ...(soup ? [{ ...soup, role: 'optional' as const }] : [])];
  }
  return sidesFor(data, dish, have, 4).map((x) => ({ ...x, role: 'side' as const }));
}
