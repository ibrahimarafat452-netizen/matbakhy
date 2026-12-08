import { formatQuantity, TO_TASTE } from '@/lib/recipe-engine/format';
import type { Unit } from '@/lib/recipe-engine/schema';

/** Seasonings and staples a cook adds by eye: with no number they read «حسب الذوق», never a blank. */
const BY_TASTE = ['ملح', 'فلفل', 'كمون', 'قرفة', 'شطة', 'بهارات', 'زعتر', 'رشة', 'شطه'];

export interface LineIngredient { name: string; quantity?: number | null; unit?: string | null }

const words = (s: string): string => s.replace(/[^\p{L}\s]/gu, ' ');

export function isByTaste(name: string, quantity?: number | null): boolean {
  if (quantity != null && quantity > 0) return false;
  const n = words(name);
  return BY_TASTE.some((w) => n.includes(w));
}

/** One ingredient exactly as the user reads it: «نص كيلو لحمة مفرومة», scaled to the servings on screen.
 *  The library stores the amount in quantity/unit (never inside the name), so both parts are formatted here:
 *  spoken Egyptian fractions for small counts, plain numbers for grams, «حسب الذوق» for salt and pepper. */
export function ingredientLine(ing: LineIngredient, factor = 1): string {
  const amount = ingredientAmount(ing, factor);
  return amount ? `${amount} ${ing.name}` : ing.name;
}

/** Just the amount, for a row that shows the name and the amount in separate columns. Empty when there is none.
 *  `countedDigits` is for those separate-column tables: a counted thing reads as its plain number («١٫٧٥»), since the
 *  name in the next column already carries the noun. */
export function ingredientAmount(ing: LineIngredient, factor = 1, countedDigits = false): string {
  const f = factor > 0 ? factor : 1;
  const q = ing.quantity == null ? null : ing.quantity * f;
  if (q != null && q > 0) return formatQuantity(q, (ing.unit ?? null) as Unit | null, ing.name, countedDigits);
  return isByTaste(ing.name, ing.quantity) ? TO_TASTE : '';
}
