// Local, license-checked photos (see LICENSES.md). Swap this file to change photography.
import type { Recipe } from '../contract';
import { matchCatalog } from '../../lib/ingredients/taxonomy';

const dish = (n: string, count: number) => Array.from({ length: count }, (_, i) => `/img/dishes/${n}-${i + 1}.webp`);
export const DISH_PHOTOS = {
  shakshuka: dish('shakshuka', 3), koshari: dish('koshari', 3), molokhia: dish('molokhia', 2), lentil: dish('lentil-soup', 3),
  mahshi: dish('mahshi', 3), bechamel: dish('bechamel-pasta', 3), omelette: dish('omelette', 3), riceChicken: dish('rice-chicken', 3),
};
const P = DISH_PHOTOS;
/** dishType -> >= 3 local images (contract v1.1), picked by a stable hash of the recipe name */
const pool = (t: string) => [1, 2, 3].map((i) => `/img/pool/${t}-${i}.webp`);
export const DISH_TYPE_POOL: Record<Recipe['dishType'], string[]> = Object.fromEntries(
  ['stew', 'grill', 'stuffed', 'pastry', 'soup', 'generic', 'fried', 'dip', 'sandwich', 'salad', 'eggs', 'dessert', 'pasta', 'legumes', 'rice', 'fish'].map((t) => [t, pool(t)]),
) as Record<Recipe['dishType'], string[]>;
// 'side' (side dishes) has no pool art of its own yet: it borrows the generic pool so no image path is broken
DISH_TYPE_POOL.side = DISH_TYPE_POOL.generic;
export function hashString(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/**
 * Honest photo matching. Each pool photo shows one specific thing (checked by eye), so it may only illustrate a
 * recipe that really contains that thing. A pool photo is shown when the recipe's catalog ingredient ids satisfy the
 * photo's tag: `all` ids must be present, at least one of `any`, none of `not`. Otherwise (no honest match) the
 * neutral illustrated placeholder is used. Photos nobody can vouch for (salad-3, generic-1/3, pastry-1/2, dip-1)
 * are never used. Mismatch seen in review: a boiled-beef stew photo on a baked chicken-and-potato dish.
 */
interface Tag { all?: string[]; any?: string[]; not?: string[] }
const MEAT = ['beef', 'minced_beef', 'chicken', 'fish', 'tuna'];
export const PHOTO_TAGS: Record<string, Tag> = {
  'stew-1': { any: ['beef', 'minced_beef'] }, 'stew-2': { any: ['beef', 'minced_beef'] }, 'stew-3': { any: ['beef', 'minced_beef'] },
  'grill-1': { any: ['beef', 'minced_beef'] }, 'grill-2': { any: ['beef', 'minced_beef'] }, 'grill-3': { any: ['beef', 'minced_beef'] },
  'rice-1': { all: ['rice'], not: MEAT }, 'rice-2': { all: ['rice'], any: ['beef', 'minced_beef'] }, 'rice-3': { all: ['rice', 'chicken'] },
  'fried-1': { all: ['chicken'] }, 'fried-2': { all: ['chicken'] }, 'fried-3': { all: ['chicken'] },
  'generic-2': { all: ['molokhia'] },
  'stuffed-1': { all: ['eggplant'] }, 'stuffed-2': { all: ['tomato'] }, 'stuffed-3': { all: ['tomato'] },
  'legumes-1': { any: ['lentils', 'chickpeas', 'fava'] }, 'legumes-2': { all: ['fava'] }, 'legumes-3': { any: ['fava', 'lentils'] },
  'pastry-3': { any: ['beef', 'minced_beef'] },
  'eggs-1': { all: ['eggs', 'tomato'] }, 'eggs-2': { all: ['eggs', 'tomato'] }, 'eggs-3': { all: ['eggs'] },
  'pasta-1': { all: ['pasta'], any: ['beef', 'minced_beef'] }, 'pasta-2': { all: ['pasta'], any: ['beef', 'minced_beef'] }, 'pasta-3': { all: ['pasta'], any: ['beef', 'minced_beef'] },
  'fish-1': { all: ['fish'] }, 'fish-2': { all: ['fish'] }, 'fish-3': { all: ['fish'] },
  'soup-1': { all: ['lentils'] }, 'soup-2': { all: ['lentils', 'carrot'] }, 'soup-3': { all: ['carrot'] },
  'salad-1': { all: ['cucumber'] }, 'salad-2': { all: ['tomato'] },
  'sandwich-1': { any: ['fava', 'chickpeas'] }, 'sandwich-2': { any: ['chicken', 'beef', 'minced_beef'] }, 'sandwich-3': { any: ['white_cheese', 'romi_cheese', 'mozzarella'] },
  'dip-2': { all: ['eggplant'] }, 'dip-3': { any: ['chickpeas', 'tahini'] },
  'dessert-1': { all: ['flour'] }, 'dessert-2': { all: ['flour'] }, 'dessert-3': { all: ['flour'] },
};
/** Neutral illustrated placeholder (inline SVG, no external file, nothing to credit). */
export const PLACEHOLDER_IMAGE = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe9c9"/><stop offset="1" stop-color="#f0d3a2"/></linearGradient><linearGradient id="d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6e3"/><stop offset="1" stop-color="#e9cf9f"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><ellipse cx="200" cy="232" rx="150" ry="24" fill="#c28a4a" opacity=".28"/><ellipse cx="200" cy="222" rx="142" ry="22" fill="#f7ead0" stroke="#c28a4a" stroke-width="5"/><ellipse cx="200" cy="218" rx="108" ry="14" fill="none" stroke="#e1c590" stroke-width="3"/><path d="M92 214c0-70 48-112 108-112s108 42 108 112z" fill="url(#d)" stroke="#c28a4a" stroke-width="6" stroke-linejoin="round"/><path d="M122 196c6-34 28-58 56-66" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/><circle cx="200" cy="90" r="13" fill="#d9a24e" stroke="#c28a4a" stroke-width="5"/><path d="M160 70c-8-14 8-18 0-32M200 62c-8-14 8-18 0-32M240 70c-8-14 8-18 0-32" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>',
);
export const isPlaceholder = (src: string): boolean => src === PLACEHOLDER_IMAGE;
export function photoMatches(file: string, ids: ReadonlySet<string>): boolean {
  const tag = PHOTO_TAGS[file];
  if (!tag) return false;
  return (tag.all ?? []).every((i) => ids.has(i)) && (!tag.any || tag.any.some((i) => ids.has(i))) && !(tag.not ?? []).some((i) => ids.has(i));
}
/** A dish that really IS one of the photographed dishes (by its Arabic name) gets that dish's own photo. Never a lookalike. */
const NAME_PHOTOS: [RegExp, string][] = [
  [/شكشوك/, P.shakshuka[0]!], [/كشري|كشرى/, P.koshari[0]!], [/ملوخي/, P.molokhia[0]!], [/شورب[ةه] عدس/, P.lentil[0]!],
  [/محشي|محشى/, P.mahshi[0]!], [/بشاميل/, P.bechamel[0]!], [/أومليت|اومليت|عجة/, P.omelette[0]!], [/أرز بالفراخ|رز بالفراخ|فراخ بالرز|فراخ بالأرز/, P.riceChicken[0]!],
];
/** Stuffed dishes whose stuffing is NOT vegetables (ممبار, stuffed chicken/duck/pigeon, stuffed falafel): the neutral placeholder until they get their own art. */
/** Dishes with no honest photo. They show their own class drawing when they have one (see ART_CLASS_BY_ID), else the neutral plate. */
export const NEUTRAL_ART_IDS = new Set(['eg-024', 'eg-039', 'eg-040', 'eg-041', 'eg-096', 'gl-022', 'gl-045']);
/** The drawn class art for a dish id: 3 variants, pinned per id where the variants show different dishes. */
export function classArt(id: string, name: string): string {
  const cls = ART_CLASS_BY_ID[id]!;
  return `/art/dish-types/dish-type-${cls}-${ART_VARIANT_BY_ID[id] ?? (hashString(name) % 3) + 1}.webp`;
}
export function recipeImage(r: { name: string; dishType: Recipe['dishType']; id?: string; ingredients?: { name: string }[] }): string {
  // no honest photo: a vegetable-stuffing picture would show a different dish (QA 3 2026-12-04).
  // A dish that has its own class drawing shows it, here and on the stove card, rather than a blank plate.
  if (NEUTRAL_ART_IDS.has(r.id ?? '') || /ممبار/.test(r.name)) return (r.id && ART_CLASS_BY_ID[r.id]) ? classArt(r.id, r.name) : PLACEHOLDER_IMAGE;
  const exact = EXACT[r.id ?? ''];
  if (exact) return exact;
  const byName = NAME_PHOTOS.find(([re]) => re.test(r.name));
  if (byName) return byName[1];
  const ids = new Set((r.ingredients ?? []).map((i) => matchCatalog(i.name)?.id).filter((x): x is string => !!x));
  const ok = [1, 2, 3].filter((n) => photoMatches(`${r.dishType}-${n}`, ids));
  if (!ok.length) return PLACEHOLDER_IMAGE;
  return `/img/pool/${r.dishType}-${ok[hashString(r.name) % ok.length]!}.webp`;
}
const EXACT: Record<string, string> = {
  'mock-shakshuka': P.shakshuka[0]!, 'mock-koshari': P.koshari[0]!, 'mock-molokhia': P.molokhia[0]!, 'mock-rice-chicken': P.riceChicken[0]!,
  'mock-lentil': P.lentil[0]!, 'mock-mahshi': P.mahshi[0]!, 'mock-bechamel': P.bechamel[0]!, 'mock-omelette': P.omelette[0]!,
};
/** Meal tiles on Home */
export const MEAL_PHOTOS: Record<string, string> = { breakfast: P.shakshuka[1]!, lunch: P.riceChicken[0]!, dinner: P.lentil[0]!, snack: P.omelette[0]!, any: P.koshari[1]! };
/** Ingredient id (taxonomy) -> cut-out style photo. Missing ids render the tinted-initial fallback. */
/** Designer-drawn ingredient art (ing37 pack, 192x192, hashes verified); ids outside the pack keep the older cut-out photo. */
const DRAWN_ING = new Set(['areesh_cheese','basturma','beef','bread','broccoli','cabbage','carrot','cauliflower','chicken','chickpeas','cream','cucumber','eggplant','eggs','fava','fino','fish','flour','garlic','green_beans','lentils','liver','milk','minced_beef','molokhia','mozzarella','oats','onion','pasta','peas','pepper','potato','rice','romi_cheese','spinach','sujuk','tomato','tuna','white_cheese','yogurt','zucchini','okra','shrimp','labneh','white_beans']);
const ing = (n: string) => (DRAWN_ING.has(n) ? `/art/ing/ing-${n}.webp` : `/img/ing/${n}.webp`);
export const INGREDIENT_PHOTOS: Record<string, string> = Object.fromEntries(
  ['potato','tomato','onion','garlic','zucchini','carrot','cucumber','pepper','eggplant','peas','green_beans','spinach','molokhia','cabbage','chicken','beef','minced_beef','fish','tuna','eggs','fava','white_beans','lentils','rice','pasta','bread','flour','milk','white_cheese','romi_cheese','mozzarella','yogurt','areesh_cheese','liver','sujuk','basturma','broccoli','cauliflower','chickpeas','oats','okra','shrimp','white_beans'].map((k) => [k, ing(k)]),
);

