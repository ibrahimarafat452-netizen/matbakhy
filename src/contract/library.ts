// Recipe library contract (owner decision 2026-12-02, via main): a strong core-ingredient match serves a
// library dish with no AI call; AI-generated dishes are stored back so the library grows.
// Two tiers: the reviewed base library ships as static assets (public/library/), auto-added dishes live in KV.
import { z } from 'zod';
import { aiRecipeSchema, dishTypeSchema, recipeIngredientSchema } from './schema';

/** One line of the matching index. coreIds are taxonomy ids; ingredients outside the catalog use custom:<normalized>. */
export const libraryIndexEntrySchema = z.strictObject({
  id: z.string().min(1).max(60),
  name: z.string().min(1).max(80),
  cuisine: z.string().max(40).optional(),
  /** every one of these must be present in the user's selection for a strong match (owner rule: secondary differences tolerated).
   *  2026-12-12 (Ibrahim via main): a side record may have an empty list - hm-034 and eg-570 became kind 'side' and are served
   *  through their own path, so nothing about them is matched. A dish still needs at least one id; the refine below says so. */
  coreIds: z.array(z.string().min(1).max(60)).max(12),
  /** the ids that make the dish THE dish, derived by rule (scripts/derive-def-ids.py): the protein, the starch, and
   *  anything the dish's name says. A dish is hidden only when one of these is missing with no swap. scoring.ts defOf()
   *  computes the same set, so a stale list can never hide a base. */
  // 2026-12-11 (Ibrahim via main): the essentials are the reviewed list, and an empty list is valid data, not a broken
  // entry. 2026-12-12: six dishes are legitimately empty now (eg-071, eg-575, eg-614, tb-034, tb-116, wd-022) - eg-570 and
  // hm-034 took tahini as their essential on purpose - and the vegetable dishes are guarded by the any-one-of group.
  defIds: z.array(z.string().min(1).max(60)).max(12).optional(),
  /** every catalog id the dish's full ingredient list names (generated from the dish files by the phrase resolver).
   *  coreIds says what the dish IS; allIds says what it USES, which is what a cook's pick is matched against. */
  allIds: z.array(z.string().min(1).max(60)).max(60).optional(),
  /** a dish defined by a GROUP (public/library/any-of.json): any ONE of these ids satisfies its vegetable part, and the one
   *  the cook has stands in for the dish's own vegetable ids. Ibrahim 2026-12-11 via main: «بيتزا خضار» must require
   *  vegetables. Absent = no group. */
  anyOf: z.array(z.string().min(1).max(60)).max(40).optional(),
  /** false until the reviewer passes the dish (seed core/secondary split is a proposal until then) */
  /** owner rule 2026-12-04 (via main): a missing ingredient the reviewer gave a substitute for is tolerable and
   *  is NAMED in the label; a missing core ingredient with no substitute blocks the dish. `for` is the ingredient
   *  name as the dish writes it, `text` the swap the reviewer approved. Absent = nothing is substitutable. */
  swaps: z.array(z.strictObject({ for: z.string().min(1).max(80), text: z.string().min(1).max(120) })).max(16).optional(),
  /** every id the dish REQUIRES: its essential (core:true) ids plus its needed (core:false, optional:false) ids.
   *  Optional ids are never listed. Absent = coreIds only (the shipped tier carries no needed split yet). */
  reqIds: z.array(z.string().min(1).max(60)).max(60).optional(),
  /** a dish's own accepted alternatives for a core id (Ibrahim 2026-12-07 via main): «for» is the core id the recipe
   *  writes, «ids» the catalog ids that satisfy it in this dish. A cook holding one of them sees the dish in the 1-2
   *  missing tier with the swap named on the card. Scoped to the dish: it never widens a swap family. */
  alts: z.array(z.strictObject({ for: z.string().min(1).max(60), ids: z.array(z.string().min(1).max(60)).min(1).max(4) })).max(4).optional(),
  reviewed: z.boolean(),
  /** true when a full dish file ships with the static tier (public/library/dish/<id>.json); absent/false = index-only, not serveable */
  hasContent: z.boolean().optional(),
  /** meal fit + dish family (scripts/classify-library.py for the static tier, the AI's own fields for live dishes). Absent = unclassified. */
  dishType: dishTypeSchema.optional(),
  mealTypes: z.array(z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'pickles', 'dessert'])).max(4).optional(),
  /** true when the item is served as it is (bread, pickles, tahini, a cold salad, yogurt): no steps to cook.
   *  The spread shows it as «تتقدّم زي ما هي» instead of opening a step screen (Ibrahim via main 2026-12-03). */
  servedAsIs: z.boolean().optional(),
  /** what the record is (Ibrahim via main 2026-12-04): 'dish' (default) is served as a main dish; 'side' only appears under «كمّل سفرتك» and never as a dish
   *  (not matched, not searched, not counted as a dish); 'both' is a dish AND a side. One record, never two. */
  kind: z.enum(['dish', 'side', 'both']).optional(),
  /** preference tags (public/library/tags.json, merged at load). Absent = untagged: never matches a selected preference. */
  healthy: z.boolean().optional(),
  quick: z.boolean().optional(),
  economy: z.boolean().optional(),
  /** fridge-order tiebreakers from tags.json: grams of expensive protein per person, total minutes. Absent = the order is unchanged. */
  pg: z.number().min(0).max(5000).optional(),
  min: z.number().min(0).max(2000).optional(),
  /** generated tag detail (tags.json): the reason for each verdict and the expensive-ingredient grams the fridge cancels */
  healthyReason: z.string().max(300).optional(),
  economyReason: z.string().max(300).optional(),
  essG: z.record(z.string(), z.number().min(0)).optional(),
  nonEssG: z.record(z.string(), z.number().min(0)).optional(),
  /** the "healthy with a catch" sentence, migrated out of the UI map into the data (main 2026-12-06). Absent = the dish has
   *  no condition; the UI falls back to the legacy map for ids the data does not carry yet. */
  healthyCondition: z.string().max(300).optional(),
  /** a safety note (allergy, illness, pregnancy): rendered whatever صحي says, never deleted by a verdict (main 2026-12-06) */
  safetyNote: z.string().max(300).optional(),
  /** live-intake dishes are stored in ONE KV batch key per generation (free-tier write budget: 1 write for the whole
   *  batch instead of one per dish). Absent = a static dish or an older per-dish key. */
  batch: z.string().max(40).optional(),
  /** a cured dish (فسيخ, ملوحة, مخلل): the days it needs before it is ready. Mirrors the dish schema: the static index is
   *  generated from the dish files, so any field a dish may carry must also parse here. A field missing here fails the
   *  WHOLE index and silently empties the library (found 2026-12-04: four pickles with curingDays took the library down
   *  on staging: every request fell through to the AI chain and answered 503). */
  curingDays: z.union([z.number().int().min(1).max(60), z.tuple([z.number().int().min(1).max(60), z.number().int().min(1).max(60)])]).optional(),
})
  .superRefine((e, ctx) => {
    if (e.kind !== 'side' && e.coreIds.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['coreIds'], message: 'a dish needs at least one core id' });
    }
  });
