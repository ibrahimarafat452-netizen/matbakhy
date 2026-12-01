import { z } from 'zod';
import { aiRecipeSchema } from '@/lib/recipe-engine/schema';
import { createStore } from './versionedStore';
export { createStore } from './versionedStore';
export type { Backend } from './versionedStore';

export const selectedItemSchema = z.object({
  id: z.string().min(1).max(60),
  nameAr: z.string().min(1).max(40),
  role: z.enum(['main', 'secondary']),
  custom: z.boolean(),
});
export type SelectedItem = z.infer<typeof selectedItemSchema>;

export const requestSchema = z.object({
  selected: z.array(selectedItemSchema).max(60),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'any']),
  servings: z.number().int().min(1).max(12),
  light: z.boolean(),
  within30: z.boolean(),
  difficulty: z.enum(['easy', 'medium', 'any']),
});
export type RequestState = z.infer<typeof requestSchema>;
export const defaultRequest = (): RequestState => ({
  selected: [],
  mealType: 'any',
  servings: 2,
  light: false,
  within30: false,
  difficulty: 'any',
});

export const requestStore = createStore({
  key: 'loqma.request',
  version: 1,
  schema: requestSchema,
  defaults: defaultRequest,
});
export const usualStore = createStore({
  key: 'loqma.usual',
  version: 1,
  schema: z.array(selectedItemSchema).max(60),
  defaults: () => [],
});

// --- Generation session, recipe cache, favorites, checklist, cooking progress (Phase 4) ---

const storedRecipeSchema = aiRecipeSchema.extend({
  id: z.string().min(1),
  matchStatus: z.enum(['fully_matched', 'needs_small_addition']),
});
const recipeRecord = z.record(z.string(), storedRecipeSchema);
export type StoredRecipe = z.infer<typeof storedRecipeSchema>;
type RecipeRecord = Record<string, StoredRecipe>;
type SessionState = { recipeIds: string[]; suggestedNames: string[]; servings: number; at: number };

/** Last generation: which recipes, which names were suggested this session, and the servings used. */
export const sessionStore = createStore<SessionState>({
  key: 'loqma.session',
  version: 1,
  schema: z.object({
    recipeIds: z.array(z.string()).max(6),
    suggestedNames: z.array(z.string()).max(60),
    servings: z.number().int().min(1).max(12),
    at: z.number(),
  }),
  defaults: () => ({ recipeIds: [], suggestedNames: [], servings: 2, at: 0 }),
});

/** Recipes by id, so detail pages survive reload. Capped; oldest evicted. */
export const RECIPE_CACHE_CAP = 60;
export const recipeCacheStore = createStore<RecipeRecord>({
  key: 'loqma.recipes',
  version: 1,
  schema: recipeRecord,
  defaults: () => ({}),
});
export function cacheRecipes(recipes: StoredRecipe[]): void {
  const all = { ...recipeCacheStore.load() };
  for (const r of recipes) all[r.id] = r;
  const keys = Object.keys(all);
  if (keys.length > RECIPE_CACHE_CAP) for (const k of keys.slice(0, keys.length - RECIPE_CACHE_CAP)) delete all[k];
  recipeCacheStore.save(all);
}
export const cachedRecipe = (id: string): StoredRecipe | undefined => recipeCacheStore.load()[id] ?? favoritesStore.load()[id];

/** Favorites keep the full recipe so they work offline. */
export const favoritesStore = createStore<RecipeRecord>({
  key: 'loqma.favorites',
  version: 1,
  schema: recipeRecord,
  defaults: () => ({}),
});
export const isFavorite = (id: string): boolean => id in favoritesStore.load();
export function toggleFavorite(recipe: StoredRecipe): boolean {
  const all = { ...favoritesStore.load() };
  if (all[recipe.id]) {
    delete all[recipe.id];
    favoritesStore.save(all);
    return false;
  }
  all[recipe.id] = recipe;
  favoritesStore.save(all);
  return true;
}

/** Ingredient checklist per recipe id: indexes of checked ingredients. */
export const checklistStore = createStore<Record<string, number[]>>({
  key: 'loqma.checklist',
  version: 1,
  schema: z.record(z.string(), z.array(z.number().int().min(0).max(60)).max(60)),
  defaults: () => ({}),
});
export function toggleCheck(recipeId: string, index: number): number[] {
  const all = { ...checklistStore.load() };
  const cur = new Set(all[recipeId] ?? []);
  if (cur.has(index)) cur.delete(index);
  else cur.add(index);
  all[recipeId] = [...cur].sort((a, b) => a - b);
  checklistStore.save(all);
  return all[recipeId]!;
}
export const checkedOf = (recipeId: string): number[] => checklistStore.load()[recipeId] ?? [];

/** Cooking-mode progress per recipe id: current step index (0-based). */
export const cookStore = createStore<Record<string, number>>({
  key: 'loqma.cook',
  version: 1,
  schema: z.record(z.string(), z.number().int().min(0).max(30)),
  defaults: () => ({}),
});
export function setCookStep(recipeId: string, step: number): void {
  cookStore.save({ ...cookStore.load(), [recipeId]: step });
}
export const cookStepOf = (recipeId: string): number => cookStore.load()[recipeId] ?? 0;