/** Every class that has drawn art (3 variants each). The map below is typed by this list, so a new class cannot be
 *  mapped without also being added here (art agent 2026-12-04: mombar, stuffed birds, stuffed falafel, potato bakes). */
export const ART_CLASSES = ['pizza', 'sushi', 'artichoke', 'cashew', 'fatteh', 'potatotomato', 'zucchini', 'pickles', 'oats-with-milk', 'vegetable-side', 'potato-side', 'bakedtray', 'ratatouille', 'freekeh', 'turnip', 'fried', 'mombar', 'stuffedchicken', 'stuffedduck', 'stuffedpigeon', 'stuffedfalafel', 'potatothyme', 'potatomozzarella'] as const;
export type ArtClass = (typeof ART_CLASSES)[number];

/** Dishes whose type art is a dedicated class (generated art, not a photo of the dish): pizza, sushi, mombar... Keyed by dish id so dishType (library logic) is untouched. */
export const ART_CLASS_BY_ID: Record<string, ArtClass> = {
  'wd-060': 'pizza', 'wd-061': 'pizza', 'wd-062': 'pizza', 'wd-006': 'pizza', 'wd-078': 'sushi', 'eg-544': 'artichoke', 'wd-079': 'cashew',
  'eg-554': 'fatteh', 'eg-565': 'potatotomato', 'eg-566': 'zucchini', 'eg-572': 'pickles', 'eg-573': 'pickles', 'eg-574': 'pickles', 'eg-575': 'pickles',
};
Object.assign(ART_CLASS_BY_ID, { 'gl-020': 'oats-with-milk', 'hm-022': 'vegetable-side', 'tb-001': 'vegetable-side', 'hm-041': 'vegetable-side', 'tb-025': 'vegetable-side', 'tb-042': 'vegetable-side', 'hm-043': 'vegetable-side', 'mt-034': 'vegetable-side', 'wd-058': 'potato-side', 'wd-059': 'potato-side', 'hm-046': 'potato-side' });
/** Variants that show DIFFERENT dishes are pinned per dish id (never by name hash): vegetable-side 1 zucchini, 2 cabbage/cauliflower, 3 peas+carrots; potato-side 1 wedges, 2 mashed, 3 sweet potato. */
export const ART_VARIANT_BY_ID: Record<string, number> = { 'wd-058': 1, 'wd-059': 2, 'hm-046': 3, 'hm-022': 1, 'tb-001': 1, 'hm-041': 2, 'tb-025': 2, 'tb-042': 2, 'hm-043': 3, 'mt-034': 3 };
Object.assign(ART_CLASS_BY_ID, { 'eg-548': 'fried' }); // QA 3 item 4: pan-fried chicken in ghee showed the skewer platter (its dishType is grill); the vouched fried-chicken plate fits
Object.assign(ART_VARIANT_BY_ID, { 'eg-548': 2 });
Object.assign(ART_CLASS_BY_ID, { 'tb-034': 'bakedtray', 'tb-120': 'ratatouille', 'tb-124': 'freekeh', 'tb-126': 'turnip' });
Object.assign(ART_CLASS_BY_ID, { 'eg-028': 'fried' });
// Seven dishes that had no picture of their own (docs/NEW-ART.md): their own drawn class, from the art agent's sheet 6.
Object.assign(ART_CLASS_BY_ID, { 'eg-024': 'mombar', 'eg-039': 'stuffedchicken', 'eg-040': 'stuffedduck', 'eg-041': 'stuffedpigeon', 'eg-096': 'stuffedfalafel', 'gl-022': 'potatothyme', 'gl-045': 'potatomozzarella' }); // QA 3 item 3: كبدة إسكندراني (pan-fried liver) showed the chickpea/potato stew pool photo; the fried plate is the closest drawn class until it gets its own art
Object.assign(ART_VARIANT_BY_ID, { 'eg-028': 1 });
/** Drawn type-art variant pinned per dish id, where the name hash happened to draw the wrong protein or form
 *  (e.g. فراخ مشوية on the red-meat skewer plate, فول مدمس on the chickpea bowl). Only the drawn plate of the dish TYPE
 *  moves: a dish with an honest photo returns from recipeImage() before this line, and a dish with its own class drawing
 *  returns from ART_CLASS_BY_ID before it, so neither can be reached here. */
