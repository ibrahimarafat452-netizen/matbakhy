import { TAXONOMY, type TaxonomyCategory } from '../contract/taxonomy';
import { INGREDIENT_PHOTOS } from './images';

export interface CatalogIngredient { id: string; nameAr: string; category: TaxonomyCategory; image?: string; tint: string }
// Selectable = taxonomy roles main/secondary (catalog v4), in taxonomy display order. Pantry stays for Settings;
// 'typing' entries never display (text-match only, owner 2026-12-02).
// The generic «كبدة» is not a picker chip (Ibrahim via main, 2026-12-13): the liver round gave the picker «كبدة بقري»
// and «كبدة فراخ» instead, and three chips with one drawing confused the choice. The generic id still works for a typed
// «كبدة» and still sits in every liver dish's anyOf, so a cook who writes it opens the typed dishes too.
const PICKER_HIDDEN = new Set(['liver']);
const SELECTABLE: string[] = TAXONOMY.filter((t) => (t.role === 'main' || t.role === 'secondary') && !PICKER_HIDDEN.has(t.id)).map((t) => t.id);
const TINTS = ['#F3E3C8', '#E3EAD9', '#F7E2DB', '#FAF0D7', '#E4EADF', '#F1E6D6'];
export const CATALOG: CatalogIngredient[] = SELECTABLE.map((id, i) => {
  const t = TAXONOMY.find((x) => x.id === id)!;
  return { id, nameAr: t.nameAr, category: t.category, image: INGREDIENT_PHOTOS[id], tint: TINTS[i % TINTS.length]! };
});
export const CATEGORIES: TaxonomyCategory[] = ['vegetables', 'protein', 'carbs', 'dairy', 'extras'];
export const PANTRY_DEFAULT = TAXONOMY.filter((t) => t.role === 'pantry').map((t) => ({ id: t.id, nameAr: t.nameAr }));
export const USUAL_DEFAULT = ['onion', 'tomato', 'eggs', 'rice'];
export const TINT_FOR = (key: string) => TINTS[[...key].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length]!;
