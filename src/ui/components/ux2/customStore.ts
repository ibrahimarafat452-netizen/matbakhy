import { useSyncExternalStore } from 'react';
import { resolveInput } from '@/lib/ingredients/taxonomy';

/** Ingredients the visitor typed in because the fridge had no tile for them. Device-local. The id is the engine's own custom id
 *  (custom:<normalized name>), so a typed name reaches the matcher exactly like any other custom ingredient. */
export interface CustomIng { id: string; nameAr: string }
const KEY = 'matbakhy:ux2:custom:v1';
const MAX = 40;
const read = (): CustomIng[] => {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(j) ? j.filter((x): x is CustomIng => !!x && typeof (x as CustomIng).id === 'string' && typeof (x as CustomIng).nameAr === 'string').slice(0, MAX) : [];
  } catch { return []; }
};
let cache: CustomIng[] | null = null;
const subs = new Set<() => void>();
const get = (): CustomIng[] => (cache ??= read());
const save = (l: CustomIng[]) => { cache = l; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* session only */ } subs.forEach((f) => f()); };
export type AddResult = { ok: true; ing: CustomIng; known: boolean } | { ok: false; reason: 'empty' | 'long' | 'exists' | 'full' };
/** A typed name is compared with the ingredient library first (names, aliases, spelling variants such as ة/ه, أ/إ/آ/ا, ى/ي).
 *  A known ingredient is added under its REAL library id and name (known: true); only a name with no match becomes a custom ingredient. */
export function addCustom(raw: string): AddResult {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, reason: 'empty' };
  if (name.length > 40) return { ok: false, reason: 'long' };
  const r = resolveInput(name, {});
  if (r.kind === 'invalid') return { ok: false, reason: 'empty' };
  const ing: CustomIng = r.kind === 'catalog' ? { id: r.ingredient.id, nameAr: r.ingredient.nameAr } : { id: r.id, nameAr: r.nameAr };
  const cur = get();
  if (cur.some((c) => c.id === ing.id)) return { ok: false, reason: 'exists' };
  if (cur.length >= MAX) return { ok: false, reason: 'full' };
  save([...cur, ing]);
  return { ok: true, ing, known: r.kind === 'catalog' };
}
export const removeCustom = (id: string): void => save(get().filter((c) => c.id !== id));
export const getCustom = get;
export const useCustom = (): CustomIng[] => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, get, () => []);