export const TYPE_ART_VARIANT_BY_ID: Record<string, number> = {
  'af-009': 1, 'af-011': 1, 'af-013': 2, 'af-014': 1, 'ar-009': 3, 'ar-015': 1,
  'ar-020': 2, 'ar-022': 3, 'ar-030': 1, 'ar-032': 1, 'ar-035': 1, 'eg-003': 1,
  'eg-009': 1, 'eg-010': 1, 'eg-029': 1, 'eg-031': 1, 'eg-032': 2, 'eg-035': 3,
  'eg-037': 2, 'eg-101': 2, 'eg-105': 1, 'eg-108': 2, 'eg-113': 1, 'eg-126': 2,
  'gl-016': 2, 'hm-025': 1, 'mt-004': 1, 'mt-008': 1, 'mt-009': 1, 'mt-010': 1,
  'mt-028': 1, 'mt-038': 1, 'mt-046': 2, 'mt-053': 1, 'mt-055': 1, 'mt-068': 1,
  'mt-069': 3, 'mt-073': 3, 'mt-075': 1, 'mt-077': 1, 'mt-082': 1, 'mt-083': 3,
  'mt-084': 1, 'mt-090': 1, 'mt-092': 1, 'mt-097': 1, 'mt-108': 1, 'mt-113': 1,
  'mt-114': 1, 'tb-012': 2, 'tb-104': 2, 'tb-105': 2, 'tb-109': 1, 'wd-019': 1,
  'wd-020': 2, 'wd-021': 1, 'wd-027': 1, 'wd-034': 1, 'wd-041': 2, 'wd-047': 2,
  'mt-119': 3, 'mt-122': 1, 'mt-123': 3, 'mt-124': 3, 'mt-125': 3, 'mt-126': 3,
  'eg-547': 1, 'eg-549': 2, 'eg-556': 2, 'eg-576': 3, 'eg-580': 2, 'wd-070': 1,
};

