// Shared by the frontend and the Pages Functions. Zod 4 schemas + inferred types.
import { z } from 'zod';

export const UNITS = ['g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp', 'piece', 'clove', 'pinch', 'can', 'bunch', 'handful', 'none'] as const;
export const DISH_TYPES = ['stew', 'grill', 'stuffed', 'pastry', 'soup', 'generic', 'fried', 'dip', 'sandwich', 'salad', 'eggs', 'dessert', 'pasta', 'legumes', 'rice', 'fish'] as const;
export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack', 'any'] as const;
export const ERROR_CODES = ['INVALID_REQUEST', 'RATE_LIMITED', 'CHALLENGE_REQUIRED', 'AI_TIMEOUT', 'AI_UNAVAILABLE', 'NO_VALID_RECIPES'] as const;
/** Why a request was rate-limited. DEVICE_DAILY: this phone hit its daily cap. IP_DAILY: the shared network hit its cap. GLOBAL_DAILY: the service-wide daily cap. BURST: too many requests in one minute. */
export const RATE_LIMIT_REASONS = ['DEVICE_DAILY', 'IP_DAILY', 'GLOBAL_DAILY', 'BURST'] as const;
export type RateLimitReason = (typeof RATE_LIMIT_REASONS)[number];

export const unitSchema = z.enum(UNITS);
export const dishTypeSchema = z.enum(DISH_TYPES);
export const mealTypeSchema = z.enum(MEAL_TYPES);
export type Unit = z.infer<typeof unitSchema>;
export type DishType = z.infer<typeof dishTypeSchema>;
export type MealType = z.infer<typeof mealTypeSchema>;

const txt = (max: number) => z.string().trim().min(1).max(max);
const mins = z.number().int().min(0).max(600);

export const recipeIngredientSchema = z.strictObject({
  name: txt(60),
  quantity: z.number().min(0).max(100000).nullable(),
  unit: unitSchema.nullable(),
  ingredientType: z.enum(['selected', 'pantry', 'optional']),
  optional: z.boolean(),
  note: txt(120).optional(),
});
export const recipeStepSchema = z.strictObject({
  order: z.number().int().min(1).max(30),
  instruction: txt(400),
  durationMinutes: mins.optional(),
  timerSeconds: z.number().int().min(0).max(36000).optional(),
});
/** What the AI must return for each recipe. Extra keys (e.g. calories) make it invalid. */
export const aiRecipeSchema = z.strictObject({
  id: txt(80).optional(),
  name: txt(80),
  description: txt(240),
  mealType: mealTypeSchema,
  dishType: dishTypeSchema,
  servings: z.number().int().min(1).max(12),
  prepTimeMinutes: mins,
  cookTimeMinutes: mins,
  totalTimeMinutes: mins,
  difficulty: z.enum(['easy', 'medium', 'hard']),
  ingredients: z.array(recipeIngredientSchema).min(1).max(30),
  steps: z.array(recipeStepSchema).min(1).max(30),
  tips: z.array(txt(200)).max(6),
  optionalAdditions: z.array(txt(60)).max(6),
  matchedIngredients: z.array(txt(60)).max(30),
});
export type AiRecipe = z.infer<typeof aiRecipeSchema>;

export const aiOutputSchema = z.strictObject({
  recipes: z.array(z.unknown()).max(6),
  /** short Arabic reason when the ingredients are not enough */
  reason: txt(200).optional(),
});

export type MatchStatus = 'fully_matched' | 'needs_small_addition';
/** A recipe that passed the validator. Match status is computed by the engine, never by the AI. */
export type Recipe = Omit<AiRecipe, 'id'> & { id: string; matchStatus: MatchStatus };

export const requestIngredientSchema = z.strictObject({
  name: txt(40),
  /** catalog id (taxonomy). When present and known, it wins over `name`; `name` stays for display/custom */
  id: txt(60).optional(),
  /** only honoured for custom (non-catalog) names; catalog names always use the taxonomy role */
  role: z.enum(['main', 'secondary']).optional(),
});
export const generateRequestSchema = z.strictObject({
  ingredients: z.array(requestIngredientSchema).min(1).max(30),
  pantryIngredients: z.array(txt(40)).max(20).default([]),
  mealType: mealTypeSchema,
  servings: z.number().int().min(1).max(12),
  preferences: z.strictObject({ light: z.boolean(), quick: z.boolean(), difficulty: z.enum(['easy', 'medium', 'any']) }),
  excludedRecipeNames: z.array(txt(80)).max(20).default([]),
  count: z.union([z.literal(1), z.literal(3)]),
});
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

export interface GenerateResponse { recipes: Recipe[]; metadata: { model: string; attempts: number; requestId: string }; quota: QuotaInfo }
export const QUOTA_TIERS = ['guaranteed', 'extra', 'closed'] as const;
export type QuotaTier = (typeof QUOTA_TIERS)[number];
/** limit: today's ceiling for this device (3 guaranteed + extra consumed, cap 7). remaining: what it can still do right now. tier: guaranteed | extra | closed (reason: extra-closed under pressure, device-cap at the ceiling). */
export interface QuotaInfo { limit: number; remaining: number; used: number; resetAt: number; tier?: QuotaTier; reason?: 'extra-closed' | 'device-cap' }
export type ErrorCode = (typeof ERROR_CODES)[number];
export interface ApiError { error: { code: ErrorCode; message: string; hint?: string; requestId: string; reason?: RateLimitReason }; quota?: QuotaInfo }

/** JSON Schema sent to providers that support structured output (derived from the same Zod schema). */
export const aiJsonSchema = () => z.toJSONSchema(z.strictObject({ recipes: z.array(aiRecipeSchema).max(6), reason: txt(200).optional() }), { target: 'draft-7' });