export const libraryIndexSchema = z.array(libraryIndexEntrySchema).max(5000);
export type LibraryIndexEntry = z.infer<typeof libraryIndexEntrySchema>;

/** 2026-12-12 (Ibrahim via main): a side is served as it is, so its recipe lines carry no `core` flag and the generate
 *  schema's «at least one core ingredient» rule cannot apply to it. This relaxed variant accepts that; the refine on the
 *  dish below keeps the rule for every record that is not a side. */
const sideRecipeSchema = aiRecipeSchema.extend({ ingredients: z.array(recipeIngredientSchema).min(1).max(30) });

/** A full stored recipe. KV value at lib:dish:<id>. Never carries user data: dish content + metadata only. */
export const libraryDishSchema = z.strictObject({
  id: z.string().min(1).max(60),
  name: z.string().min(1).max(80),
  /** Classification and matching metadata live IN the dish (single source of truth); the static index is generated from these files. */
  cuisine: z.string().max(40).optional(),
  coreIds: z.array(z.string().min(1).max(60)).min(1).max(12).optional(),
  dishType: dishTypeSchema.optional(),
  mealTypes: z.array(z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'pickles', 'dessert'])).max(4).optional(),
  recipe: z.union([aiRecipeSchema, sideRecipeSchema]),
  reviewed: z.boolean(),
  source: z.enum(['pipeline', 'live']),
  addedAt: z.string().max(40),
  /** pipeline honesty log: the sources actually read. Internal metadata, stripped at serve (loadLibraryDish returns recipe only).
   *  Cap 500: percent-encoded Arabic URLs legitimately run ~360 chars (v11 content); the old 300 was sized for Latin URLs. */
  sources: z.array(z.string().max(500)).max(10).optional(),
  /** a سفرة item served as it is (pickles, tahini, bread, a cold salad): no cooking steps */
  servedAsIs: z.boolean().optional(),
  /** what the record is (Ibrahim via main 2026-12-04): 'dish' (default) is served as a main dish; 'side' only appears under «كمّل سفرتك» and never as a dish
   *  (not matched, not searched, not counted as a dish); 'both' is a dish AND a side. One record, never two. */
  kind: z.enum(['dish', 'side', 'both']).optional(),
  /** a cured dish (فسيخ, ملوحة, مخلل): the days it needs before it is ready. Display only; cookTimeMinutes stays 0. */
  curingDays: z.union([z.number().int().min(1).max(60), z.tuple([z.number().int().min(1).max(60), z.number().int().min(1).max(60)])]).optional(),
  /** the dish's own accepted alternatives for a core id, carried from the dish file into its index row (see the index schema). */
  alts: z.array(z.strictObject({ for: z.string().min(1).max(60), ids: z.array(z.string().min(1).max(60)).min(1).max(4) })).max(4).optional(),
})
  .superRefine((d, ctx) => {
    if (d.kind !== 'side' && !d.recipe.ingredients.some((i) => i.core)) {
      ctx.addIssue({ code: 'custom', path: ['recipe', 'ingredients'], message: 'at least one core ingredient' });
    }
  });
