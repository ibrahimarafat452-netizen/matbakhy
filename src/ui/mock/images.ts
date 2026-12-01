// Local, license-checked photos (see LICENSES.md). Swap this file to change photography.
import type { Recipe } from '../contract';
import { matchCatalog } from '../../lib/ingredients/taxonomy';

const dish = (n: string, count: number) => Array.from({ length: count }, (_, i) => `/img/dishes/${n}-${i + 1}.webp`);
export const DISH_PHOTOS = {
  shakshuka: dish('shakshuka', 3), koshari: dish('koshari', 3), molokhia: dish('molokhia', 2), lentil: dish('lentil-soup', 3),
  mahshi: dish('mahshi', 3), bechamel: dish('bechamel-pasta', 3), omelette: dish('omelette', 3), riceChicken: dish('rice-chicken', 3),
};
const P = DISH_PHOTOS;
/** dishType -> >= 3 local images (contract v1.1), picked by a stable hash of the recipe name */
const pool = (t: string) => [1, 2, 3].map((i) => `/img/pool/${t}-${i}.webp`);
export const DISH_TYPE_POOL: Record<Recipe['dishType'], string[]> = Object.fromEntries(
  ['stew', 'grill', 'stuffed', 'pastry', 'soup', 'generic', 'fried', 'dip', 'sandwich', 'salad', 'eggs', 'dessert', 'pasta', 'legumes', 'rice', 'fish'].map((t) => [t, pool(t)]),
) as Record<Recipe['dishType'], string[]>;
export function hashString(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/**
 * Honest photo matching. Each pool photo shows one specific thing (checked by eye), so it may only illustrate a
 * recipe that really contains that thing. A pool photo is shown when the recipe's catalog ingredient ids satisfy the
 * photo's tag: `all` ids must be present, at least one of `any`, none of `not`. Otherwise (no honest match) the
 * neutral illustrated placeholder is used. Photos nobody can vouch for (salad-3, generic-1/3, pastry-1/2, dip-1)
 * are never used. Mismatch seen in review: a boiled-beef stew photo on a baked chicken-and-potato dish.
 */
interface Tag { all?: string[]; any?: string[]; not?: string[] }
const MEAT = ['beef', 'minced_beef', 'chicken', 'fish', 'tuna'];
export const PHOTO_TAGS: Record<string, Tag> = {
  'stew-1': { any: ['beef', 'minced_beef'] }, 'stew-2': { any: ['beef', 'minced_beef'] }, 'stew-3': { any: ['beef', 'minced_beef'] },
  'grill-1': { any: ['beef', 'minced_beef'] }, 'grill-2': { any: ['beef', 'minced_beef'] }, 'grill-3': { any: ['beef', 'minced_beef'] },
  'rice-1': { all: ['rice'], not: MEAT }, 'rice-2': { all: ['rice'], any: ['beef', 'minced_beef'] }, 'rice-3': { all: ['rice', 'chicken'] },
  'fried-1': { all: ['chicken'] }, 'fried-2': { all: ['chicken'] }, 'fried-3': { all: ['chicken'] },
  'generic-2': { all: ['molokhia'] },
  'stuffed-1': { all: ['eggplant'] }, 'stuffed-2': { all: ['tomato'] }, 'stuffed-3': { all: ['tomato'] },
  'legumes-1': { any: ['lentils', 'chickpeas', 'fava'] }, 'legumes-2': { all: ['fava'] }, 'legumes-3': { any: ['fava', 'lentils'] },
  'pastry-3': { any: ['beef', 'minced_beef'] },
  'eggs-1': { all: ['eggs', 'tomato'] }, 'eggs-2': { all: ['eggs', 'tomato'] }, 'eggs-3': { all: ['eggs'] },
  'pasta-1': { all: ['pasta'], any: ['beef', 'minced_beef'] }, 'pasta-2': { all: ['pasta'], any: ['beef', 'minced_beef'] }, 'pasta-3': { all: ['pasta'], any: ['beef', 'minced_beef'] },
  'fish-1': { all: ['fish'] }, 'fish-2': { all: ['fish'] }, 'fish-3': { all: ['fish'] },
  'soup-1': { all: ['lentils'] }, 'soup-2': { any: ['carrot', 'potato', 'zucchini'] }, 'soup-3': { all: ['carrot'] },
  'salad-1': { all: ['cucumber'] }, 'salad-2': { all: ['tomato'] },
  'sandwich-1': { any: ['fava', 'chickpeas'] }, 'sandwich-2': { any: ['chicken', 'beef', 'minced_beef'] }, 'sandwich-3': { any: ['white_cheese', 'romi_cheese', 'mozzarella'] },
  'dip-2': { all: ['eggplant'] }, 'dip-3': { any: ['chickpeas', 'tahini'] },
  'dessert-1': { all: ['flour'] }, 'dessert-2': { all: ['flour'] }, 'dessert-3': { all: ['flour'] },
};
/** Neutral illustrated placeholder (inline SVG, no external file, nothing to credit). */
export const PLACEHOLDER_IMAGE = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#efe6d3"/><circle cx="200" cy="150" r="86" fill="#f8f2e4" stroke="#c9b98f" stroke-width="6"/><circle cx="200" cy="150" r="58" fill="none" stroke="#d9cba4" stroke-width="4"/><path d="M96 238h208" stroke="#c9b98f" stroke-width="6" stroke-linecap="round"/><path d="M168 70c0-14 12-14 12-28M200 66c0-14 12-14 12-28M232 70c0-14 12-14 12-28" fill="none" stroke="#c9b98f" stroke-width="5" stroke-linecap="round"/></svg>',
);
export const isPlaceholder = (src: string): boolean => src === PLACEHOLDER_IMAGE;
export function photoMatches(file: string, ids: ReadonlySet<string>): boolean {
  const tag = PHOTO_TAGS[file];
  if (!tag) return false;
  return (tag.all ?? []).every((i) => ids.has(i)) && (!tag.any || tag.any.some((i) => ids.has(i))) && !(tag.not ?? []).some((i) => ids.has(i));
}
export function recipeImage(r: { name: string; dishType: Recipe['dishType']; id?: string; ingredients?: { name: string }[] }): string {
  const exact = EXACT[r.id ?? ''];
  if (exact) return exact;
  const ids = new Set((r.ingredients ?? []).map((i) => matchCatalog(i.name)?.id).filter((x): x is string => !!x));
  const ok = [1, 2, 3].filter((n) => photoMatches(`${r.dishType}-${n}`, ids));
  if (!ok.length) return PLACEHOLDER_IMAGE;
  return `/img/pool/${r.dishType}-${ok[hashString(r.name) % ok.length]!}.webp`;
}
const EXACT: Record<string, string> = {
  'mock-shakshuka': P.shakshuka[0]!, 'mock-koshari': P.koshari[0]!, 'mock-molokhia': P.molokhia[0]!, 'mock-rice-chicken': P.riceChicken[0]!,
  'mock-lentil': P.lentil[0]!, 'mock-mahshi': P.mahshi[0]!, 'mock-bechamel': P.bechamel[0]!, 'mock-omelette': P.omelette[0]!,
};
/** Meal tiles on Home */
export const MEAL_PHOTOS: Record<string, string> = { breakfast: P.shakshuka[1]!, lunch: P.riceChicken[0]!, dinner: P.lentil[0]!, snack: P.omelette[0]!, any: P.koshari[1]! };
/** Ingredient id (taxonomy) -> cut-out style photo. Missing ids render the tinted-initial fallback. */
const ing = (n: string) => `/img/ing/${n}.webp`;
export const INGREDIENT_PHOTOS: Record<string, string> = Object.fromEntries(
  ['potato','tomato','onion','garlic','zucchini','carrot','cucumber','pepper','eggplant','peas','green_beans','spinach','molokhia','cauliflower','broccoli','beef','minced_beef','tuna','chicken','fish','olives','corn','eggs','fava','lentils','chickpeas','rice','pasta','bread','oats','flour','milk','white_cheese','romi_cheese','mozzarella','yogurt','lemon','mushroom','tahini'].map((k) => [k, ing(k)]),
);
