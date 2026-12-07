// Serving scaler with per-unit rounding. Pure functions; no AI involved.
import { matchCatalog } from '../ingredients/taxonomy';
import type { Recipe, Unit } from './schema';

const nearest = (v: number, step: number) => Math.round(v / step) * step;
const clean = (v: number) => Math.round(v * 1000) / 1000;

/** Vegetables and lemon-like pieces may be halved; everything else (eggs, cans, cloves) is whole. */
function halvable(name: string): boolean {
  const c = matchCatalog(name);
  return !!c && (c.category === 'vegetables' || c.id === 'lemon');
}

export function scaleQuantity(q: number | null, unit: Unit | null, ratio: number, name = ''): { quantity: number | null; unit: Unit | null } {
  if (q === null || unit === 'pinch' || ratio === 1) return { quantity: q, unit }; // pinch and "to taste" never scale
  const v = q * ratio;
  switch (unit) {
    case 'piece': case 'clove': case 'can': {
      const step = unit === 'piece' && halvable(name) ? 0.5 : 1;
      return { quantity: Math.max(1, clean(nearest(v, step))), unit };
    }
    case 'g': case 'ml': {
      const step = v < 100 ? 5 : 10;
      const r = Math.max(step, nearest(v, step));
      // QA 2026-12-08 (item 3): 800 g x 8/6 = 1067 g used to convert to «كيلو» (nearest quarter of a kilo), so 67 g
      // vanished. The conversion is up to the next 100 g, so the cook never gets less than the scaled amount.
      if (r >= 1000) return { quantity: clean(Math.ceil(r / 100) / 10), unit: unit === 'g' ? 'kg' : 'l' };
      return { quantity: r, unit };
    }
    case 'kg': case 'l': return { quantity: Math.max(0.1, clean(nearest(v, 0.1))), unit };
    case 'tsp': case 'tbsp': case 'cup': return { quantity: Math.max(0.25, clean(nearest(v, 0.25))), unit };
    case 'bunch': case 'handful': return { quantity: Math.max(0.5, clean(nearest(v, 0.5))), unit };
    default: return { quantity: clean(v), unit };
  }
}

export function scaleRecipe(r: Recipe, target: number): Recipe {
  if (!Number.isInteger(target) || target < 1 || target > 12) throw new RangeError('servings must be an integer 1..12');
  const ratio = target / r.servings;
  return { ...r, servings: target, ingredients: r.ingredients.map((i) => ({ ...i, ...scaleQuantity(i.quantity, i.unit, ratio, i.name) })) };
}
