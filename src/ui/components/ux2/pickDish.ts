import type { Recipe } from '@/lib/recipe-engine/schema';
import { widenByPrefs, type PrefFlags } from '@/contract/library';
import { loadTags } from '@/lib/library/tags';
import { loadLocalDish, savedDishes } from '@/lib/library/localMatch';
import { allowedOnMealRoute } from '@/lib/library/dessertRule';
import { readRecent } from '../../hooks/recentDishes';

type PickEntry = { id: string; name?: string; reviewed?: boolean; hasContent?: boolean; mealTypes?: string[]; cuisine?: string; dishType?: string | null };
/** Egyptian by its own tag. Origin is never reassigned to move a dish between groups (owner rule 2026-12-04). */
export const isEgyptianDish = (d: { cuisine?: string }): boolean => d.cuisine === 'مصري' || d.cuisine === 'egyptian';

/** The owner's «famous» Egyptian staples (via main 2026-12-04): the dishes everybody already knows. They stay in the
 *  surprise, they are just never the majority of it. One hand-edited list; it says nothing about a dish's origin. */
const FAMOUS_EGYPTIAN: RegExp[] = [
  /كشري|كشرى/, /محشي|محشى/, /ملوخي/, /فت[ةه]/, /بامية/, /مسقعة/, /رقاق/, /بشاميل/, /فسيخ/, /كوارع/, /ممبار/,
  /طعمي[ةه]|فلافل/, /فول مدمس|فول بالزيت/, /كبدة/, /حواوشي/, /صيادية/, /كبيبة/, /بط محمر/, /حمام محشي/, /ورق عنب/,
  /أم علي|ام علي/, /بسبوسة/, /كنافة/, /رز بلبن|أرز بلبن/, /شكشوكة/, /بيض بالبسطرمة/,
];
export const isFamousEgyptian = (d: PickEntry): boolean => isEgyptianDish(d) && FAMOUS_EGYPTIAN.some((re) => re.test(d.name ?? ''));

/** How the surprise leans (owner, final wording 2026-12-04): most of what it serves is foreign or Egyptian-but-not-famous;
 *  the famous staples are allowed, never the majority. A weighting, not a filter: every dish stays eligible. */
export const SURPRISE_MIX = { foreign: 0.6, egyptian: 0.3, famous: 0.1 } as const;

/** Most surprises should be lunch (owner via main 2026-12-04): lunch 60%, dinner 20%, breakfast 15%, snack 5%.
 *  Applied on top of the cuisine mix, which then runs inside whichever meal was picked. A meal with an empty pool
 *  drops out and the rest is renormalised, so the surprise never goes empty and a country is never used as a filter. */
export const MEAL_MIX = { lunch: 0.6, dinner: 0.2, breakfast: 0.15, snack: 0.05 } as const;
export type SurpriseMeal = keyof typeof MEAL_MIX;
const MEALS = Object.keys(MEAL_MIX) as SurpriseMeal[];
/** A dish with no meal tags fits every meal, so it can appear in any bucket. */
const mealsOf = (d: PickEntry): SurpriseMeal[] => (d.mealTypes && d.mealTypes.length ? (d.mealTypes as SurpriseMeal[]).filter((m) => (MEALS as string[]).includes(m)) : MEALS);

/** Weighted choice over the buckets that are not empty. Undefined only when every bucket is empty. */
function weightedBucket<T>(buckets: Record<string, T[]>, weights: Record<string, number>, rand: () => number): T[] | undefined {
  const keys = Object.keys(buckets).filter((k) => buckets[k]!.length > 0);
  if (!keys.length) return undefined;
  const total = keys.reduce((sum, k) => sum + (weights[k] ?? 0), 0);
  if (total <= 0) return buckets[keys[0]!];
  let r = rand() * total;
  for (const k of keys) { r -= weights[k] ?? 0; if (r <= 0) return buckets[k]!; }
  return buckets[keys[keys.length - 1]!];
}

/** The pool a surprise draws from: dishes with content, fitting the meal when any do, minus dishes shown recently
 *  (only while something else is left, so the pool is never emptied by the recent list). Pure, so it is unit tested. */
export function surprisePool<T extends PickEntry>(idx: T[], meal: string, recent: string[] = []): T[] {
  // the reviewed badge is display only (2026-12-04): any dish with a recipe can be the surprise - except a dessert, which
  // is a name-search dish only (owner 2026-12-05, one switch in src/lib/library/dessertRule.ts)
  // main 2026-12-16 (Ibrahim via main): a salad or a dip is never a surprise. Fixed exclusion, not a weight.
  const withContent = idx.filter((d) => d.hasContent === true && allowedOnMealRoute(d) && d.dishType !== 'salad' && d.dishType !== 'dip');
  const fit = withContent.filter((d) => !d.mealTypes || d.mealTypes.includes(meal));
  const base = fit.length ? fit : withContent;
  const seen = new Set(recent);
  const fresh = base.filter((d) => !d.name || !seen.has(d.name));
  return fresh.length ? fresh : base;
}