const DISH_TYPE_ART = new Set(['stew','grill','stuffed','pastry','soup','generic','fried','dip','sandwich','salad','eggs','dessert','pasta','legumes','rice','fish']);
/** Stove pot cards only: a real photo when we honestly have one, else the drawn plate of the dish TYPE (3 variants per type, picked by a
 *  hash of the dish name so neighbours of the same type differ). Shamshon's inventions always get the fantasy card, never a real photo. */
export const FANTASY_CARD = '/art/dish-types/dish-fantasy.webp';
/** The three cards of a stove row, each with its own picture. Two dishes of one family share every honest photo they
 *  have (three lentil-and-rice dishes all matched the single honest rice photo, QA 4), so a repeat falls back to the
 *  drawn plate of its dish type - the variants already show different dishes, so the row still reads as three dishes. */
export function stoveCardImages(list: { name: string; dishType: string; id?: string; inventedBy?: string; ingredients?: { name: string }[] }[]): string[] {
  const used = new Set<string>();
  return list.map((r) => {
    let src = stoveCardImage(r);
    if (used.has(src)) {
      const t = DISH_TYPE_ART.has(r.dishType) ? r.dishType : 'generic';
      const free = [1, 2, 3].map((n) => `/art/dish-types/dish-type-${t}-${n}.webp`).filter((x) => !used.has(x));
      const pinned = r.id ? `/art/dish-types/dish-type-${t}-${TYPE_ART_VARIANT_BY_ID[r.id] ?? 0}.webp` : '';
      src = free.includes(pinned) ? pinned : (free[0] ?? src);
    }
    used.add(src);
    return src;
  });
}
export function stoveCardImage(r: { name: string; dishType: string; id?: string; inventedBy?: string; ingredients?: { name: string }[] }): string {
  if (r.inventedBy) return FANTASY_CARD;
  const cls = r.id ? ART_CLASS_BY_ID[r.id] : undefined;
  if (cls) return classArt(r.id!, r.name);
  if (NEUTRAL_ART_IDS.has(r.id ?? '') || /ممبار/.test(r.name)) return PLACEHOLDER_IMAGE;
  const src = recipeImage({ ...r, dishType: r.dishType as Recipe['dishType'] });
  if (!isPlaceholder(src)) return src;
  const t = DISH_TYPE_ART.has(r.dishType) ? r.dishType : 'generic';
  const pinned = r.id ? TYPE_ART_VARIANT_BY_ID[r.id] : undefined;
  return `/art/dish-types/dish-type-${t}-${pinned ?? (hashString(r.name) % 3) + 1}.webp`;
}
