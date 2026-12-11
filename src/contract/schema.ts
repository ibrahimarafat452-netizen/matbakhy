// Shared by the frontend and the Pages Functions. Zod 4 schemas + inferred types.
import { z } from 'zod';

export const UNITS = ['g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp', 'piece', 'clove', 'pinch', 'can', 'bunch', 'handful', 'none'] as const;
export const DISH_TYPES = ['stew', 'grill', 'stuffed', 'pastry', 'soup', 'generic', 'fried', 'dip', 'sandwich', 'salad', 'eggs', 'dessert', 'pasta', 'legumes', 'rice', 'fish', 'side'] as const;
// 'pickles' is a library-only meal tag (a jar of torshi is not a meal you request): it lives on the library dish
// schema, not on a generate request, so the request enum stays the five the user can actually pick.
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
/** a wait can be a night or two (12 hours soaking, 24 hours curing): the 600 cap that fits a cooking time does not fit it. */
const waitMins = z.number().int().min(0).max(2880);

export const recipeIngredientSchema = z.strictObject({
  name: txt(60),
  quantity: z.number().min(0).max(100000).nullable(),
  unit: unitSchema.nullable(),
  ingredientType: z.enum(['selected', 'pantry', 'optional']),
  /** Owner 6:30 AM: the AI tags every ingredient core vs secondary. core = the dish is not itself without it. */ 
  core: z.boolean(),
  optional: z.boolean(),
  note: txt(120).optional(),
  /** What the cook can use instead when this row is missing (the swap table's answer). A row with a substitute
   *  never blocks a dish, so the field has to survive validation or every reviewer dish carrying one is rejected. */
  substitute: txt(120).optional(),
});
/** The closed set of waits a dish can carry (Ibrahim, via main 2026-12-06). Nothing else is a wait. */
export const WAIT_TYPES = ['تتبيل', 'تبريد', 'تخمير', 'نقع', 'راحة'] as const;
export const waitTypeSchema = z.enum(WAIT_TYPES);
export type WaitType = z.infer<typeof waitTypeSchema>;
export const recipeStepSchema = z.strictObject({
  order: z.number().int().min(1).max(30),
  instruction: txt(400),
  durationMinutes: mins.optional(),
  timerSeconds: z.number().int().min(0).max(36000).optional(),
  /** the passive time this step carries, and what kind of wait it is. The dish's waitMinutes is the sum of these,
   *  so the total is a sum anyone can check against the steps (Ibrahim, via main 2026-12-06). */
  waitMinutes: waitMins.optional(),
  waitType: waitTypeSchema.optional(),
});
/** What the AI must return for each recipe. Extra keys (e.g. calories) make it invalid. */
export const aiRecipeSchema = z.strictObject({
  id: txt(80).optional(),
  name: txt(80),
  description: txt(240),
  mealType: mealTypeSchema,
  dishType: dishTypeSchema,
  /** main 2026-12-06: a tray of كعك is 48 pieces and a batch of بسكوتة is 25. The 12 was written when servings meant
   *  people at a table; it rejected 11 real dishes. One number, honest, capped above anything a real tray produces. */
  servings: z.number().int().min(1).max(500),
  /** Ibrahim 2026-12-06 (item 9): a dish sold by the piece (بسبوسة, شباكية, كبة مقلية) carries its piece count here and the
   *  screens say «قطعة» for it; every other dish leaves this out and keeps «فرد». `servings` is untouched (it is what the
   *  per-person limits and the quantities are computed on). */
  pieces: z.number().int().min(1).max(500).optional(),
  prepTimeMinutes: mins,
  cookTimeMinutes: mins,
  /** active time only: prep + cook. The wait is never folded in here (see waitMinutes). */
  totalTimeMinutes: mins,
  /** total passive time (marinate, chill, prove, soak, rest), summed from the steps that carry it. Absent = no wait. */
  waitMinutes: waitMins.optional(),
  waitTypes: z.array(waitTypeSchema).max(5).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  ingredients: z.array(recipeIngredientSchema).min(1).max(30).refine((arr) => arr.some((i) => i.core), { message: 'at least one core ingredient' }),
  steps: z.array(recipeStepSchema).min(1).max(30),
  tips: z.array(txt(200)).max(6),
  optionalAdditions: z.array(txt(60)).max(6),
  matchedIngredients: z.array(txt(60)).max(30),
  /** set by the library pipeline, never by the AI: meat-optional dishes render «اللحمة اختيارية».
   *  Owner 6:00 AM: no source display in the app (no source line, no single-source card); sources stay
   *  internal metadata on the stored dish record. */
  meatOptional: z.boolean().optional(),
  /** the "healthy with a catch" sentence, carried by tags.json and merged onto the dish (main 2026-12-06). Absent = the
   *  dish has no condition; the UI falls back to the legacy map for ids the data does not carry yet. */
  healthyCondition: z.string().max(300).optional(),
  /** a safety note (allergy, illness, pregnancy), rendered whatever صحي says (main 2026-12-06) */
  safetyNote: z.string().max(300).optional(),
  /** «فاجئني» invent mode (owner 2026-12-02): a shamshon invention carries its badge everywhere it is served. Internal tag; UI renders «من خيال شمشون». */
  inventedBy: z.literal('shamshon').optional(),
  /** dish-by-name search miss (DISH_AI): the cook asked for this dish by name and AI prepared it on tap. Internal tag; UI renders «جهّزناها بالذكاء الاصطناعي». */
  aiPrepared: z.literal(true).optional(),
});
export type AiRecipe = z.infer<typeof aiRecipeSchema>;

