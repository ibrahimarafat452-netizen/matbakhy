// Deterministic recipe validator. Ingredient roles come from the taxonomy; the AI is never asked to judge them.
import { CATALOG, customId, getById, matchCatalog, resolveInput, type Role } from '../ingredients/taxonomy';
import { normalizeText } from '../ingredients/normalize';
import { aiRecipeSchema, type AiRecipe, type GenerateRequest, type MatchStatus, type Recipe } from './schema';
import { QUICK_MAX_MINUTES, totalWithWait } from '../../contract/library';
import { productFor, PRODUCT_NAMES } from '../../contract/productAliases';

export type RejectReason =
  | 'SCHEMA_INVALID' | 'SELECTED_NOT_PROVIDED' | 'FORBIDDEN_MAIN' | 'OPTIONAL_NOT_FLAGGED' | 'NO_SELECTED_USED'
  | 'TIME_MISMATCH' | 'QUICK_TOO_LONG' | 'SERVINGS_MISMATCH' | 'STEPS_ORDER' | 'STEP_COUNT' | 'DUPLICATE' | 'NUTRITION_TEXT' | 'HARAM';
export interface Rejection { index: number; name?: string; reasons: { code: RejectReason; detail?: string }[] }
export interface ValidationResult { valid: Recipe[]; rejected: Rejection[] }

export interface Selected { key: string; role: Role; nameAr: string }
export interface Context {
  /** invent mode («فاجئني»): selected-usage rules are off — the invention picks its own catalog mains (owner-approved exception). */
  invent?: boolean;
  selected: Selected[];
  pantryKeys: Set<string>;
  servings: number;
  quick: boolean;
  excluded: string[];
  /** the requested meal and the device's recently served dish names (library ranking only) */
  mealType?: GenerateRequest['mealType'];
  recent?: string[];
  /** the device's rotation counter for this fridge; absent = the Cairo calendar day */
  rotation?: number;
  /** the page this device was served last time for the same fridge, in order: the nine guaranteed dishes of the next step
   *  (Ibrahim 2026-12-08 via main). Absent on a fresh install - then the first page is the plain ranked fifteen. */
  /** per dish: the step it was last shown on, and how many times it has been shown (device state, never stored server-side) */
  shown?: Record<string, { step: number; count: number }>;
  /** dish names the cook actually cooked AND rated in the last two Cairo days (device daftar): never served (Ibrahim 2026-12-08). */
  held?: string[];
}

/** Builds the validation context from a (schema-valid) request. Custom names are sanitised the same way as in the UI. */
export function buildContext(req: GenerateRequest): Context {
  const selected: Selected[] = [];
  const seen = new Set<string>();
  for (const i of req.ingredients) {
    // A typed product the library names («تيرياكي»، «كيمتشي»، «حليب جوز هند»…) is that product, whether the client sent its id
    // or only its text (src/contract/productAliases.ts). It is a real ingredient the dishes carry, so it is selected as main
    // exactly like a catalog item.
    const product = productFor(i.name) ?? (i.id && i.id.startsWith('custom:') ? i.id : undefined);
    if (product) { if (!seen.has(product)) { seen.add(product); selected.push({ key: product, role: 'main', nameAr: PRODUCT_NAMES[product] ?? i.name }); } continue; }
    const byId = i.id ? getById(i.id) : undefined; // contract v1.1: a known catalog id wins over the name
    const r = byId ? { kind: 'catalog' as const, ingredient: byId } : resolveInput(i.name, { strict: true }); // server side: never guess a catalog item from a typo (سلمون->ليمون, كينوا->فينو measured); the client resolves typos before sending
    if (r.kind === 'invalid') continue;
    const s: Selected = r.kind === 'catalog' ? { key: r.ingredient.id, role: r.ingredient.role, nameAr: r.ingredient.nameAr } : { key: r.id, role: i.role ?? 'main', nameAr: r.nameAr };
    if (!seen.has(s.key)) { seen.add(s.key); selected.push(s); }
  }
  const pantryKeys = new Set<string>();
  for (const p of req.pantryIngredients) { const c = matchCatalog(p); pantryKeys.add(c ? c.id : customId(p)); }
  return { invent: req.mode === 'invent' || req.mode === 'dish', selected, pantryKeys, servings: req.servings, quick: req.preferences.quick, excluded: req.excludedRecipeNames, mealType: req.mealType, recent: req.recentRecipeNames, ...(req.rotationStep !== undefined ? { rotation: req.rotationStep } : {}), ...(() => { const s: Record<string, { step: number; count: number }> = {}; for (const r of req.shownRecently ?? []) s[r.id] = { step: r.step, count: r.count }; return Object.keys(s).length ? { shown: s } : {}; })(), ...(req.heldDishNames?.length ? { held: req.heldDishNames } : {}) };
}

