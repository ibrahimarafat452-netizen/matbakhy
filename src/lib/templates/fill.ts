/** Fill an authored template from what the cook picked. No AI, no free-form text: the name, steps and tips all
 *  come from the template's own written text and the catalog names of the chosen ingredients.
 *  Honest by construction: a dish is only produced when the template's required slots are all covered by the
 *  pick, and every optional slot the cook lacks is returned as «ناقصك …» rather than silently dropped. */
import type { Recipe } from '../recipe-engine/schema';
import type { MealType } from '../../contract/schema';
import { getById } from '../ingredients/taxonomy';
import { isCarrier, nameOf, slotOf, type Slot } from './families';
import { TEMPLATES, type Template } from './templates';

/** Staples the template assumes; each is a real pantry id in the catalog. */
const STAPLES = ['salt', 'oil', 'garlic', 'onion', 'cumin', 'tomato_paste'];

export interface FilledDish { template: Template; recipe: Recipe; missing: string[] }

const ing = (id: string, core: boolean, pantry: boolean): Recipe['ingredients'][number] => ({
  name: nameOf(id),
  quantity: null,
  unit: null,
  ingredientType: pantry ? 'pantry' : 'selected',
  core,
  optional: false,
});

/** The best template for this pick, filled honestly, or null when no template's required slots fit. */
export function fillFromPicks(
  picks: ReadonlySet<string>,
  _have: ReadonlySet<string>,
  opts: { servings: number; mealType: MealType },
): FilledDish | null {
  // nothing that can carry a dish on its own (no protein, no starch, no egg): the honest answer is «ضيف مكون», not a
  // dish built around a lone tomato or cucumber (Ibrahim via main 2026-12-03).
  if (![...picks].some(isCarrier)) return null;
  const filled: Partial<Record<Slot, string>> = {};
  for (const id of picks) { const s = slotOf(id); if (s && !filled[s]) filled[s] = id; }
  let best: { t: Template; score: number } | null = null;
  for (const t of TEMPLATES) {
    if (opts.mealType !== 'any' && !t.mealTypes.includes(opts.mealType)) continue;
    if (!t.slots.every((s) => !s.required || filled[s.slot])) continue;
    const score = t.slots.filter((s) => filled[s.slot]).length;
    if (!best || score > best.score) best = { t, score };
  }
  if (!best) return null;
  const t = best.t;
  const used = t.slots.map((s) => filled[s.slot]).filter((x): x is string => !!x);
  const missing = t.slots.filter((s) => !filled[s.slot] && !s.required).map((s) => s.hint);
  // templates receive display names: the text they build is read by a cook, never by the engine
  const named: Partial<Record<Slot, string>> = {};
  for (const [slot, id] of Object.entries(filled)) if (id) named[slot as Slot] = nameOf(id);
  const steps = t.steps(named);
  const cook = steps.reduce((a, s) => a + (s.durationMinutes ?? 0), 0);
  const recipe: Recipe = {
    id: `tpl:${t.id}:${used.join('-')}`.slice(0, 80),
    name: t.name(named),
    description: t.description(named).slice(0, 240),
    mealType: opts.mealType === 'any' ? (t.mealTypes[0] ?? 'lunch') : opts.mealType,
    dishType: t.dishType,
    servings: opts.servings,
    prepTimeMinutes: 10,
    cookTimeMinutes: cook,
    totalTimeMinutes: cook + 10,
    difficulty: 'easy',
    ingredients: [
      ...used.map((id) => ing(id, true, false)),
      ...STAPLES.filter((id) => getById(id)).map((id) => ing(id, false, true)),
    ],
    steps: steps.map((s, i) => ({ order: i + 1, instruction: s.instruction.slice(0, 400), ...(s.durationMinutes ? { durationMinutes: s.durationMinutes } : {}) })),
    tips: t.tips(named).map((x) => x.slice(0, 200)).slice(0, 6),
    optionalAdditions: missing.map((m) => m.slice(0, 60)).slice(0, 6),
    matchedIngredients: used.map((id) => nameOf(id)).slice(0, 30),
    matchStatus: missing.length ? 'needs_small_addition' : 'fully_matched',
  };
  return { template: t, recipe, missing };
}

/** Does any authored template fit this pick? Used by the measurement and by the serve path. */
export const canFill = (picks: ReadonlySet<string>, mealType: MealType): boolean =>
  fillFromPicks(picks, picks, { servings: 2, mealType }) !== null;

/** Default OFF: templates are served only when this flag is on. */
export const TEMPLATES_ENABLED = false;
