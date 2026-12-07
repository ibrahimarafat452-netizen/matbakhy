import { fuzzyMatchCatalog, matchCatalog } from '@/lib/ingredients/taxonomy';

/** The catalog id behind a written name. The library writes «فرخة (أو أوراك)» and the catalog calls it «فراخ», so the whole
 *  name is tried first and then each word of it. */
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

/** Ibrahim via main 2026-12-07 (9:10pm): the cook screen shows one plain list and puts what he does not have at the end under
 *  «ناقص». Missing means neither picked in the fridge nor one of the kitchen staples he still has (pantryStore, his edits
 *  respected). An ingredient the catalog does not know can only be missing - it is never claimed as a staple. */
export function isMissing(name: string, selectedIds: Set<string>, pantryIds: Set<string>): boolean {
  const id = catalogIdOf(name);
  return !id || !(selectedIds.has(id) || pantryIds.has(id));
}
