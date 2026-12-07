import { fuzzyMatchCatalog, matchCatalog } from '@/lib/ingredients/taxonomy';

/** Ibrahim via main 2026-12-07 (8:43pm, his final word): two groups only - «موجود» for what he picked in the fridge plus
 *  the kitchen staples the app assumes (pantryStore), «ناقص» for the rest. The «من أساسيات المطبخ» group is gone from the
 *  display, and nothing reads the dish file's own ingredientType any more: the split comes from pantryStore and the fridge
 *  choice alone. With nothing picked in the fridge there is no «ناقص» group and no groups at all: one plain list, as before. */
export type IngredientGroupKey = 'all' | 'have' | 'miss';

/** Which group one ingredient falls in. The id comes from the catalog, so «فرخة (أو أوراك)» and «فراخ» land together;
 *  an ingredient the catalog does not know can only be missing (it can never be claimed as a staple). */
/** The catalog id behind a written name. The library writes «فرخة (أو أوراك)» and the catalog calls it «فراخ», so the
 *  whole name is tried first and then each word of it: without this a fridge chicken never met the dish's chicken. */
export function catalogIdOf(name: string): string | undefined {
  const direct = matchCatalog(name) ?? fuzzyMatchCatalog(name);
  if (direct) return direct.id;
  for (const w of name.replace(/[()،,]/g, ' ').split(/\s+/)) {
    if (w.length < 3) continue;
    const hit = matchCatalog(w) ?? fuzzyMatchCatalog(w);
    if (hit) return hit.id;
  }
  return undefined;
}

export function groupOf(name: string, selectedIds: Set<string>, pantryIds: Set<string>): Exclude<IngredientGroupKey, 'all'> {
  const id = catalogIdOf(name);
  // a staple counts as موجود whether or not the cook ticked it: salt and oil are in the kitchen, not on the list
  if (id && (selectedIds.has(id) || pantryIds.has(id))) return 'have';
  return 'miss';
}

export function groupIngredients<T extends { name: string }>(
  items: T[], selectedIds: Iterable<string>, pantryIds: Iterable<string>,
): { key: IngredientGroupKey; items: T[] }[] {
  const sel = new Set(selectedIds);
  // no fridge choice = nothing to call missing: the list stays one block, in the order the recipe wrote it
  if (sel.size === 0) return [{ key: 'all', items }];
  const pan = new Set(pantryIds);
  const out: { key: IngredientGroupKey; items: T[] }[] = [];
  for (const key of ['have', 'miss'] as const) {
    const g = items.filter((x) => groupOf(x.name, sel, pan) === key);
    if (g.length) out.push({ key, items: g });
  }
  return out;
}