// Longest catalog name/alias that appears as whole words inside the AI's ingredient name ("فراخ مسلوقة" -> chicken).
const entries = CATALOG.flatMap((i) => [i.nameAr, ...i.aliases].map((n) => ({ id: i.id, n: normalizeText(n) }))).sort((a, b) => b.n.length - a.n.length);
function containedId(norm: string): string | undefined {
  const padded = ` ${norm} `;
  return entries.find((e) => padded.includes(` ${e.n} `))?.id;
}
export function resolveName(name: string): { key: string; role: Role } {
  const hit = matchCatalog(name);
  if (hit) return { key: hit.id, role: hit.role };
  const product = productFor(name);
  if (product) return { key: product, role: 'main' }; // the typed product the cook actually selected
  const id = containedId(normalizeText(name));
  if (id) return { key: id, role: getById(id)!.role };
  return { key: customId(name), role: 'main' }; // unknown names are main (strict)
}

const NUTRITION = /سعر(ة|ات)\s*حراري|سعرات|كالوري|calor|kcal|بروتين|كربوهيدرات|carbs?\b|macro|تخسيس|تنحيف|دايت|detox|يعالج|علاج|المناعة/i;
const textsOf = (r: AiRecipe) => [r.name, r.description, ...r.tips, ...r.optionalAdditions, ...r.ingredients.flatMap((i) => [i.name, i.note ?? '']), ...r.steps.map((s) => s.instruction)];

export function validateOne(raw: unknown, ctx: Context): { recipe?: AiRecipe; reasons: Rejection['reasons']; usedSelected: string[]; optionalCount: number } {
  const parsed = aiRecipeSchema.safeParse(raw);
  if (!parsed.success) return { reasons: [{ code: 'SCHEMA_INVALID', detail: parsed.error.issues[0]?.path.join('.') }], usedSelected: [], optionalCount: 0 };
  const r = parsed.data;
  const reasons: Rejection['reasons'] = [];
  const add = (code: RejectReason, detail?: string) => reasons.push({ code, detail });
  const selByKey = new Map(ctx.selected.map((s) => [s.key, s]));
  const usedSelected = new Set<string>();
  const optionalNames = new Set(r.optionalAdditions.map((n) => normalizeText(n)));
  const flaggedOptional = new Set<string>();

  for (const ing of r.ingredients) {
    const { key, role } = resolveName(ing.name);
    const sel = selByKey.get(key) ?? ctx.selected.find((s) => s.key === customId(ing.name));
    const isSelected = !!sel;
    const isPantry = role === 'pantry' || ctx.pantryKeys.has(key);
    if (ing.ingredientType === 'selected') {
      if (isSelected) { if (sel.role === 'main') usedSelected.add(sel.key); }
      else if (!ctx.invent) { add('SELECTED_NOT_PROVIDED', ing.name); }
      continue;
    }
    if (isPantry) { if (ing.ingredientType !== 'pantry') add('FORBIDDEN_MAIN', `${ing.name} is pantry but typed ${ing.ingredientType}`); continue; }
    const secondary = isSelected ? sel.role === 'secondary' : role === 'secondary';
    if (!secondary) { add('FORBIDDEN_MAIN', ing.name); continue; }
    // allowed small addition: must be flagged optional everywhere
    if (ing.ingredientType !== 'optional' || !ing.optional || !optionalNames.has(normalizeText(ing.name))) add('OPTIONAL_NOT_FLAGGED', ing.name);
    else flaggedOptional.add(normalizeText(ing.name));
  }
  for (const n of optionalNames) if (!flaggedOptional.has(n) && !r.ingredients.some((i) => normalizeText(i.name) === n && i.optional)) add('OPTIONAL_NOT_FLAGGED', `listed but not an optional ingredient: ${n}`);
  if (r.ingredients.some((i) => i.optional && i.ingredientType !== 'optional')) add('OPTIONAL_NOT_FLAGGED', 'optional flag without optional type');
  if (usedSelected.size === 0 && !ctx.invent) add('NO_SELECTED_USED');

  if (r.totalTimeMinutes !== r.prepTimeMinutes + r.cookTimeMinutes) add('TIME_MISMATCH', `${r.prepTimeMinutes}+${r.cookTimeMinutes}!=${r.totalTimeMinutes}`);
  // «سريع» is one rule for the data and the validator (Ibrahim, via main 2026-12-06): 35 minutes counting the wait.
  // It used to be 30 on the active time here, which disagreed with the tags the library ships.
  if (ctx.quick && totalWithWait(r) > QUICK_MAX_MINUTES) add('QUICK_TOO_LONG', String(totalWithWait(r)));
  if (r.servings !== ctx.servings) add('SERVINGS_MISMATCH', `${r.servings}!=${ctx.servings}`);
  if (r.steps.length < 2 || r.steps.length > 15) add('STEP_COUNT', String(r.steps.length));
  if (r.steps.some((s, i) => s.order !== i + 1)) add('STEPS_ORDER');
  if (textsOf(r).some((t) => NUTRITION.test(t))) add('NUTRITION_TEXT');
  return { recipe: reasons.length ? undefined : r, reasons, usedSelected: [...usedSelected], optionalCount: r.optionalAdditions.length };
}

