/** Ingredient families: which ingredients may stand in for which, honestly.
 *  Used by the authored templates (src/lib/templates/templates.ts) to fill a slot from the cook's own pick.
 *  A family only lists swaps that keep the dish the dish: any white fish in a tray bake, rice or pasta as the
 *  base, any leafy green where greens are a filling. Nothing here invents a dish or a time. */
import { CATALOG, getById, type Category } from '../ingredients/taxonomy';

export type Slot = 'protein' | 'veg' | 'starch' | 'egg' | 'dairy';

/** Tight families: members are interchangeable inside a template, not in general cooking. */
export const FAMILIES: Record<string, string[]> = {
  white_fish: ['renga', 'tilapia', 'cod', 'sea_bass', 'bouri', 'mackerel'],
  leafy_green: ['spinach', 'chard', 'arugula', 'purslane'],
  starchy_base: ['rice', 'pasta', 'bulgur', 'freekeh', 'couscous', 'potato', 'bread'],
  legume: ['lentils', 'chickpeas', 'white_beans', 'red_beans', 'cowpeas', 'black_beans'],
  soft_cheese: ['white_cheese', 'mozzarella', 'cheddar_cheese', 'romi_cheese'],
  poultry: ['chicken', 'duck'],
  red_meat: ['beef', 'minced_beef', 'lamb'],
};

const familyOfId = new Map<string, string>();
for (const [fam, ids] of Object.entries(FAMILIES)) for (const id of ids) if (!familyOfId.has(id)) familyOfId.set(id, fam);

/** The family an ingredient belongs to, when it has one. */
export const familyOf = (id: string): string | undefined => familyOfId.get(id);
/** Members of the same family (never including the id itself). */
export const siblingsOf = (id: string): string[] => {
  const f = familyOfId.get(id);
  return f ? FAMILIES[f]!.filter((x) => x !== id) : [];
};

/** Which slot an ingredient can fill in a template. Category decides; families only widen the label. */
export function slotOf(id: string): Slot | null {
  const c = CATALOG.find((x) => x.id === id);
  // pantry is assumed everywhere and never a slot; a 'typing' ingredient is fine when the cook actually picked it
  if (!c || c.role === 'pantry') return null;
  if (id === 'eggs') return 'egg';
  const fam = familyOfId.get(id);
  if (fam === 'white_fish' || fam === 'poultry' || fam === 'red_meat' || fam === 'legume') return 'protein';
  if (fam === 'leafy_green') return 'veg';
  if (fam === 'starchy_base') return 'starch';
  if (fam === 'soft_cheese') return 'dairy';
  const byCat: Record<Category, Slot | null> = { protein: 'protein', vegetables: 'veg', carbs: 'starch', dairy: 'dairy', extras: null };
  return byCat[c.category] ?? null;
}


/** A carrier is something that can hold a dish on its own: a protein, a starch, or an egg (Ibrahim via main 2026-12-03).
 *  A lone tomato or cucumber is not a dish; it is a reason to ask the cook for one more ingredient. */
const CARRIER_FAMILIES = new Set(['white_fish', 'poultry', 'red_meat', 'legume', 'starchy_base']);
export function isCarrier(id: string): boolean {
  if (id === 'eggs') return true;
  const fam = familyOfId.get(id);
  return !!fam && CARRIER_FAMILIES.has(fam);
}

/** The Arabic name of a catalog id, for building a dish name from what was actually chosen. */
export const nameOf = (id: string): string => getById(id)?.nameAr ?? CATALOG.find((c) => c.id === id)?.nameAr ?? id;