export const aiOutputSchema = z.strictObject({
  recipes: z.array(z.unknown()).max(6),
  /** short Arabic reason when the ingredients are not enough */
  reason: txt(200).optional(),
});

/** 'unknown': library-served dishes are matched by name/family, not by a per-ingredient comparison, so the UI must not claim a match either way. */
export type MatchStatus = 'fully_matched' | 'needs_small_addition' | 'unknown';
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
  /** No product cap on pick size (main 2026-12-03): 1 pick or 40 both work. The 200 here is only a body-size
   *  guard against a hostile request, not a limit on what a cook can choose. */
  ingredients: z.array(requestIngredientSchema).max(200),
  pantryIngredients: z.array(txt(40)).max(20).default([]),
  mealType: mealTypeSchema,
  servings: z.number().int().min(1).max(500),
  preferences: z.strictObject({ healthy: z.boolean(), quick: z.boolean(), economy: z.boolean().optional(), hearty: z.boolean().optional() }),
  excludedRecipeNames: z.array(txt(80)).max(200).default([]),
  /** dishes this device was served in earlier sessions/days: a soft preference for the library (avoid when alternatives exist), never a hard exclusion */
  recentRecipeNames: z.array(txt(80)).max(40).optional(),
  /** dish names the cook cooked AND rated in the last two days (device daftar): held, never served (Ibrahim 2026-12-08). */
  heldDishNames: z.array(txt(120)).max(60).optional(),
  /** per-dish freshness from the device (Ibrahim 2026-12-08 via main): which step each dish was last shown on, and how
   *  many times. The last five steps are enough - the page only carries the previous one. */
  shownRecently: z.array(z.object({ id: txt(40), step: z.number().int().min(0).max(100000), count: z.number().int().min(0).max(999) })).max(120).optional(),
  /** the device's own rotation counter for this fridge (Ibrahim 11 Dec 2026, via main): the day rotation advances when the
   *  cook uses the app, not when the clock turns. Absent = the old behaviour, the Cairo calendar day. */
  rotationStep: z.number().int().min(0).max(100000).optional(),
  count: z.union([z.literal(1), z.literal(3)]),
  /** «فاجئني» invent mode (owner 2026-12-02): shamshon invents a new dish. Only honoured when the server flag INVENT_ENABLED=1. */
  mode: z.enum(['invent', 'dish']).optional(),
  /** mode 'dish': the dish the cook typed in the Home search. Only honoured when the server flag DISH_AI_ENABLED=1. */
  dishName: txt(60).optional(),
  /** mode 'dish', main 2026-12-06 (Ibrahim): when the search results are not what the cook meant, she writes what she has in
   *  mind in her own words and THAT is what Sundus cooks from. A description is not a name, so it gets its own field. */
  dishDescription: txt(200).optional(),
}).superRefine((v, ctx) => {
  // Invent mode may run with zero selected ingredients (full freedom, owner-approved design); every other request needs at least one.
  if (v.mode === 'dish' && !(v.dishName ?? '').trim() && !(v.dishDescription ?? '').trim()) ctx.addIssue({ code: 'custom', path: ['dishName'], message: 'dishName or dishDescription required' });
  if (v.mode === undefined && v.ingredients.length === 0)
    ctx.addIssue({ code: 'custom', path: ['ingredients'], message: 'at least one ingredient' });
});
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

export interface GenerateResponse { recipes: Recipe[]; metadata: { model: string; attempts: number; requestId: string; /** true when the library has no unseen dish left for this selection: the next «غيّرهم» is a real AI generation (main 2026-12-04) */ libraryExhausted?: boolean; /** preferences the server had to drop to find enough dishes (R4): the client says so in one line */ prefsDropped?: string[]; /** the human check could not run, so the library answered instead of the AI path (main 2026-12-04): the screen says where the dish came from, and a library dish is never shown as invented */ challengeFallback?: boolean; /** the typed dish name is not in the library at all: these are library dishes served instead, and the screen says so in plain words */ dishNotInLibrary?: boolean }; quota: QuotaInfo }
/** pressure: present (true) only when the global newcomer reserve is active and shared capacity is nearly used; the UI shows the reassurance line to devices that have not used any generation yet. */
export interface QuotaInfo { limit: number; remaining: number; used: number; resetAt: number; pressure?: boolean }
export type ErrorCode = (typeof ERROR_CODES)[number];
export interface ApiError { error: { code: ErrorCode; message: string; hint?: string; requestId: string; reason?: RateLimitReason }; quota?: QuotaInfo }

/** JSON Schema sent to providers that support structured output (derived from the same Zod schema). */
export const aiJsonSchema = () => z.toJSONSchema(z.strictObject({ recipes: z.array(aiRecipeSchema).max(6), reason: txt(200).optional() }), { target: 'draft-7' });
