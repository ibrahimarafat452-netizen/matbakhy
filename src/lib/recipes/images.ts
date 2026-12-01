// dishType -> local illustration (designer's v3 library). The a/b variant is picked by a stable
// hash of the recipe name so two recipes of the same type rarely share an image, and the same
// recipe always gets the same one. Unknown types fall back to the generic bowl.
import { DISH_TYPES } from '@/lib/recipe-engine/schema';

export function nameHash(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return h;
}

export function dishImage(dishType: string, recipeName: string): string {
  const type = (DISH_TYPES as readonly string[]).includes(dishType) ? dishType : 'generic';
  return `/illustrations/${type}${nameHash(recipeName) % 2 === 1 ? '-b' : ''}.svg`;
}
