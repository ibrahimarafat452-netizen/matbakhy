import type { NavigateFunction } from 'react-router-dom';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';
import { saveServings } from './servings';

/** UX2: every way into cooking lands on the same steps screen (/cook), with the servings chosen outside already applied to the quantities in the steps. */
export function goCook(nav: NavigateFunction, recipe: { id?: string }, servings: number, replace = false): void {
  if (!recipe.id) return;
  cacheRecipes([recipe as unknown as StoredRecipe]);
  saveServings(recipe.id, servings);
  nav(`/cook/${recipe.id}`, { replace });
}
