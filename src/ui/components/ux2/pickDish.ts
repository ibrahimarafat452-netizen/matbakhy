import type { Recipe } from '@/lib/recipe-engine/schema';
import { widenByPrefs, type PrefFlags } from '@/contract/library';
import { loadTags } from '@/lib/library/tags';
import { loadLocalDish, savedDishes } from '@/lib/library/localMatch';
import { readRecent } from '../../hooks/recentDishes';

type PickEntry = { id: string; name?: string; reviewed?: boolean; hasContent?: boolean; mealTypes?: string[]; cuisine?: string };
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

/** The pool a surprise draws from: dishes with content, fitting the meal when any do, minus dishes shown recently
 *  (only while something else is left, so the pool is never emptied by the recent list). Pure, so it is unit tested. */
export function surprisePool<T extends PickEntry>(idx: T[], meal: string, recent: string[] = []): T[] {
  const withContent = idx.filter((d) => d.hasContent === true); // the reviewed badge is display only (2026-12-04): any dish with a recipe can be the surprise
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
  if (!pool.length) return undefined;
  const groups = {
    foreign: pool.filter((d) => !isEgyptianDish(d)),
    egyptian: pool.filter((d) => isEgyptianDish(d) && !isFamousEgyptian(d)),
    famous: pool.filter(isFamousEgyptian),
  };
  const keys = (Object.keys(groups) as (keyof typeof groups)[]).filter((k) => groups[k]!.length > 0);
  const total = keys.reduce((sum, k) => sum + SURPRISE_MIX[k], 0);
  let r = rand() * total;
  let chosen = keys[keys.length - 1]!;
  for (const k of keys) { r -= SURPRISE_MIX[k]; if (r <= 0) { chosen = k; break; } }
  const group = groups[chosen]!;
  return group[Math.floor(rand() * group.length)]!;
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
