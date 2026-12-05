// Defensive normalization of raw AI output BEFORE schema validation. Free-tier models
// (notably gpt-oss-20b via Groq) sometimes double-encode: the whole payload as a JSON
// string, step entries as plain strings, or an instruction whose value is itself a JSON
// string like "{\"instruction\":\"...\"}". Repair the shape; never invent content.
// Anything still malformed after repair falls through to the normal validator rejections.

// All AI-facing schemas are strictObject: a single extra key (gpt-oss loves adding
// "matchedIngredients") fails the whole recipe. Strip keys the schema does not declare
// at each strict level; this drops annotations, never content the validator checks.
import { aiRecipeSchema, recipeIngredientSchema, recipeStepSchema } from './schema';
import { matchCatalog } from '../ingredients/taxonomy';
import { normalizeText } from '../ingredients/normalize';
import { DISH_TYPES, MEAL_TYPES, UNITS } from '../../contract/schema';

const shapeKeys = (s: { shape: Record<string, unknown> }): Set<string> => new Set(Object.keys(s.shape));
const RECIPE_KEYS = shapeKeys(aiRecipeSchema as never);
const INGREDIENT_KEYS = shapeKeys(recipeIngredientSchema as never);
const STEP_KEYS = shapeKeys(recipeStepSchema as never);

const stripTo = (o: Record<string, unknown>, keys: Set<string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).filter(([k]) => keys.has(k)));

const tryParse = (s: string): unknown => {
  const t = s.trim();
  if (!t.startsWith('{') && !t.startsWith('[')) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
};

function normalizeStep(raw: unknown, index: number): unknown {
  let step = raw;
  if (typeof step === 'string') {
    const parsed = tryParse(step);
    step = parsed && typeof parsed === 'object' ? parsed : { instruction: step };
  }
  if (!step || typeof step !== 'object' || Array.isArray(step)) return { order: index + 1, instruction: String(step ?? '') };
  const widened = { ...(step as Record<string, unknown>) };
  if (typeof widened.instruction !== 'string') {
    const alt = widened.text ?? widened.step ?? widened.content;
    if (typeof alt === 'string') widened.instruction = alt;
  }
  const o = stripTo(widened, STEP_KEYS);
  if (typeof o.instruction === 'string') {
    const inner = tryParse(o.instruction);
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      const u = inner as Record<string, unknown>;
      const text = u.instruction ?? u.text ?? u.step;
      if (typeof text === 'string') o.instruction = text;
    }
  }
  if (typeof o.order !== 'number') o.order = index + 1; // fill only; wrong explicit orders stay validator-rejected
  return o;
}

