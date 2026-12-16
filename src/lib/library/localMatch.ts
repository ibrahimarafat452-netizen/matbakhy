// On-phone matching (N4). When the server cannot be reached, the same matching code the server uses runs here
// against the cached library index and dish files, so a cook still ends on a dish. Order of fallbacks:
//   1. library match on the phone (index + dish files, served from the service worker cache when offline)
//   2. dishes already saved on the phone (recipe cache, favorites, history) - only when the index itself cannot be read
import type { GenerateRequest, Recipe } from '@/lib/recipe-engine/schema';
import { buildContext, type Context } from '@/lib/recipe-engine/validate';
import { dishTagsSchema, libraryIndexSchema, type LibraryIndexEntry } from '@/contract/library';
import { cachedRecipes, type StoredRecipe } from '@/services/storage';
import { closestLibrary, haveSet, missingLabels, multiLibrary, servePage, thinLibrary, zoneSort } from '../../../functions/_lib/library';
import { haramHit } from '../../../functions/_lib/enrich';
import { allowedOnMealRoute } from './dessertRule';
import { healthConditionText, healthVerdict, healthyEnough } from './healthVerdict';
import { getStoredDish } from './localStore';

/** Health comes from the reviewed classification v3, the same data the server reads (src/data/health.json): the verdict
 *  decides the «صحي» filter on the phone exactly as it does on the server, and a dish the review does not know keeps its
 *  tags untouched (never hidden by a verdict it does not have). */
const withVerdict = (e: LibraryIndexEntry): LibraryIndexEntry => {
  if (!healthVerdict(e.id)) return e;
  const { healthyCondition: _reviewed, ...rest } = e;
  const condition = healthConditionText(e.id);
  return { ...rest, healthy: healthyEnough(e.id), ...(condition ? { healthyCondition: condition } : {}) };
};

let indexCache: Promise<LibraryIndexEntry[]> | null = null;
/** The reviewed static index with preference tags merged in. Empty list when it cannot be loaded (and not cached, so the next call retries). */
export function loadLocalIndex(): Promise<LibraryIndexEntry[]> {
  if (!indexCache) {
    indexCache = (async () => {
      const res = await fetch('/library/index.json');
      if (!res.ok) throw new Error('index');
      const parsed = libraryIndexSchema.safeParse(await res.json());
      if (!parsed.success) throw new Error('index');
      let list = parsed.data;
      try {
        const t = await fetch('/library/tags.json');
        const tags = t.ok ? dishTagsSchema.safeParse(await t.json()) : null;
        if (tags?.success) { const by = new Map(tags.data.map((x) => [x.id, x])); list = list.map((e) => { const g = by.get(e.id); return withVerdict(g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy, ...(g.pg !== undefined ? { pg: g.pg } : {}), ...(g.min !== undefined ? { min: g.min } : {}), ...(g.economyReason !== undefined ? { economyReason: g.economyReason } : {}), ...(g.healthyCondition ? { healthyCondition: g.healthyCondition } : {}), ...(g.safetyNote ? { safetyNote: g.safetyNote } : {}), ...(g.essG !== undefined ? { essG: g.essG } : {}), ...(g.nonEssG !== undefined ? { nonEssG: g.nonEssG } : {}) } : e); }); }
      } catch { /* untagged */ }
      return list;
    })().catch((e) => { indexCache = null; throw e; });
  }
  return indexCache;
}
export const resetLocalIndex = (): void => { indexCache = null; };

const dishText = (r: Recipe): string => [r.name, r.description ?? '', ...r.ingredients.map((i) => i.name), ...r.steps.map((s) => s.instruction)].join(' ');

