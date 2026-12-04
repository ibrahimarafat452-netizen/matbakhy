// AI enrichment (LIBRARY_ENRICH=1, default OFF): meal fit, dish-family variety, no repeated names, and a deny list for
// invented dishes. Pure functions, no extra provider calls: a response that fails here uses the chain's existing retry budget.
import { normalizeText } from '../../src/lib/ingredients/normalize';
import type { GenerateRequest, Recipe } from '../../src/lib/recipe-engine/schema';

export const enrichOn = (env: { LIBRARY_ENRICH?: string }): boolean => env.LIBRARY_ENRICH === '1';

type Meal = GenerateRequest['mealType'];
/** Dish families that suit a meal (main 10:0x rulings: soups are dinner-only; breakfast = explicit breakfast food). */
const MEAL_FAMILIES: Record<string, ReadonlySet<string>> = {
  breakfast: new Set(['eggs', 'legumes', 'pastry', 'dip', 'sandwich', 'salad', 'generic']),
  lunch: new Set(['stew', 'grill', 'stuffed', 'rice', 'pasta', 'fried', 'fish', 'legumes', 'sandwich', 'salad', 'generic', 'side']),
  dinner: new Set(['stew', 'grill', 'stuffed', 'rice', 'pasta', 'fried', 'fish', 'legumes', 'sandwich', 'salad', 'generic', 'soup', 'eggs', 'dip', 'pastry', 'dessert', 'side']),
  snack: new Set(['dessert', 'pastry', 'dip', 'sandwich', 'fried', 'salad', 'eggs', 'generic', 'side']),
};
export const familyFitsMeal = (dishType: string, meal: Meal): boolean => meal === 'any' || !MEAL_FAMILIES[meal] || MEAL_FAMILIES[meal]!.has(dishType);

/** Guidance sent to the model (data block, not instructions about the user). Short, about 120 tokens. */
export const mealGuide = (meal: Meal): string =>
  ({
    breakfast: 'Breakfast food only: eggs, ful, cheese, pastry, light dips and salads. No soups, stews, grills or rice dishes.',
    lunch: 'A main lunch dish: rice, pasta, stew, grill, stuffed, fish or legumes. No soups (soups are for dinner), no desserts.',
    dinner: 'A lighter dinner: soups, eggs, sandwiches, salads, light stews or rice. Desserts allowed only if the selection is sweet.',
    snack: 'A snack or sweet: a dessert, pastry, dip or sandwich.',
    any: 'Any meal.',
  })[meal];

/** Names the model must not return: excluded + the device's recent dishes, deduped, capped at 40 (about 300 tokens). */
export const avoidNames = (r: GenerateRequest): string[] => [...new Set([...r.excludedRecipeNames, ...(r.recentRecipeNames ?? [])])].slice(0, 40);

/**
 * Owner rule (Ibrahim, 2026-12-03): nothing haram, not one word. Terms are matched on normalized text (ة→ه),
 * so they are written in normalized form, and every Arabic term is bounded: «بيرة» must not match «كبيرة»
 * and «خمر» must not match «خميرة». Latin terms use word boundaries for the same reason.
 */
const AR_B = '\\u0600-\\u06FF';
// «بالببروني» carries the بال prefix, so the boundary allows an optional article prefix but never a bare letter:
// that is what keeps «كبيرة» from matching «بيرة».
const bounded = (terms: string): RegExp =>
  new RegExp(`(?:^|[^${AR_B}])(?:(?:و|ف)?(?:ب|ك|ل)?ال)?(${terms})(?:$|[^${AR_B}])`);
const HARAM_PORK = bounded('خنزير|خنزيره|خنزيرة|جامبون|جهامبون|تشوريزو|جوريزو|لحم\\s*مقدد|لحم\\s*خنزير|مقده|مقددة|ببروني|بيبروني|بانسيتا|بروشوتو|لارد|شحم\\s*خنزير|سلامي|بيكون|جيلاتين|جلاتين|جيلاتينه|جيلاتين\\s*خنزير');
const HARAM_ALCOHOL = bounded('نبيذ|نبيز|خمر|خمور|بيره|بيرة|ويسكي|ويسكى|فودكا|كحول|كحوليات|كحوليه|كحولية|مسكر|مسكرات|مسكره|رم|روم|ميرين|ساكي|براندي|كونياك|شمبانيا|ليكيور|سيدر|تيكيلا|جين');
const HARAM_LATIN = /\b(pork|pigs?|bacon|ham|hams|jamon|jambon|lard|lardons?|pancetta|prosciutto|guanciale|salami|pepperoni|chorizo|gelatin|gelatine|jello|wine|beer|ales?|lager|pilsner|stout|cider|alcohol|vodka|whiskey|whisky|rum|brandy|cognac|champagne|sherry|marsala|vermouth|liqueur|sake|mirin|nabeez|tequila|schnapps|mead|ouzo|grappa|prosecco|sangria|soju|baijiu)\b/;

/** Every field a cook can read: name, description, ingredient names and notes, steps, tips, optional additions.
 *  The halal gate runs on all of it, not only the visible name/ingredients/steps. */
export const haramText = (r: {
  name: string; description?: string;
  ingredients?: { name: string; note?: string; notes?: string }[];
  steps?: { instruction: string }[];
  tips?: unknown; optionalAdditions?: unknown;
}): string => {
  const tipText = (v: unknown): string =>
    Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') : typeof v === 'string' ? v : '';
  const ingText = (r.ingredients ?? []).map((i) => `${i.name} ${i.note ?? ''} ${i.notes ?? ''}`).join(' ');
  return [r.name, r.description ?? '', ingText, (r.steps ?? []).map((s) => s.instruction).join(' '), tipText(r.tips), tipText(r.optionalAdditions)].join(' ');
};

