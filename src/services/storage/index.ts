import { z } from 'zod';
import { aiRecipeSchema } from '@/lib/recipe-engine/schema';
import { CATALOG, getById } from '@/lib/ingredients/taxonomy';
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
  servings: z.number().int().min(1).max(500),
  healthy: z.boolean(),
  quick: z.boolean(),
  // QA 2026-12-05: «اقتصادي» was never saved, so a reloaded page sent a request with no economy key at all and the chip
  // silently did nothing. All three chips persist and restore together.
  economy: z.boolean().default(false),
});
export type RequestState = z.infer<typeof requestSchema>;
export const defaultRequest = (): RequestState => ({
  selected: [],
  mealType: 'any',
  servings: 2,
  healthy: false,
  quick: false,
  economy: false,
});

export const requestStore = createStore({
  key: 'loqma.request',
  version: 2, // shape changed: healthy/quick replace light/within30/difficulty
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

import { savedRecipeSchema, type SavedRecipe } from '@/contract/storage';

const storedRecipeSchema = aiRecipeSchema.extend({
  id: z.string().min(1),
  matchStatus: z.enum(['fully_matched', 'needs_small_addition', 'unknown']),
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
    servings: z.number().int().min(1).max(500),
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
/** Every dish saved on this phone (recipe cache, favorites, history), cache order first. For the offline fallback. */
export const cachedRecipes = (): StoredRecipe[] => {
  const seen = new Set<string>(); const out: StoredRecipe[] = [];
  for (const r of [...Object.values(recipeCacheStore.load()), ...Object.values(favoritesStore.load()), ...historyStore.load().map((e) => e.recipe)] as StoredRecipe[]) { if (r?.id && !seen.has(r.id)) { seen.add(r.id); out.push(r); } }
  return out;
};
export const cachedRecipe = (id: string): StoredRecipe | undefined =>
  recipeCacheStore.load()[id] ?? favoritesStore.load()[id] ?? historyStore.load().find((e) => e.recipe.id === id)?.recipe;

/** Favorites keep the full recipe so they work offline (contract v1.1 SavedRecipe). */
export const favoritesStore = createStore<Record<string, SavedRecipe>>({
  key: 'loqma.favorites',
  version: 2,
  schema: z.record(z.string(), savedRecipeSchema),
  defaults: () => ({}),
  migrations: {
    // v1 -> v2: add savedAt (0 = saved before v1.1, exact time unknown)
    1: (old: unknown) =>
      Object.fromEntries(
        Object.entries((old ?? {}) as Record<string, StoredRecipe>).map(([k, r]) => [k, { ...r, savedAt: 0 }]),
      ),
  },
});
export const isFavorite = (id: string): boolean => id in favoritesStore.load();
export function toggleFavorite(recipe: StoredRecipe): boolean {
  const all = { ...favoritesStore.load() };
  if (all[recipe.id]) {
    delete all[recipe.id];
    favoritesStore.save(all);
    return false;
  }
  all[recipe.id] = { ...recipe, savedAt: Date.now() };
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

// --- Pantry availability (Settings) and history (Phase 5) ---

/** Ids of pantry staples the user actually has; the generate request sends only these. Default: all. */
export const pantryStore = createStore<string[]>({
  key: 'loqma.pantry',
  version: 1,
  // cap sized above the taxonomy pantry count (36 after the v1.1 library mapping); was 30, which silently
  // rejected every save once the catalog grew past it
  schema: z.array(z.string().min(1).max(60)).max(80),
  defaults: () => CATALOG.filter((i) => i.role === 'pantry').map((i) => i.id),
});
export const pantryItems = () => CATALOG.filter((i) => i.role === 'pantry');
export const pantryNames = (): string[] =>
  pantryStore.load().map((id) => getById(id)?.nameAr).filter((n): n is string => !!n);
export function togglePantry(id: string): string[] {
  const cur = pantryStore.load();
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  pantryStore.save(next);
  return next;
}

/** Opened recipes, newest first, capped at 50 with oldest evicted. Full recipe stored so it opens offline. */
export interface HistoryEntry {
  recipe: SavedRecipe;
  at: number;
}
export const HISTORY_CAP = 50;
export const historyStore = createStore<HistoryEntry[]>({
  key: 'loqma.history',
  version: 2,
  schema: z.array(z.strictObject({ recipe: savedRecipeSchema, at: z.number() })).max(HISTORY_CAP),
  defaults: () => [],
  migrations: {
    // v1 -> v2: recipe gains savedAt (= the time it entered the history)
    1: (old: unknown) =>
      ((old ?? []) as { recipe: StoredRecipe; at: number }[]).map((e) => ({ ...e, recipe: { ...e.recipe, savedAt: e.at } })),
  },
});
export function recordHistory(recipe: StoredRecipe, at = Date.now()): void {
  const rest = historyStore.load().filter((e) => e.recipe.id !== recipe.id);
  historyStore.save([{ recipe: { ...recipe, savedAt: at }, at }, ...rest].slice(0, HISTORY_CAP));
}
export const removeHistory = (id: string): void => {
  historyStore.save(historyStore.load().filter((e) => e.recipe.id !== id));
};
export const clearHistory = (): void => void historyStore.save([]);

/** Wipes every app store (Settings -> clear all data). */
export function clearAllData(): void {
  for (const s of [requestStore, usualStore, sessionStore, recipeCacheStore, favoritesStore, checklistStore, cookStore, pantryStore, historyStore]) s.clear();
}
