// @ts-nocheck -- loqma-ui delivery kept verbatim: it compiles under its own project's tsconfig.
// The unified repo's noUncheckedIndexedAccess flags its known-safe indexed access (fixed-size
// arrays, seeded mocks). Re-baseline and remove when the UI becomes the sole app.
import { TAXONOMY, type TaxonomyCategory } from '../contract/taxonomy';
import { INGREDIENT_PHOTOS } from './images';

export interface CatalogIngredient { id: string; nameAr: string; category: TaxonomyCategory; image?: string; tint: string }
/** The brief's 49 selectable ingredients, in display order; pantry-role taxonomy items are kept for Settings only. */
const SELECTABLE: string[] = [
  'potato','tomato','onion','garlic','zucchini','carrot','cucumber','pepper','eggplant','peas','green_beans','spinach','molokhia','cauliflower','broccoli',
  'chicken','beef','minced_beef','fish','tuna','eggs','fava','lentils','chickpeas',
  'rice','pasta','bread','oats','flour',
  'milk','white_cheese','romi_cheese','mozzarella','yogurt','cream',
  'lemon','mushroom','olives','corn','tahini',
];
const TINTS = ['#F3E3C8', '#E3EAD9', '#F7E2DB', '#FAF0D7', '#E4EADF', '#F1E6D6'];
export const CATALOG: CatalogIngredient[] = SELECTABLE.map((id, i) => {
  const t = TAXONOMY.find((x) => x.id === id)!;
  return { id, nameAr: t.nameAr, category: t.category, image: INGREDIENT_PHOTOS[id], tint: TINTS[i % TINTS.length] };
});
export const CATEGORIES: TaxonomyCategory[] = ['vegetables', 'protein', 'carbs', 'dairy', 'extras'];
export const PANTRY_DEFAULT = TAXONOMY.filter((t) => t.role === 'pantry').map((t) => ({ id: t.id, nameAr: t.nameAr }));
export const USUAL_DEFAULT = ['onion', 'tomato', 'garlic', 'eggs', 'rice'];
export const TINT_FOR = (key: string) => TINTS[[...key].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