/** One stored dish from its file; null when missing, broken or not halal. */
export async function loadLocalDish(e: LibraryIndexEntry): Promise<Recipe | null> {
  try {
    // main 2026-12-16: the dish record comes from the device (IndexedDB, filled once by hydrateLibrary). The network read
    // stays as the fallback for a phone that has not stored the library yet.
    const stored = (await getStoredDish(e.id)) as { id?: string; recipe?: Recipe; dishType?: Recipe['dishType']; mealTypes?: string[] } | null;
    const j = stored ?? (await (async () => {
      const res = await fetch(`/library/dish/${encodeURIComponent(e.id)}.json`);
      if (!res.ok) return null;
      return (await res.json()) as { id?: string; recipe?: Recipe; dishType?: Recipe['dishType']; mealTypes?: string[] };
    })());
    if (!j) return null;
    const r = j.recipe;
    if (!r || !Array.isArray(r.steps) || !r.steps.length || !Array.isArray(r.ingredients)) return null;
    if (haramHit(dishText(r))) return null;
    const dishType = j.dishType ?? e.dishType ?? r.dishType;
    const mealType = r.mealType !== 'any' ? r.mealType : (j.mealTypes?.[0] ?? e.mealTypes?.[0] ?? r.mealType) as Recipe['mealType'];
    return { ...r, dishType, mealType, id: r.id ?? j.id ?? e.id, matchStatus: 'unknown' };
  } catch { return null; }
}


/** Library dishes for a request, strong matches first, then near ones marked as needing a small addition. Same functions as the server. */
export function matchOnPhone(req: GenerateRequest, index: LibraryIndexEntry[]): { strong: LibraryIndexEntry[]; near: LibraryIndexEntry[]; ctx: Context; dropped: string[]; ordered: LibraryIndexEntry[]; strongIds: Set<string> } {
  const ctx = buildContext(req);
  if (!ctx.selected.length || ctx.selected.every((s) => s.role === 'pantry')) return { strong: [], near: [], ctx, dropped: [], ordered: [], strongIds: new Set<string>() };
  // the same pool width the server uses, so both paths can carry nine and add six. serveUnreviewed matches production's
  // SERVE_UNREVIEWED="1" (main 2026-12-16): with false here the phone would hide dishes the server serves, and the two
  // paths would answer differently for the same fridge.
  const m = multiLibrary(ctx, index, true, 30, 30, req.preferences);
  const picks = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const have = haveSet(ctx);

  // the server's three steps, in the server's order: zones, then one dish per pick, then one stable sort on the finished
  // list. Without them the phone served a different page for the same fridge (measured 2026-12-11: lunch فراخ+رز+بصل led
  // with طاجن رز بالفراخ offline and فراخ مشوية online). Shared functions, so the two paths cannot drift apart again.
  const strongIds = new Set(m.strong.map((e) => e.id));
  // the server's own path: the score after the discount decides the order, so the pick hoist and the settle sort stay out
  // one order on both paths (Ibrahim 2026-12-13 via main): the same zoneSort the server runs, no separate ranking pass.
  const ordered = servePage(zoneSort([...m.strong, ...m.near], have, picks, ctx.mealType), ctx);
  let strong = ordered.filter((e) => strongIds.has(e.id));
  let near = ordered.filter((e) => !strongIds.has(e.id));
  // A chip is a filter here too (main 2026-12-05): the server answers an empty chip with «مفيش أكلة … بالمكونات دي» and no
  // dish, so the phone must not rescue the page with a closest-list the server would never serve (economy + seven picks came
  // back as three economy dishes with no chicken in them, because closestLibrary ranks a picked protein but never requires it).
  if (!strong.length && !near.length && !chipOn(req)) {
    const seen = new Set<string>();
    near = [...closestLibrary(ctx, index, false, 3, undefined, req.preferences), ...thinLibrary(ctx, index, false, 3, req.preferences)].filter((e) => !seen.has(e.id) && !!seen.add(e.id)).slice(0, 3);
  }
  strong = strong.slice(0, 30);
  // a chip the three-way combination had no dish for, so the screen can name it (owner 2026-12-05: never dropped in silence)
  // the whole served list in the server's own order: the phone rotates this, never a re-split of it (a near miss the
  // spread hoisted above a ready dish keeps its place, exactly as the server serves it)
  return { strong, near: near.slice(0, 30), ctx, dropped: m.dropped, ordered, strongIds };
}