/** True when a dish's name or ingredient text carries a haram term (exported so the library gate reuses one list).
 *  The text is normalized HERE (ة→ه, أ→ا, ى→ي, tashkeel stripped) so every caller — raw user input, a stored dish,
 *  a provider response — is matched against the same normalized term list. Normalizing twice is harmless. */
export const haramHit = (text: string): boolean => {
  const t = normalizeText(text ?? '');
  return HARAM_PORK.test(t) || HARAM_ALCOHOL.test(t) || HARAM_LATIN.test(t);
};

/**
 * Deny list for INVENTED dishes (sent to main for review): combinations that are unsafe, against the audience's food rules
 * or plainly not food. Matches on the normalized dish name + every ingredient name. Extend only with main's approval.
 */
export const INVENT_DENY: { code: string; why: string; any: RegExp; with?: RegExp; /** match the dish name + description only, never ingredient names */ nameOnly?: boolean }[] = [
  { code: 'DENY_RAW', why: 'a dish whose name or description says it is eaten raw (ني, نيء, تارتار, ساشيمي, خام, كارباتشيو); ingredients are raw by nature and are NOT matched', nameOnly: true, any: /(^|\s)(ني|نيء|نيئه|نيئة|نييه|نيي|نيه|نية|خام|تارتار|ساشيمي|كارباتشيو)(\s|$)/ },
  { code: 'DENY_PORK', why: 'pork products and cured pork (خنزير, جامبون, لحم مقدد, ببروني, بانسيتا, بروشوتو, لارد, سلامي, بيكون)', any: HARAM_PORK },
  { code: 'DENY_ALCOHOL', why: 'alcohol in any form (نبيذ, خمر, بيرة, ميرين, ساكي, براندي, كونياك, شمبانيا, ليكيور)', any: HARAM_ALCOHOL },
  { code: 'DENY_FISH_DAIRY', why: 'fish or seafood cooked with milk, yogurt, cream or cheese', any: /سمك|جمبري|كابوريا|سلمون|تونه|تونة|كاليماري/, with: /لبن|زبادي|قشطه|قشطة|كريمه|كريمة|جبنه|جبنة/ },
  { code: 'DENY_CHOCOLATE_SAVORY', why: 'chocolate or cocoa with fish, onion, garlic, ful or lentils', any: /شوكولاته|شوكولاتة|كاكاو/, with: /سمك|جمبري|بصل|ثوم|فول|عدس|كبده|كبدة/ },
  { code: 'DENY_SWEET_SAVORY', why: 'jam, honey or sugar syrup with fish, ful, lentils or liver', any: /مربي|مربى|عسل|شيره|شيرة|قطر/, with: /سمك|جمبري|فول|عدس|كبده|كبدة/ },
  { code: 'DENY_CLEANING', why: 'non-food', any: /صابون|منظف|كلور|بنزين|دهان\s*حائط/ },
];

const hay = (r: Recipe): string => normalizeText([r.name, ...r.ingredients.map((i) => i.name)].join(' | '));
const head = (r: Recipe): string => normalizeText(`${r.name} ${r.description}`);
export function inventDenied(r: Recipe): string[] {
  const h = hay(r); const n = head(r);
  return INVENT_DENY.filter((d) => { const t = d.nameOnly ? n : h; return d.any.test(t) && (!d.with || d.with.test(t)); }).map((d) => d.code);
}

export interface EnrichResult { kept: Recipe[]; codes: string[] }
/** Filters validated recipes. Keeps the first dish of each family, drops repeats of avoided names, meal-family mismatches and
 *  (invention only) denied or low-overlap dishes. An empty `kept` means the response failed and the chain retries with `codes`. */
export function enrichFilter(recipes: Recipe[], request: GenerateRequest, selectedKeys: string[] = []): EnrichResult {
  const codes: string[] = [];
  const avoid = new Set(avoidNames(request).map((n) => normalizeText(n)));
  const seen = new Set<string>();
  const kept: Recipe[] = [];
  const invent = request.mode === 'invent' || request.mode === 'dish';
  for (const r of recipes) {
    if (avoid.has(normalizeText(r.name))) { codes.push('ENRICH_REPEAT_NAME'); continue; }
    if (r.mealType !== 'any' && request.mealType !== 'any' && r.mealType !== request.mealType) { codes.push('ENRICH_MEAL_MISMATCH'); continue; }
    if (!familyFitsMeal(r.dishType, request.mealType)) { codes.push('ENRICH_FAMILY_NOT_FOR_MEAL'); continue; }
    if (recipes.length > 1 && seen.has(r.dishType) && r.dishType !== 'generic') { codes.push('ENRICH_SAME_DISH_TYPE'); continue; }
    if (invent) {
      const denied = inventDenied(r);
      if (denied.length) { codes.push(...denied); continue; }
      if (selectedKeys.length >= 2 && request.mode === 'invent') {
        const used = r.ingredients.filter((i) => i.ingredientType === 'selected').length;
        if (used < 2) { codes.push('ENRICH_INVENT_LOW_OVERLAP'); continue; }
      }
    }
    seen.add(r.dishType);
    kept.push(r);
  }
  return { kept, codes: [...new Set(codes)] };
}