export type LibraryDish = z.infer<typeof libraryDishSchema>;

/** Auto-added (live) dishes are appended to this KV key: a JSON array of index entries. */
export const LIBRARY_KV_INDEX_KEY = 'lib:index';
export const libraryKvKey = (id: string) => `lib:dish:${id}`;
/** One KV value holding every dish a single intake stored: { [dishId]: dish }. The index entry carries the batch id. */
export const libraryBatchKey = (batch: string) => `lib:batch:${batch}`;

/** Preference tags, one record per dish id (public/library/tags.json). Data only; a backend can serve the same shape. */
export const dishTagSchema = z.strictObject({
  id: z.string().min(1).max(60),
  healthy: z.boolean(), quick: z.boolean(), economy: z.boolean(),
  /** why the verdict is what it is, in the generator's own words (main 2026-12-06: tags are generated, never hand-edited) */
  healthyReason: z.string().max(300).optional(),
  economyReason: z.string().max(300).optional(),
  /** grams per serving of each expensive ingredient; the economy chip caps each of them per person (see economyOk) */
  essG: z.record(z.string(), z.number().min(0)).optional(),
  nonEssG: z.record(z.string(), z.number().min(0)).optional(),
  healthyCondition: z.string().max(300).optional(),
  safetyNote: z.string().max(300).optional(),
  pg: z.number().min(0).max(5000).optional(), min: z.number().min(0).max(2000).optional(),
});
export const dishTagsSchema = z.array(dishTagSchema).max(5000);
export type DishTag = z.infer<typeof dishTagSchema>;

/** The one «سريع» rule (Ibrahim, via main 2026-12-06): a dish is quick when its total time counting the wait is 35 minutes or
 *  less. The generator that writes tags.json applies exactly this (`scripts/library-tags.py`: `min = totalTimeMinutes +
 *  waitMinutes`, `quick = min <= 35`), and the validator used to carry its own copy at 30 minutes on the active time alone -
 *  which rejected 44 dishes the data calls quick. Both sides read the number from here now; `tests/unit/quick-rule.test.ts`
 *  pins the three boundary cases so they cannot drift apart again. */
export const QUICK_MAX_MINUTES = 35;
/** Active time plus the passive time, which is the field «سريع» counts. A dish's waitMinutes is the sum of its step waits
 *  (`src/contract/schema.ts`), so a recipe that carries step waits but no top-level total still counts them here. */
export const totalWithWait = (r: { totalTimeMinutes: number; waitMinutes?: number; steps?: Array<{ waitMinutes?: number }> }): number =>
  r.totalTimeMinutes + (r.waitMinutes ?? (r.steps ?? []).reduce((n, s) => n + (s.waitMinutes ?? 0), 0));

export interface PrefFlags { healthy?: boolean; quick?: boolean; economy?: boolean; hearty?: boolean }
export const PREF_KEYS = ['healthy', 'quick', 'economy'] as const;
export type PrefKey = (typeof PREF_KEYS)[number];
/** Multi-select semantics: every selected preference must hold (AND). Untagged dishes never satisfy a selected preference. */
export const fitsPrefs = (e: PrefFlags, prefs: PrefFlags): boolean => PREF_KEYS.every((k) => !prefs[k] || e[k] === true);
/** A chip is a filter, never a hint (owner 2026-12-05: «ممكن يدوس صحي فالناس واثقه فيطلع له اكل مش صحي»). This used to drop
 *  preferences one at a time when fewer than `min` dishes fit, which put dishes that fail the chip's own rule on screen under it
 *  (live: quick/economy dropped for most ingredient sets, healthy for dinner). It now keeps only dishes that fit every selected
 *  chip and never widens; fewer dishes, or none, is the honest answer. `min` is kept only so callers need no change. */
export function widenByPrefs<T extends PrefFlags>(items: T[], prefs: PrefFlags, _min = 3): { items: T[]; dropped: Array<(typeof PREF_KEYS)[number]> } {
  return { items: items.filter((e) => fitsPrefs(e, prefs)), dropped: [] };
}