/** Returns a structurally repaired copy of the provider payload (envelope + steps only). */
// Enum labels. Providers that ignore response_format (Workers AI) answer with Arabic or free-form labels
// ("طاجن", "main", a missing mealType). Map a label to its enum value when it is clearly the same thing;
// a dishType nothing recognises becomes the neutral 'generic' (shown with the neutral photo), a missing mealType
// is the REQUEST's own mealType. No recipe content is ever invented.
const DISH_SYNONYMS: [RegExp, (typeof DISH_TYPES)[number]][] = [
  [/طاجن|يخني|حلة|طبيخ|كاري|stew|casserole|tagine|curry/i, 'stew'],
  [/مشو|شوي|فرن|grill|roast|bake/i, 'grill'],
  [/محش|stuff/i, 'stuffed'],
  [/فطير|معجنات|pastr|pie|bake?d? goods/i, 'pastry'],
  [/شورب|soup/i, 'soup'],
  [/مقل|تحمير|fried|fry/i, 'fried'],
  [/سلطة|salad/i, 'salad'],
  [/بيض|eggs?|omelet|عجة|شكشوكة/i, 'eggs'],
  [/حلو|dessert|sweet/i, 'dessert'],
  [/مكرون|باستا|pasta|noodle/i, 'pasta'],
  [/عدس|فول|حمص|بقول|legume|lentil|bean/i, 'legumes'],
  [/رز|أرز|ارز|كشري|rice|pilaf/i, 'rice'],
  [/سمك|fish|seafood|جمبري/i, 'fish'],
  [/ساندوتش|سندوتش|sandwich|wrap/i, 'sandwich'],
  [/ديب|dip|مقبلات|سلطات صغيرة/i, 'dip'],
];
const MEAL_SYNONYMS: [RegExp, (typeof MEAL_TYPES)[number]][] = [
  [/فطار|breakfast|morning/i, 'breakfast'], [/غدا|غداء|lunch|main/i, 'lunch'], [/عشا|عشاء|dinner|supper/i, 'dinner'],
  [/لقمة خفيفة|snack|تسالي/i, 'snack'], [/أي وقت|اي وقت|any/i, 'any'],
];
const UNIT_SYNONYMS: [RegExp, (typeof UNITS)[number]][] = [
  [/^(جرام|جم|غرام|grams?|gr)$/i, 'g'], [/^(كيلو|كجم|كيلوجرام|kilograms?)$/i, 'kg'], [/^(مل|ملي|ملليلتر|milliliters?)$/i, 'ml'], [/^(لتر|liters?|litres?)$/i, 'l'],
  [/^(كوب|كوباية|فنجان|cups?)$/i, 'cup'], [/ملعقة كبيرة|معلقة كبيرة|معلقة أكل|ملعقة أكل|tablespoons?/i, 'tbsp'], [/ملعقة صغيرة|معلقة صغيرة|معلقة شاي|ملعقة شاي|teaspoons?/i, 'tsp'],
  [/^(حبة|حبات|قطعة|قطع|حبه|pieces?|pcs?|whole)$/i, 'piece'], [/^(فص|فصوص|cloves?)$/i, 'clove'], [/^(رشة|رشه|pinches|pinch)$/i, 'pinch'],
  [/^(علبة|علبه|cans?)$/i, 'can'], [/^(حزمة|ربطة|bunch(es)?)$/i, 'bunch'], [/^(كف|handfuls?)$/i, 'handful'],
];
const DIFF_SYNONYMS: [RegExp, 'easy' | 'medium' | 'hard'][] = [[/سهل|easy|simple|beginner/i, 'easy'], [/متوسط|medium|moderate|intermediate/i, 'medium'], [/صعب|hard|difficult|advanced/i, 'hard']];
const ING_TYPE_SYNONYMS: [RegExp, 'selected' | 'pantry' | 'optional'][] = [[/selected|main|primary|رئيسي|أساسي|اساسي/i, 'selected'], [/pantry|staple|مخزن|بهار|أساسيات/i, 'pantry'], [/optional|secondary|extra|إضافي|اضافي|اختياري/i, 'optional']];
const pickEnum = <T extends string>(v: unknown, values: readonly T[], syn: [RegExp, T][]): T | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().toLowerCase();
  const exact = values.find((x) => x === t);
  if (exact) return exact;
  return syn.find(([re]) => re.test(v))?.[1];
};

