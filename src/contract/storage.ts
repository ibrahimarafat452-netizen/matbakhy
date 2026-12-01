// Contract v1.1: client-side storage shapes. Apps persist these locally (device-only, no accounts).
import { z } from 'zod';
import { aiRecipeSchema, mealTypeSchema } from './schema';

/** Bumped when any stored shape changes; stores carry { v, data } envelopes and migrate step by step. */
export const STORAGE_VERSION = 2;

/** A recipe persisted on the device (favorite/history/cache): the full recipe + when it was saved. */
export const savedRecipeSchema = aiRecipeSchema.extend({
  id: z.string().min(1),
  matchStatus: z.enum(['fully_matched', 'needs_small_addition']),
  savedAt: z.number(), // epoch ms; 0 = saved before v1.1 (unknown)
});
export type SavedRecipe = z.infer<typeof savedRecipeSchema>;

/** One history row: an opened recipe and when it was opened (epoch ms). Newest first, cap 50. */
export const historyEntrySchema = z.strictObject({ recipe: savedRecipeSchema, at: z.number() });
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

/** The user's generation defaults, persisted between sessions. */
export const userPrefsSchema = z.strictObject({
  mealType: mealTypeSchema,
  servings: z.number().int().min(1).max(12),
  light: z.boolean(),
  within30: z.boolean(),
  difficulty: z.enum(['easy', 'medium', 'any']),
});
export type UserPrefs = z.infer<typeof userPrefsSchema>;
