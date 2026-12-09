import type { NavigateFunction } from 'react-router-dom';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';

/** UX2: every way into cooking lands on the same steps screen (/cook), with the servings chosen outside already applied to the quantities in the steps. */
export function goCook(nav: NavigateFunction, recipe: { id?: string }, _servings: number, replace = false, start = false): void {
  if (!recipe.id) return;
  cacheRecipes([recipe as unknown as StoredRecipe]);
  // Ibrahim via main 2026-12-07: a dish opens on its own count, so nothing is written into its slot here. No dish inherits
  // the app-wide count any more; the fridge -> stove -> dish flow is not special.
  // main 2026-12-08 (Ibrahim): the stove's «يلا نطبخ» must land on step one, not on the cook screen's own start gate - the
  // second «يلا نطبخ» was the duplicate gate 345c891 removed. The stove passes start=true so there is still one gate.
  nav(`/cook/${recipe.id}`, { replace, ...(start ? { state: { start: true } } : {}) });
}
