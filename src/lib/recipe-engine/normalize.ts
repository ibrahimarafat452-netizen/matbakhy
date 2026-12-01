// Defensive normalization of raw AI output BEFORE schema validation. Free-tier models
// (notably gpt-oss-20b via Groq) sometimes double-encode: the whole payload as a JSON
// string, step entries as plain strings, or an instruction whose value is itself a JSON
// string like "{\"instruction\":\"...\"}". Repair the shape; never invent content.
// Anything still malformed after repair falls through to the normal validator rejections.

// All AI-facing schemas are strictObject: a single extra key (gpt-oss loves adding
// "matchedIngredients") fails the whole recipe. Strip keys the schema does not declare
// at each strict level; this drops annotations, never content the validator checks.
import { aiRecipeSchema, recipeIngredientSchema, recipeStepSchema } from './schema';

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
export function normalizeAiOutput(raw: unknown): unknown {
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
      return ing;
    });
    if (typeof rec.id === 'string' && !rec.id.trim()) delete rec.id;
    // Required collection fields the model sometimes omits entirely; [] is their neutral value
    // (real groq failure: optionalAdditions/matchedIngredients missing on the feedback retry).
    for (const k of ['tips', 'optionalAdditions', 'matchedIngredients']) if (rec[k] === undefined) rec[k] = [];
    return rec;
  }) };
}