/** One pick from the pool, leaning the way the owner asked: 60% foreign, 30% Egyptian and not famous, 10% famous.
 *  A group emptied by the meal or recent filters drops out and the rest is renormalised, so the surprise never goes
 *  empty and never falls back to a country filter. Pure (rand is injected), so it is unit tested. */
export function surprisePick<T extends PickEntry>(pool: T[], rand: () => number = Math.random): T | undefined {
  return surprisePickDetailed(pool, rand)?.dish;
}

/** The pick plus why it came out that way (meal and cuisine group), so a test can measure the served distribution. */
export function surprisePickDetailed<T extends PickEntry>(pool: T[], rand: () => number = Math.random): { dish: T; meal: SurpriseMeal; cuisine: 'foreign' | 'egyptian' | 'famous' } | undefined {
  if (!pool.length) return undefined;
  // 1) the meal: lunch first, dinner next, then breakfast, then snack
  const mealBuckets: Record<string, T[]> = { lunch: [], dinner: [], breakfast: [], snack: [] };
  for (const d of pool) for (const m of mealsOf(d)) mealBuckets[m]!.push(d);
  const mealPool = weightedBucket(mealBuckets, MEAL_MIX, rand) ?? pool;
  const meal = (MEALS.find((m) => mealBuckets[m] === mealPool) ?? 'lunch') as SurpriseMeal;
  // 2) the cuisine, inside that meal: 60% foreign, 30% Egyptian and not famous, 10% famous
  const groups = {
    foreign: mealPool.filter((d) => !isEgyptianDish(d)),
    egyptian: mealPool.filter((d) => isEgyptianDish(d) && !isFamousEgyptian(d)),
    famous: mealPool.filter(isFamousEgyptian),
  };
  const keys = (Object.keys(groups) as (keyof typeof groups)[]).filter((k) => groups[k]!.length > 0);
  const total = keys.reduce((sum, k) => sum + SURPRISE_MIX[k], 0);
  let r = rand() * total;
  let chosen = keys[keys.length - 1]!;
  for (const k of keys) { r -= SURPRISE_MIX[k]; if (r <= 0) { chosen = k; break; } }
  const group = groups[chosen]!;
  return { dish: group[Math.floor(rand() * group.length)]!, meal, cuisine: chosen };
}

/** A random reviewed library dish for the meal, not shown recently. No server call: index and dish files come from the
 *  static assets (the service worker has them offline). When they cannot load, a dish already saved on the phone is used. */
export async function pickLibraryRecipe(meal: string, prefs?: PrefFlags, rand: () => number = Math.random): Promise<Recipe | null> {
  const recent = readRecent();
  try {
    const idx = (await (await fetch('/library/index.json')).json()) as PickEntry[];
    let pool = surprisePool(idx, meal, recent);
    if (prefs && (prefs.healthy || prefs.quick || prefs.economy)) {
      // selected preferences filter the pool through the tag data (AND); too few fits widen it step by step
      const tags = await loadTags();
      pool = widenByPrefs(pool.map((d) => ({ d, healthy: tags.get(d.id)?.healthy, quick: tags.get(d.id)?.quick, economy: tags.get(d.id)?.economy })), prefs, 3).items.map((x) => x.d);
    }
    for (let tries = 0; tries < 6 && pool.length; tries++) {
      const d = surprisePick(pool, rand)!;
      pool = pool.filter((x) => x.id !== d.id);
      const r = await loadLocalDish(d as never);
      if (r) return r;
    }
  } catch { /* index not reachable: saved dishes below */ }
  const saved = savedDishes(meal, 20);
  const fresh = saved.filter((r) => !recent.includes(r.name));
  const from = fresh.length ? fresh : saved;
  return from.length ? from[Math.floor(rand() * from.length)]! : null;
}

/** One stored dish by its library id (the daily challenge opens its dish directly). */
export async function libraryRecipeById(id: string): Promise<Recipe | null> {
  try {
    const res = await fetch(`/library/dish/${encodeURIComponent(id)}.json`);
    if (!res.ok) return null;
    const j = (await res.json()) as { id?: string; recipe?: Recipe };
    return j.recipe && Array.isArray(j.recipe.steps) && j.recipe.steps.length ? { ...j.recipe, id: j.recipe.id ?? j.id ?? id } : null;
  } catch { return null; }
}