const ingKeys = (r: AiRecipe) => new Set(r.ingredients.map((i) => resolveName(i.name).key));
function overlap(a: Set<string>, b: Set<string>) { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); }

/**
 * Validates a batch. Duplicate rule: same normalized name as an earlier recipe or an excluded name, OR the same dish type with
 * >= 70% ingredient-set overlap (Jaccard). The dish type condition avoids rejecting every recipe when the user only selected two or three ingredients.
 */
export function validateRecipes(raws: unknown[], ctx: Context, newId: () => string = () => crypto.randomUUID()): ValidationResult {
  const valid: Recipe[] = []; const rejected: Rejection[] = [];
  const kept: AiRecipe[] = [];
  const excluded = new Set(ctx.excluded.map(normalizeText));
  raws.forEach((raw, index) => {
    const v = validateOne(raw, ctx);
    const name = typeof (raw as { name?: unknown })?.name === 'string' ? (raw as { name: string }).name : undefined;
    const reasons = [...v.reasons];
    if (v.recipe) {
      const n = normalizeText(v.recipe.name);
      const k = ingKeys(v.recipe);
      if (excluded.has(n) || kept.some((o) => normalizeText(o.name) === n || (o.dishType === v.recipe!.dishType && overlap(ingKeys(o), k) >= 0.7))) reasons.push({ code: 'DUPLICATE', detail: v.recipe.name });
    }
    if (reasons.length || !v.recipe) { rejected.push({ index, name, reasons }); return; }
    kept.push(v.recipe);
    const matchStatus: MatchStatus = v.recipe.optionalAdditions.length === 0 ? 'fully_matched' : 'needs_small_addition';
    const matched = ctx.selected.filter((s) => v.usedSelected.includes(s.key)).map((s) => s.key); // contract v1.1: ids, not names
    valid.push({ ...v.recipe, id: newId(), matchedIngredients: matched, matchStatus });
  });
  return { valid, rejected };
}

/** Feedback for a retry: reason codes only, never the model's own text. */
export const reasonsSummary = (rej: Rejection[]) => rej.map((r) => `recipe #${r.index + 1}: ${r.reasons.map((x) => x.code + (x.detail && /^[\p{L}\p{N} .:+!=>()-]{1,40}$/u.test(x.detail) ? ` (${x.detail})` : '')).join(', ')}`).join('; ');
