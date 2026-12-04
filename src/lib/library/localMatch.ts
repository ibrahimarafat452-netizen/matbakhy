// On-phone matching (N4). When the server cannot be reached, the same matching code the server uses runs here
// against the cached library index and dish files, so a cook still ends on a dish. Order of fallbacks:
//   1. library match on the phone (index + dish files, served from the service worker cache when offline)
//   2. dishes already saved on the phone (recipe cache, favorites, history)
import type { GenerateRequest, Recipe } from '@/lib/recipe-engine/schema';
import { buildContext, type Context } from '@/lib/recipe-engine/validate';
import { dishTagsSchema, libraryIndexSchema, type LibraryIndexEntry } from '@/contract/library';
import { getById } from '@/lib/ingredients/taxonomy';
import { cachedRecipes, type StoredRecipe } from '@/services/storage';
import { closestLibrary, haveSet, multiLibrary, thinLibrary } from '../../../functions/_lib/library';
import { haramHit } from '../../../functions/_lib/enrich';
import { rankDishes } from '../../../functions/_lib/scoring';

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
        if (tags?.success) { const by = new Map(tags.data.map((x) => [x.id, x])); list = list.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; }); }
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
    const res = await fetch(`/library/dish/${encodeURIComponent(e.id)}.json`);
    if (!res.ok) return null;
    const j = (await res.json()) as { id?: string; recipe?: Recipe; dishType?: Recipe['dishType']; mealTypes?: string[] };
    const r = j.recipe;
    if (!r || !Array.isArray(r.steps) || !r.steps.length || !Array.isArray(r.ingredients)) return null;
    if (haramHit(dishText(r))) return null;
    const dishType = j.dishType ?? e.dishType ?? r.dishType;
    const mealType = r.mealType !== 'any' ? r.mealType : (j.mealTypes?.[0] ?? e.mealTypes?.[0] ?? r.mealType) as Recipe['mealType'];
    return { ...r, dishType, mealType, id: r.id ?? j.id ?? e.id, matchStatus: 'unknown' };
  } catch { return null; }
}

const coreName = (id: string): string => (id.startsWith('custom:') ? id.slice(7) : getById(id)?.nameAr ?? id);

/** Library dishes for a request, strong matches first, then near ones marked as needing a small addition. Same functions as the server. */
export function matchOnPhone(req: GenerateRequest, index: LibraryIndexEntry[]): { strong: LibraryIndexEntry[]; near: LibraryIndexEntry[]; ctx: Context } {
  const ctx = buildContext(req);
  if (!ctx.selected.length || ctx.selected.every((s) => s.role === 'pantry')) return { strong: [], near: [], ctx };
  const m = multiLibrary(ctx, index, false, 8, 6, req.preferences);
  const picks = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const g = rankDishes([...m.strong, ...m.near], haveSet(ctx), picks);
  const ordered = [...g.most, ...g.some, ...g.few];
  const strongIds = new Set(m.strong.map((e) => e.id));
  let strong = ordered.filter((e) => strongIds.has(e.id));
  let near = ordered.filter((e) => !strongIds.has(e.id));
  if (!strong.length && !near.length) {
    const seen = new Set<string>();
    near = [...closestLibrary(ctx, index, false, 3, true), ...thinLibrary(ctx, index, false, 3)].filter((e) => !seen.has(e.id) && !!seen.add(e.id)).slice(0, 3);
  }
  strong = strong.slice(0, 8);
  return { strong, near: near.slice(0, 6), ctx };
}

/** Dishes already on the phone, newest first, that fit the meal when possible. */
export function savedDishes(meal?: string, limit = 3): Recipe[] {
  const all = cachedRecipes().filter((r) => Array.isArray(r.steps) && r.steps.length && !haramHit(dishText(r as Recipe)));
  const fit = meal && meal !== 'any' ? all.filter((r) => r.mealType === meal || r.mealType === 'any') : all;
  return ((fit.length ? fit : all) as StoredRecipe[]).slice(-limit).reverse() as Recipe[];
}

/** The offline answer for a request: phone-side library match, else saved dishes, else null. */
export async function generateOnPhone(req: GenerateRequest): Promise<{ recipes: Recipe[]; source: 'library' | 'saved' } | null> {
  try {
    const index = await loadLocalIndex();
    const { strong, near, ctx } = matchOnPhone(req, index);
    const have = haveSet(ctx);
    const out: Recipe[] = [];
    for (const e of [...strong, ...near]) {
      const r = await loadLocalDish(e);
      if (!r) continue;
      if (strong.includes(e)) out.push(r);
      else out.push({ ...r, matchStatus: 'needs_small_addition', matchedIngredients: e.coreIds.filter((id) => have.has(id)), optionalAdditions: e.coreIds.filter((id) => !have.has(id)).map(coreName) });
      if (out.length >= 6) break;
    }
    if (out.length) return { recipes: out, source: 'library' };
  } catch { /* index not cached: fall through to saved dishes */ }
  const saved = savedDishes(req.mealType);
  return saved.length ? { recipes: saved, source: 'saved' } : null;
}
