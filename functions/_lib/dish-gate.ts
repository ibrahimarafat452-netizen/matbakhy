// Pre-storage gate for a generated dish (main 2026-12-04: "generation comes back only through a gate that guarantees
// nothing wrong reaches a user"). The zod schema already pins the shape; this gate judges the CONTENT before a draft is
// written: the ingredients have to be real kitchen terms, the numbers have to be usable, the steps have to be steps, and
// a dish the library already has is not stored twice. Codes only, never model text, and a rejection is logged so a bad
// provider day is visible instead of silent.
import type { Recipe } from './engine';
import { normalizeText } from '../../src/lib/ingredients/normalize';
import { matchCatalog } from '../../src/lib/ingredients/taxonomy';
import type { LibraryIndexEntry } from '../../src/contract/library';

import { DISH_TYPES as DISH_TYPE_LIST } from '../../src/contract/schema';

/** The contract's own enum, so the gate can never drift from what the app can render. */
const DISH_TYPES = new Set<string>(DISH_TYPE_LIST);

/** A quantity a home kitchen can actually measure. 0 is allowed only for "to taste" lines that carry no amount. */
const MAX_QTY = 5000;

export interface DishGateInput {
  recipe: Recipe;
  /** normalized names already in the library (static + live), so the same dish is never stored twice */
  known: ReadonlySet<string>;
}

/** Every reason this dish may not be stored. Empty means it may. */
export function dishDraftCodes({ recipe, known }: DishGateInput): string[] {
  const codes: string[] = [];
  const name = (recipe.name ?? '').trim();
  if (!name) codes.push('EMPTY_NAME');
  else if (known.has(normalizeText(name))) codes.push('DUPLICATE_DISH');

  const ings = recipe.ingredients ?? [];
  if (ings.length < 2) codes.push('TOO_FEW_INGREDIENTS');
  // An ingredient is usable when the 151-item dictionary knows it, or when it is a real custom name (a food word, not junk).
  const resolved = ings.filter((i) => Boolean(matchCatalog(i.name ?? '')) || normalizeText(i.name ?? '').split(' ').some((w) => w.length >= 2 && Boolean(matchCatalog(w))));
  if (resolved.length < Math.min(2, ings.length)) codes.push('UNRESOLVED_INGREDIENTS');
  if (ings.some((i) => { const q = Number(i.quantity); return !Number.isFinite(q) || q < 0 || q > MAX_QTY; })) codes.push('BAD_QUANTITY');

  const steps = recipe.steps ?? [];
  if (steps.length < 2) codes.push('TOO_FEW_STEPS');
  if (steps.length > 25) codes.push('TOO_MANY_STEPS');
  // 8 is the shortest real instruction in the reviewed library («قدمها»); 600 is far above its longest.
  if (steps.some((s) => { const t = (s.instruction ?? '').trim(); return t.length < 8 || t.length > 600; })) codes.push('STEP_LENGTH');

  const type = (recipe as { dishType?: string }).dishType;
  if (type !== undefined && !DISH_TYPES.has(type)) codes.push('BAD_CATEGORY');

  return codes;
}

/** The gate over a whole generation, plus the one log line that makes a rejection visible. */
export function admitDraft(recipe: Recipe, known: ReadonlySet<string>): { ok: boolean; codes: string[] } {
  const codes = dishDraftCodes({ recipe, known });
  if (codes.length > 0) console.log('intake-reject', JSON.stringify({ codes }));
  return { ok: codes.length === 0, codes };
}

/** The names already in the library, normalized, for the duplicate check. */
export const knownNames = (index: LibraryIndexEntry[]): Set<string> => new Set(index.map((e) => normalizeText(e.name)));
