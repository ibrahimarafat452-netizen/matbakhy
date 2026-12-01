// @ts-nocheck -- loqma-ui delivery kept verbatim: it compiles under its own project's tsconfig.
// The unified repo's noUncheckedIndexedAccess flags its known-safe indexed access (fixed-size
// arrays, seeded mocks). Re-baseline and remove when the UI becomes the sole app.
// Local, license-checked photos (see LICENSES.md). Swap this file to change photography.
import type { Recipe } from '../contract';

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
export function recipeImage(r: { name: string; dishType: Recipe['dishType']; id?: string }): string {
  const exact = EXACT[r.id ?? ''];
  if (exact) return exact;
  const pool = DISH_TYPE_POOL[r.dishType]; return pool[hashString(r.name) % pool.length];
}
const EXACT: Record<string, string> = {
  'mock-shakshuka': P.shakshuka[0], 'mock-koshari': P.koshari[0], 'mock-molokhia': P.molokhia[0], 'mock-rice-chicken': P.riceChicken[0],
  'mock-lentil': P.lentil[0], 'mock-mahshi': P.mahshi[0], 'mock-bechamel': P.bechamel[0], 'mock-omelette': P.omelette[0],
};
/** Meal tiles on Home */
export const MEAL_PHOTOS: Record<string, string> = { breakfast: P.shakshuka[1], lunch: P.riceChicken[0], dinner: P.lentil[0], snack: P.omelette[0], any: P.koshari[1] };
/** Ingredient id (taxonomy) -> cut-out style photo. Missing ids render the tinted-initial fallback. */
const ing = (n: string) => `/img/ing/${n}.webp`;
export const INGREDIENT_PHOTOS: Record<string, string> = Object.fromEntries(
  ['potato','tomato','onion','garlic','zucchini','carrot','cucumber','pepper','eggplant','peas','green_beans','spinach','molokhia','cauliflower','broccoli','beef','minced_beef','tuna','chicken','fish','olives','corn','eggs','fava','lentils','chickpeas','rice','pasta','bread','oats','flour','milk','white_cheese','romi_cheese','mozzarella','yogurt','lemon','mushroom','tahini'].map((k) => [k, ing(k)]),
);