/** Dishes already on the phone, newest first, that fit the meal when possible. `exclude` is the names already shown:
 *  the same exclusion the matcher applies, so «غيّرها» can never be handed a card it already has (main 2026-12-06). */
export function savedDishes(meal?: string, limit = 3, exclude: readonly string[] = []): Recipe[] {
  // A dessert saved on the phone is not a meal answer either (owner 2026-12-05): the fallback keeps the same rule.
  const skip = new Set(exclude.map((n) => (n ?? '').trim()));
  const all = cachedRecipes().filter((r) => Array.isArray(r.steps) && r.steps.length && !skip.has((r.name ?? '').trim()) && !haramHit(dishText(r as Recipe)) && allowedOnMealRoute(r));
  const fit = meal && meal !== 'any' ? all.filter((r) => r.mealType === meal || r.mealType === 'any') : all;
  return ((fit.length ? fit : all) as StoredRecipe[]).slice(-limit).reverse() as Recipe[];
}

const chipOn = (req: GenerateRequest): boolean => !!(req.preferences?.healthy || req.preferences?.quick || req.preferences?.economy);

/** The offline answer for a request: phone-side library match; saved dishes only when the index cannot be read; else null. */
export async function generateOnPhone(req: GenerateRequest): Promise<{ recipes: Recipe[]; source: 'library' | 'saved'; prefsDropped?: string[] } | null> {
  try {
    const index = await loadLocalIndex();
    const { ctx, dropped, ordered, strongIds } = matchOnPhone(req, index);
    const have = haveSet(ctx);
    const out: Recipe[] = [];
    // one list in tier order (ready, missing one, missing two), more of the cook's real picks first inside a tier, and the
    // same day rotation the server applies, so the phone offline answers match what the server would have served
    for (const e of ordered) {
      const r = await loadLocalDish(e);
      if (!r) continue;
      // the reviewed condition travels with the dish on the phone path too, from the same tags.json (main 2026-12-06)
      const withCond = e.healthyCondition || e.safetyNote ? { ...r, ...(e.healthyCondition ? { healthyCondition: e.healthyCondition } : {}), ...(e.safetyNote ? { safetyNote: e.safetyNote } : {}) } : r;
      if (strongIds.has(e.id)) out.push(withCond);
      else out.push({ ...withCond, matchStatus: 'needs_small_addition', matchedIngredients: e.coreIds.filter((id) => have.has(id)), optionalAdditions: missingLabels(e, have) });
      if (out.length >= 15) break; // the same page the server serves (5 pages of 3), so offline shows the same count as online
    }
    if (out.length) return { recipes: out, source: 'library', ...(dropped.length ? { prefsDropped: dropped } : {}) };
    // A chip is a filter: with one on, nothing fits is a real answer (an empty list), never a saved dish nobody tagged.
    // main 2026-12-06 (Ibrahim via main, QA): and it is the answer with no chip on too. The index was read and it holds
    // nothing for these picks, so the screen says «مفيش أكلة بالمكونات دي». A dish saved on the phone from an earlier
    // session ignores the picks entirely - dinner عيش alone came back as شوربة طماطم بالريحان, a dish with neither bread
    // nor milk - and «غيّرها» then served the rest of that unrelated cache. Saved dishes stay the last resort below, for
    // the case this catch covers: the index itself cannot be read.
    return { recipes: [], source: 'library' };
  } catch { /* index not cached: saved dishes are all we have */ }
  if (chipOn(req)) return null;
  // the exclusion list is honoured here too: with every saved dish already shown, «غيّرها» gets nothing rather than the
  // same card again (main 2026-12-06: no inert press, the screen says the choices are used up)
  const saved = savedDishes(req.mealType, 3, req.excludedRecipeNames ?? []);
  return saved.length ? { recipes: saved, source: 'saved' } : null;
}
