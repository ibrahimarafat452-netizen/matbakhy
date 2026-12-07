import { useSyncExternalStore } from 'react';
import { resolveInput, CATALOG, type Category } from '@/lib/ingredients/taxonomy';
import { normalizeText, stripArticle } from '@/lib/ingredients/normalize';
import { FOOD_WORDS } from '@/lib/ingredients/vocab';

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
export type AddResult =
  | { ok: true; ing: CustomIng; known: boolean }
  | { ok: false; reason: 'empty' | 'long' | 'exists' | 'full' | 'unknown'; suggestion?: string }
  | { ok: false; reason: 'unclear'; options: string[] };

/** A word that names a whole shelf, not an ingredient (Ibrahim via main 2026-12-07). «خضار» used to become «خيار» through
 *  the typo matcher - one letter away - and get added silently. A shelf word is never added: the screen asks «تقصد إيه؟»
 *  and offers the shelf's own ingredients. Nothing is substituted silently, even when the match looks single. */
const SHELF: Record<string, Category | 'fruit'> = {
  'خضار': 'vegetables', 'خضروات': 'vegetables', 'خضره': 'vegetables', 'خضراوات': 'vegetables',
  'فاكهه': 'fruit', 'فواكه': 'fruit', 'فاكهة': 'fruit',
  'لحوم': 'protein', 'لحوم حمرا': 'protein', 'بروتين': 'protein', 'دواجن': 'protein', 'طيور': 'protein',
  'اجبان': 'dairy', 'البان': 'dairy', 'منتجات البان': 'dairy',
  'نشويات': 'carbs', 'بقوليات': 'carbs', 'مكسرات': 'extras', 'توابل': 'extras', 'بهارات': 'extras',
};
const SHELF_MAX = 6;
function shelfOptions(shelf: Category | 'fruit'): string[] {
  const pool = CATALOG.filter((i) => (i.role === 'main' || i.role === 'secondary') && i.category !== 'extras');
  const names = shelf === 'fruit'
    ? pool.filter((i) => /ليمون|برتقان|تفاح|موز|مانجا|فراول|عنب|جواف|بطيخ|خوخ|مشمش|رمان|تين|بلح|كمثرى|اناناس|كيوي/.test(normalizeText(i.nameAr))).map((i) => i.nameAr)
    : pool.filter((i) => i.category === shelf).map((i) => i.nameAr);
  return names.slice(0, SHELF_MAX);
}
/** A typed name is compared with the ingredient library first (names, aliases, spelling variants such as ة/ه, أ/إ/آ/ا, ى/ي).
 *  A known ingredient is added under its REAL library id and name (known: true); only a name with no match becomes a custom ingredient. */
const edit1 = (a: string, b: string): boolean => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
};
/** A name with no catalog match is kept only when it looks like a food word: a known word from the dish library (or a catalog name), or one letter away from one («بطاطا» -> «بطاطس»).
 *  Gibberish («زززقق») is turned away with a nudge instead of becoming a dead-end pick (QA 3 item 2). */
export function plausibleFood(name: string): { ok: boolean; suggestion?: string } {
  const words = (normalizeText(name).match(/[\u0621-\u064A]+/g) ?? []).map((w) => stripArticle(w)).filter((w) => w.length >= 2);
  if (!words.length) return { ok: false };
  let suggestion: string | undefined;
  for (const w of words) {
    if (FOOD_WORDS.has(w)) return { ok: true };
    if (w.length >= 4) for (const k of FOOD_WORDS) if (edit1(w, k)) { suggestion ??= k; break; }
  }
  if (suggestion) { const c = CATALOG.find((x) => normalizeText(x.nameAr).includes(suggestion!)); return { ok: false, suggestion: c?.nameAr ?? suggestion }; }
  return { ok: false };
}
export function addCustom(raw: string): AddResult {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, reason: 'empty' };
  if (name.length > 40) return { ok: false, reason: 'long' };
  // a shelf word asks before it adds anything
  const shelf = SHELF[normalizeText(name)] ?? SHELF[stripArticle(normalizeText(name))];
  if (shelf) {
    const options = shelfOptions(shelf);
    return options.length ? { ok: false, reason: 'unclear', options } : { ok: false, reason: 'unknown' };
  }
  const r = resolveInput(name, {});
  if (r.kind === 'invalid') return { ok: false, reason: 'empty' };
  if (r.kind !== 'catalog') { const p = plausibleFood(name); if (!p.ok) return { ok: false, reason: 'unknown', suggestion: p.suggestion }; }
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