export function normalizeAiOutput(raw: unknown, hints: { mealType?: string; selectedNames?: string[]; pantryNames?: string[] } = {}): unknown {
  let cur = raw;
  for (let i = 0; i < 2 && typeof cur === 'string'; i++) {
    const parsed = tryParse(cur);
    if (parsed === undefined) break;
    cur = parsed;
  }
  if (!cur || typeof cur !== 'object' || Array.isArray(cur)) return cur;
  const obj = cur as Record<string, unknown>;
  if (!Array.isArray(obj.recipes)) return cur;
  // the envelope is a strictObject too: gpt-oss sometimes adds siblings (matchedIngredients,
  // optionalAdditions) or an empty-string reason — both fail the schema for no content reason
  const envelope: Record<string, unknown> = { recipes: obj.recipes };
  if (typeof obj.reason === 'string' && obj.reason.trim()) envelope.reason = obj.reason;
  return { ...envelope, recipes: obj.recipes.map((r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return r;
    const rec = stripTo({ ...(r as Record<string, unknown>) }, RECIPE_KEYS);
    if (Array.isArray(rec.steps)) rec.steps = rec.steps.map(normalizeStep);
    if (Array.isArray(rec.ingredients)) rec.ingredients = rec.ingredients.map((i) => {
      if (!i || typeof i !== 'object' || Array.isArray(i)) return i;
      const ing = stripTo(i as Record<string, unknown>, INGREDIENT_KEYS);
      // gpt-oss fills optional text fields with "" instead of omitting them; an empty optional
      // string fails min(1) for no content reason (real groq failure: ingredients.N.note x3 recipes).
      if (typeof ing.note === 'string' && !ing.note.trim()) delete ing.note;
      if (typeof ing.unit === 'string') {
        const t = ing.unit.trim();
        ing.unit = t === '' ? null : (pickEnum(t, UNITS, UNIT_SYNONYMS) ?? ing.unit);
      }
      const it = pickEnum(ing.ingredientType, ['selected', 'pantry', 'optional'] as const, ING_TYPE_SYNONYMS);
      if (it) ing.ingredientType = it;
      // Owner 6:30 AM: the AI tags core vs secondary; when it omits the tag, fill mechanically from the type
      // (selected -> core, pantry/optional -> not). An explicit boolean tag always wins.
      if (typeof ing.core !== 'boolean') ing.core = ing.ingredientType === 'selected';
      if (typeof ing.quantity === 'string' && ing.quantity.trim() !== '' && Number.isFinite(Number(ing.quantity))) ing.quantity = Number(ing.quantity);
      if (typeof ing.optional !== 'boolean' && ing.optional !== undefined) ing.optional = ing.optional === 'true' || ing.optional === 1;
      return ing;
    });
    if (typeof rec.id === 'string' && !rec.id.trim()) delete rec.id;
    {
      const df = pickEnum(rec.difficulty, ['easy', 'medium', 'hard'] as const, DIFF_SYNONYMS);
      if (df) rec.difficulty = df;
      const dt = pickEnum(rec.dishType, DISH_TYPES, DISH_SYNONYMS);
      if (dt) rec.dishType = dt;
      else if (typeof rec.dishType === 'string' || rec.dishType === undefined) rec.dishType = 'generic';
      const mt = pickEnum(rec.mealType, MEAL_TYPES, MEAL_SYNONYMS) ?? pickEnum(hints.mealType, MEAL_TYPES, MEAL_SYNONYMS);
      if (mt) rec.mealType = mt;
    }
    // Required collection fields the model sometimes omits entirely; [] is their neutral value
    // (real groq failure: optionalAdditions/matchedIngredients missing on the feedback retry).
    // The model adds a catalog SECONDARY ingredient (lemon, parsley) it was not given but forgets the optional flags.
    // Flag it for the model (type optional, optional true, listed in optionalAdditions, same name). The validator still
    // decides: a non-secondary extra stays FORBIDDEN_MAIN, and a user-selected or pantry item is never touched.
    // A selected ingredient written in a derived form ("جبنة مبشورة" for the selected "جبنة") is rejected as
    // SELECTED_NOT_PROVIDED. Rename it to the selected name the user gave; the original wording moves to the note.
    // Only an exact catalog match or a whole-word match of a selected name counts; nothing else is touched.
    if (Array.isArray(rec.ingredients) && hints.selectedNames?.length) {
      const sel = hints.selectedNames.map((n) => ({ n, key: normalizeText(n), id: matchCatalog(n)?.id }));
      for (const ing of rec.ingredients as Record<string, unknown>[]) {
        if (!ing || typeof ing.name !== 'string' || ing.ingredientType !== 'selected') continue;
        const k = normalizeText(ing.name);
        if (sel.some((x) => x.key === k)) continue;
        const words = k.split(/\s+/);
        const hit = sel.find((x) => (x.id && matchCatalog(ing.name as string)?.id === x.id) || words.includes(x.key));
        if (!hit) continue;
        if (typeof ing.note !== 'string' || !ing.note.trim()) ing.note = ing.name;
        ing.name = hit.n;
      }
    }
    if (Array.isArray(rec.ingredients) && hints.selectedNames) {
      const given = new Set([...(hints.selectedNames ?? []), ...(hints.pantryNames ?? [])].map((n) => matchCatalog(n)?.id ?? `t:${normalizeText(n)}`));
      const added: string[] = Array.isArray(rec.optionalAdditions) ? [...(rec.optionalAdditions as string[])] : typeof rec.optionalAdditions === 'string' ? [] : [];
      for (const ing of rec.ingredients as Record<string, unknown>[]) {
        if (!ing || typeof ing.name !== 'string') continue;
        const hit = matchCatalog(ing.name);
        if (!hit || hit.role !== 'secondary' || given.has(hit.id)) continue;
        ing.ingredientType = 'optional';
        ing.optional = true;
        if (!added.some((n) => normalizeText(n) === normalizeText(ing.name as string))) added.push(ing.name);
      }
      if (typeof rec.optionalAdditions !== 'string') rec.optionalAdditions = added.slice(0, 6);
    }
    for (const k of ['tips', 'optionalAdditions', 'matchedIngredients']) {
      // a single string where a list is expected (real Workers AI failure for tips): same words, as a list
      if (typeof rec[k] === 'string') rec[k] = (rec[k] as string).split(/\n+|[،؛;]\s*/).map((x) => x.trim()).filter(Boolean);
      if (rec[k] === undefined || rec[k] === null || (typeof rec[k] === 'string')) rec[k] = [];
    }
    return rec;
  }) };
}
