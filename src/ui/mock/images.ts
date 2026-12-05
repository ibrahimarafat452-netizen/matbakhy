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
  // A dish that has its own class drawing shows that drawing here too, not only on the stove card (art agent 2026-12-05):
  // 111 dish ids are mapped to a drawn class now, and none of them has an honest photo of its own, so this displaces no
  // photo. Without it the card and the dish page would show different pictures for the same dish.
  const drawn = r.id ? ART_CLASS_BY_ID[r.id] : undefined;
  if (drawn) return classArt(r.id!, r.name);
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
export const ART_CLASSES = ['pizza', 'sushi', 'artichoke', 'cashew', 'fatteh', 'potatotomato', 'zucchini', 'pickles', 'oats-with-milk', 'vegetable-side', 'potato-side', 'bakedtray', 'ratatouille', 'freekeh', 'turnip', 'fried', 'mombar', 'stuffedchicken', 'stuffedduck', 'stuffedpigeon', 'stuffedfalafel', 'potatothyme', 'potatomozzarella', 'ammonia-biscuit', 'ashura', 'asida', 'baba-ghanoush', 'baghrir', 'balah-el-sham', 'banana-oat-cup', 'bessara', 'burger', 'calamari', 'churros', 'cordon-bleu', 'crispy-chicken', 'date-cookies', 'flan', 'fried-chicken', 'fried-eggplant', 'ghoraiba', 'grilled-pigeon', 'hot-dog', 'kahk', 'kofta-tomato', 'korean-chicken', 'kubba-laban', 'lamb-leg', 'lentil-rice-vermicelli', 'liver-alexandrian', 'liver-tahini', 'maasoub', 'mandi', 'masfouf', 'minced-zucchini', 'muhallabia', 'nachos', 'nuggets', 'paella-chicken', 'pancakes', 'philly-cheesesteak', 'phyllo-meat-pie', 'qamar-al-din', 'qatayef', 'red-beans-rice', 'rice-pudding', 'roast-turkey', 'sambousek-cheese', 'sambousek-meat', 'sawabe-zeinab', 'shabakiya', 'shrimp-garlic', 'shrimp-grilled', 'shrimp-kofta', 'shrimp-rice', 'shrimp-sauce', 'spinach-rice', 'taameya', 'tacos', 'tikka', 'vermicelli-milk', 'waffle', 'yogurt-honey', 'zalabia', 'aish-shamsi', 'artichoke-tomato', 'baked-stuffed-zucchini', 'baladi-bread', 'bastila', 'belila', 'ceviche', 'chicken-liver', 'chicken-rice-soup', 'chickpea-curry', 'chickpeas-cumin', 'chow-mein', 'fatta-meat', 'french-toast', 'ful-chickpeas', 'ful-eggs', 'ful-sausage', 'ful-tomato', 'gazpacho', 'gnocchi-mushroom', 'green-beans-tomato', 'green-fava-sauce', 'grilled-eggplant-salad', 'harees', 'herring-salad', 'jareesh', 'kofta-rice', 'lentil-fatta', 'lentil-spinach-curry', 'liver-rice', 'luqaimat', 'mafe', 'minestrone', 'moussaka-egyptian', 'moussaka-greek', 'old-cheese-tomato', 'pad-thai', 'paella-veg', 'pho', 'pigeon-freekeh', 'ramen', 'spinach-lentil-soup', 'sweet-crepes', 'sweet-potato-lentil-tagine', 'thareed', 'trotter-soup', 'veg-curry', 'veg-lasagna', 'veg-noodles', 'wika', 'yogurt-rice-eggs-tagine', 'yogurt-rice-veg', 'zucchini-bechamel', 'zucchini-eggs', 'zucchini-yogurt', 'molokhia'] as const;
export type ArtClass = (typeof ART_CLASSES)[number];

/** Dishes whose type art is a dedicated class (generated art, not a photo of the dish): pizza, sushi, mombar... Keyed by dish id so dishType (library logic) is untouched. */
export const ART_CLASS_BY_ID: Record<string, ArtClass> = {
  'wd-060': 'pizza', 'wd-061': 'pizza', 'wd-062': 'pizza', 'wd-006': 'pizza', 'wd-078': 'sushi', 'eg-544': 'artichoke', 'wd-079': 'cashew',
  'eg-554': 'fatteh', 'eg-565': 'potatotomato', 'eg-566': 'zucchini', 'eg-572': 'pickles', 'eg-573': 'pickles', 'eg-574': 'pickles', 'eg-575': 'pickles',
};
Object.assign(ART_CLASS_BY_ID, { 'gl-020': 'oats-with-milk', 'hm-022': 'vegetable-side', 'tb-001': 'vegetable-side', 'hm-041': 'vegetable-side', 'tb-025': 'vegetable-side', 'tb-042': 'vegetable-side', 'hm-043': 'vegetable-side', 'wd-058': 'potato-side', 'wd-059': 'potato-side', 'hm-046': 'potato-side' });
/** Variants that show DIFFERENT dishes are pinned per dish id (never by name hash): vegetable-side 1 zucchini, 2 cabbage/cauliflower, 3 peas+carrots; potato-side 1 wedges, 2 mashed, 3 sweet potato. */
export const ART_VARIANT_BY_ID: Record<string, number> = { 'wd-058': 1, 'wd-059': 2, 'hm-046': 3, 'hm-022': 1, 'tb-001': 1, 'hm-041': 2, 'tb-025': 2, 'tb-042': 2, 'hm-043': 3 };
Object.assign(ART_CLASS_BY_ID, { 'tb-034': 'bakedtray', 'tb-120': 'ratatouille', 'tb-124': 'freekeh', 'tb-126': 'turnip' });
// Owner 2026-12-05: hm-002 كبدة بالطحينة showed the tahini bowl with no liver; pinned to the existing liver-strips drawing (no new art).
// Owner 2026-12-05: the 300 dishes that had no art of their own get their own drawings, one dish at a time (never the family).
Object.assign(ART_CLASS_BY_ID, { 'eg-011': 'molokhia' });
Object.assign(ART_VARIANT_BY_ID, { 'eg-011': 1 });
Object.assign(ART_CLASS_BY_ID, { 'eg-028': 'fried' });
// Seven dishes that had no picture of their own (docs/NEW-ART.md): their own drawn class, from the art agent's sheet 6.
Object.assign(ART_CLASS_BY_ID, { 'eg-024': 'mombar', 'eg-039': 'stuffedchicken', 'eg-040': 'stuffedduck', 'eg-041': 'stuffedpigeon', 'eg-096': 'stuffedfalafel', 'gl-022': 'potatothyme', 'gl-045': 'potatomozzarella' }); // QA 3 item 3: كبدة إسكندراني (pan-fried liver) showed the chickpea/potato stew pool photo; the fried plate is the closest drawn class until it gets its own art
Object.assign(ART_VARIANT_BY_ID, { 'eg-028': 1 });

/** New dish art (owner-approved 2026-12-05, art agent sheets 1-4): 76 dishes across four batches now have their own
 *  drawing, so the type-art pool and the neutral plate are both bypassed for them. Each entry is a class that has a real
 *  file at /art/dish-types/dish-type-<class>-1.webp, and the variant is pinned to 1 for every id: the name hash would
 *  otherwise pick -2 or -3, which do not exist, and the card would show a broken image. Later batches win on a shared id
 *  (ar-040 معصوب is batch 2 and redrawn in batch 3 - one class, one file). */
Object.assign(ART_CLASS_BY_ID, { 'eg-085': 'muhallabia', 'eg-084': 'rice-pudding', 'hm-029': 'rice-pudding', 'eg-075': 'ashura', 'eg-103': 'vermicelli-milk', 'eg-082': 'zalabia', 'wd-051': 'shrimp-garlic', 'eg-038': 'fried-chicken', 'eg-002': 'taameya', 'eg-558': 'shrimp-grilled', 'lt-010': 'shrimp-rice', 'eg-055': 'shrimp-sauce', 'eg-034': 'shrimp-kofta', 'mt-014': 'kofta-tomato', 'mt-048': 'kofta-tomato', 'eg-125': 'kofta-tomato', 'eg-033': 'kofta-tomato', 'hm-014': 'minced-zucchini', 'mt-037': 'minced-zucchini', 'tb-003': 'minced-zucchini', 'tb-020': 'minced-zucchini', 'wd-015': 'burger', 'wd-016': 'burger', 'mt-099': 'burger', 'mt-078': 'tacos', 'wd-010': 'tacos', 'eg-010': 'bessara', 'eg-028': 'liver-alexandrian', 'eg-098': 'sambousek-meat', 'ar-002': 'baba-ghanoush', 'ar-003': 'baba-ghanoush', 'eg-129': 'yogurt-honey', 'gl-023': 'banana-oat-cup', 'eg-086': 'qamar-al-din', 'eg-119': 'kahk', 'lt-011': 'flan', 'af-007': 'masfouf', 'ar-040': 'maasoub', 'ar-007': 'kubba-laban', 'eg-025': 'phyllo-meat-pie', 'eg-050': 'phyllo-meat-pie', 'eg-095': 'fried-eggplant', 'wd-017': 'crispy-chicken', 'wd-018': 'cordon-bleu', 'wd-042': 'korean-chicken', 'wd-067': 'nuggets', 'eg-559': 'calamari', 'eg-097': 'sambousek-cheese', 'hm-002': 'liver-onion-peppers', 'eg-541': 'grilled-pigeon', 'eg-547': 'lamb-leg', 'ar-021': 'mandi', 'wd-024': 'tikka', 'eg-556': 'roast-turkey', 'wd-013': 'nachos', 'wd-068': 'hot-dog', 'wd-073': 'philly-cheesesteak', 'wd-071': 'fried-chicken', 'ar-036': 'baghrir', 'ar-038': 'shabakiya', 'eg-081': 'balah-el-sham', 'eg-090': 'sawabe-zeinab', 'wd-036': 'pancakes', 'wd-037': 'waffle', 'ar-039': 'date-cookies', 'eg-083': 'qatayef', 'eg-120': 'ghoraiba', 'lt-012': 'churros', 'eg-121': 'ammonia-biscuit', 'eg-073': 'asida', 'hm-062': 'asida', 'eg-116': 'lentil-rice-vermicelli', 'gl-014': 'red-beans-rice', 'mt-096': 'paella-chicken', 'tb-008': 'spinach-rice', 'mt-095': 'shrimp-rice' });
Object.assign(ART_VARIANT_BY_ID, { 'eg-085': 1, 'eg-084': 1, 'hm-029': 1, 'eg-075': 1, 'eg-103': 1, 'eg-082': 1, 'wd-051': 1, 'eg-038': 1, 'eg-002': 1, 'eg-558': 1, 'lt-010': 1, 'eg-055': 1, 'eg-034': 1, 'mt-014': 1, 'mt-048': 1, 'eg-125': 1, 'eg-033': 1, 'hm-014': 1, 'mt-037': 1, 'tb-003': 1, 'tb-020': 1, 'wd-015': 1, 'wd-016': 1, 'mt-099': 1, 'mt-078': 1, 'wd-010': 1, 'eg-010': 1, 'eg-028': 1, 'eg-098': 1, 'ar-002': 1, 'ar-003': 1, 'eg-129': 1, 'gl-023': 1, 'eg-086': 1, 'eg-119': 1, 'lt-011': 1, 'af-007': 1, 'ar-040': 1, 'ar-007': 1, 'eg-025': 1, 'eg-050': 1, 'eg-095': 1, 'wd-017': 1, 'wd-018': 1, 'wd-042': 1, 'wd-067': 1, 'eg-559': 1, 'eg-097': 1, 'hm-002': 1, 'eg-541': 1, 'eg-547': 1, 'ar-021': 1, 'wd-024': 1, 'eg-556': 1, 'wd-013': 1, 'wd-068': 1, 'wd-073': 1, 'wd-071': 1, 'ar-036': 1, 'ar-038': 1, 'eg-081': 1, 'eg-090': 1, 'wd-036': 1, 'wd-037': 1, 'ar-039': 1, 'eg-083': 1, 'eg-120': 1, 'lt-012': 1, 'eg-121': 1, 'eg-073': 1, 'hm-062': 1, 'eg-116': 1, 'gl-014': 1, 'mt-096': 1, 'tb-008': 1, 'mt-095': 1 });

/** Tier-A art, batch 5 (owner-approved 2026-12-05, 55 drawings for 59 dishes): same rule as the first four batches -
 *  every id pinned to variant 1 so the name hash cannot ask for a -2 or -3 file that does not exist. Four of these
 *  drawings are shared honestly by two dishes each (sweet crepes, green beans, liver and rice, luqaimat); the four ful
 *  dishes share a base pan and differ in the defining detail, so they are not deduplicated. */
Object.assign(ART_CLASS_BY_ID, { 'eg-543': 'artichoke-tomato', 'eg-093': 'baladi-bread', 'ar-031': 'bastila', 'eg-074': 'belila', 'eg-545': 'green-fava-sauce', 'lt-005': 'ceviche', 'eg-029': 'chicken-liver', 'mt-120': 'chicken-rice-soup', 'tb-113': 'chickpea-curry', 'tb-030': 'chickpeas-cumin', 'wd-026': 'chow-mein', 'gl-044': 'sweet-crepes', 'wd-039': 'sweet-crepes', 'eg-571': 'grilled-eggplant-salad', 'mt-018': 'fatta-meat', 'wd-038': 'french-toast', 'eg-008': 'ful-chickpeas', 'eg-061': 'ful-eggs', 'hm-050': 'ful-sausage', 'eg-007': 'ful-tomato', 'wd-053': 'gazpacho', 'wd-008': 'gnocchi-mushroom', 'hm-044': 'green-beans-tomato', 'tb-027': 'green-beans-tomato', 'ar-025': 'harees', 'eg-560': 'herring-salad', 'ar-024': 'jareesh', 'eg-032': 'kofta-rice', 'tb-045': 'lentil-fatta', 'tb-114': 'lentil-spinach-curry', 'eg-101': 'liver-rice', 'gl-033': 'liver-rice', 'eg-087': 'luqaimat', 'hm-061': 'luqaimat', 'af-010': 'mafe', 'tb-101': 'minestrone', 'eg-018': 'moussaka-egyptian', 'wd-030': 'moussaka-greek', 'wd-025': 'veg-noodles', 'eg-099': 'old-cheese-tomato', 'wd-032': 'pad-thai', 'wd-048': 'pho', 'eg-540': 'pigeon-freekeh', 'wd-033': 'ramen', 'eg-092': 'aish-shamsi', 'tb-011': 'spinach-lentil-soup', 'mt-049': 'baked-stuffed-zucchini', 'tb-125': 'sweet-potato-lentil-tagine', 'ar-027': 'thareed', 'eg-023': 'trotter-soup', 'wd-022': 'veg-curry', 'wd-050': 'paella-veg', 'eg-111': 'wika', 'tb-036': 'yogurt-rice-veg', 'tb-044': 'yogurt-rice-eggs-tagine', 'eg-115': 'zucchini-bechamel', 'tb-002': 'zucchini-eggs', 'ar-011': 'zucchini-yogurt', 'tb-119': 'veg-lasagna' });
Object.assign(ART_VARIANT_BY_ID, { 'eg-543': 1, 'eg-093': 1, 'ar-031': 1, 'eg-074': 1, 'eg-545': 1, 'lt-005': 1, 'eg-029': 1, 'mt-120': 1, 'tb-113': 1, 'tb-030': 1, 'wd-026': 1, 'gl-044': 1, 'wd-039': 1, 'eg-571': 1, 'mt-018': 1, 'wd-038': 1, 'eg-008': 1, 'eg-061': 1, 'hm-050': 1, 'eg-007': 1, 'wd-053': 1, 'wd-008': 1, 'hm-044': 1, 'tb-027': 1, 'ar-025': 1, 'eg-560': 1, 'ar-024': 1, 'eg-032': 1, 'tb-045': 1, 'tb-114': 1, 'eg-101': 1, 'gl-033': 1, 'eg-087': 1, 'hm-061': 1, 'af-010': 1, 'tb-101': 1, 'eg-018': 1, 'wd-030': 1, 'wd-025': 1, 'eg-099': 1, 'wd-032': 1, 'wd-048': 1, 'eg-540': 1, 'wd-033': 1, 'eg-092': 1, 'tb-011': 1, 'mt-049': 1, 'tb-125': 1, 'ar-027': 1, 'eg-023': 1, 'wd-022': 1, 'wd-050': 1, 'eg-111': 1, 'tb-036': 1, 'tb-044': 1, 'eg-115': 1, 'tb-002': 1, 'ar-011': 1, 'tb-119': 1 });

/** Tier-A art, batch 6 (owner-approved 2026-12-05): 48 new drawings for 58 dishes, plus 4 ids pointed at drawings
 *  that already existed (fried-eggplant, ful-chickpeas, ful-eggs, lentil-rice-vermicelli). Every id pinned to variant 1. */
Object.assign(ART_CLASS_BY_ID, { 'eg-076': 'om-ali', 'eg-077': 'om-ali', 'eg-078': 'kunafa', 'eg-079': 'kunafa-qishta', 'eg-080': 'basbousa', 'eg-026': 'rakak-qishta', 'eg-027': 'hawawshi', 'mt-016': 'hawawshi', 'eg-091': 'feteer-meshaltet', 'eg-118': 'sweet-feteer', 'eg-003': 'ful-medames', 'ar-035': 'ful-medames', 'eg-037': 'whole-grilled-chicken', 'mt-007': 'whole-grilled-chicken', 'eg-546': 'lamb-ribs', 'eg-549': 'chicken-legs-potatoes', 'mt-052': 'chicken-legs-potatoes', 'mt-101': 'kofta-mozzarella', 'eg-053': 'sayadeya', 'eg-561': 'fesikh', 'mt-111': 'fish-kofta', 'mt-027': 'fish-soup', 'mt-093': 'alfredo', 'wd-003': 'alfredo', 'mt-089': 'lasagna', 'wd-005': 'lasagna', 'wd-004': 'carbonara', 'wd-054': 'pesto-pasta', 'wd-002': 'aglio-olio', 'wd-063': 'mushroom-cream-pasta', 'gl-036': 'spinach-garlic-pasta', 'gl-035': 'white-cheese-mint-pasta', 'hm-057': 'yogurt-garlic-pasta', 'wd-012': 'quesadilla', 'gl-013': 'quesadilla', 'wd-011': 'burrito', 'wd-009': 'fajita', 'wd-049': 'banh-mi', 'ar-017': 'manakish-zaatar', 'ar-018': 'sfiha', 'af-002': 'msemen', 'hm-012': 'baked-cheese-bread', 'mt-109': 'chicken-pizza-bread', 'wd-055': 'pastrami-pizza', 'wd-044': 'bibimbap', 'ar-010': 'musakhan', 'af-016': 'bobotie', 'lt-004': 'empanadas', 'hm-059': 'fried-zucchini-yogurt', 'tb-004': 'fried-zucchini-yogurt', 'hm-013': 'carrots-toast', 'wd-070': 'butter-garlic-steak', 'af-001': 'kofta-eggs-tagine', 'ar-034': 'merguez-eggs', 'wd-052': 'spanish-tortilla', 'eg-569': 'beet-salad', 'eg-127': 'yogurt-cucumber-salad', 'hm-032': 'yogurt-cucumber-salad', 'ar-013': 'lentil-rice-vermicelli', 'eg-062': 'ful-eggs', 'ar-015': 'ful-chickpeas', 'hm-060': 'fried-eggplant' });
Object.assign(ART_VARIANT_BY_ID, { 'eg-076': 1, 'eg-077': 1, 'eg-078': 1, 'eg-079': 1, 'eg-080': 1, 'eg-026': 1, 'eg-027': 1, 'mt-016': 1, 'eg-091': 1, 'eg-118': 1, 'eg-003': 1, 'ar-035': 1, 'eg-037': 1, 'mt-007': 1, 'eg-546': 1, 'eg-549': 1, 'mt-052': 1, 'mt-101': 1, 'eg-053': 1, 'eg-561': 1, 'mt-111': 1, 'mt-027': 1, 'mt-093': 1, 'wd-003': 1, 'mt-089': 1, 'wd-005': 1, 'wd-004': 1, 'wd-054': 1, 'wd-002': 1, 'wd-063': 1, 'gl-036': 1, 'gl-035': 1, 'hm-057': 1, 'wd-012': 1, 'gl-013': 1, 'wd-011': 1, 'wd-009': 1, 'wd-049': 1, 'ar-017': 1, 'ar-018': 1, 'af-002': 1, 'hm-012': 1, 'mt-109': 1, 'wd-055': 1, 'wd-044': 1, 'ar-010': 1, 'af-016': 1, 'lt-004': 1, 'hm-059': 1, 'tb-004': 1, 'hm-013': 1, 'wd-070': 1, 'af-001': 1, 'ar-034': 1, 'wd-052': 1, 'eg-569': 1, 'eg-127': 1, 'hm-032': 1, 'ar-013': 1, 'eg-062': 1, 'ar-015': 1, 'hm-060': 1 });

/** Tier-A art, batch 7 (owner-approved 2026-12-05): 15 drawings for 50 dishes. Every id pinned to variant 1. */
Object.assign(ART_CLASS_BY_ID, { 'mt-004': 'chicken-tray-potatoes', 'tb-016': 'chicken-tray-potatoes', 'tb-017': 'chicken-tray-potatoes', 'eg-114': 'chicken-tray-potatoes', 'mt-053': 'chicken-tray-potatoes', 'mt-092': 'chicken-tray-potatoes', 'mt-097': 'chicken-tray-potatoes', 'wd-019': 'chicken-tray-potatoes', 'mt-008': 'chicken-onion-sauce', 'mt-009': 'chicken-onion-sauce', 'mt-010': 'chicken-onion-sauce', 'mt-038': 'chicken-onion-sauce', 'mt-068': 'chicken-onion-sauce', 'mt-075': 'chicken-onion-sauce', 'ar-029': 'chicken-onion-sauce', 'af-009': 'chicken-onion-sauce', 'mt-122': 'chicken-sauce-rice', 'mt-128': 'chicken-sauce-rice', 'mt-082': 'chicken-stir-fry', 'mt-084': 'chicken-curry', 'wd-021': 'chicken-curry', 'wd-045': 'chicken-curry', 'af-014': 'doro-wat', 'mt-077': 'doro-wat', 'mt-090': 'chicken-cream-sauce', 'mt-113': 'chicken-cream-sauce', 'wd-027': 'sweet-sour-chicken', 'eg-044': 'liver-onion-peppers', 'mt-041': 'liver-onion-peppers', 'mt-042': 'liver-onion-peppers', 'mt-065': 'liver-onion-peppers', 'tb-039': 'liver-onion-peppers', 'tb-040': 'liver-onion-peppers', 'eg-030': 'sausage-peppers', 'eg-128': 'sausage-peppers', 'hm-004': 'sausage-peppers', 'mt-046': 'sausage-peppers', 'tb-024': 'sausage-peppers', 'eg-108': 'spinach-stew', 'mt-059': 'spinach-stew', 'tb-007': 'spinach-stew', 'tb-010': 'spinach-stew', 'eg-109': 'spinach-rice', 'eg-049': 'taro-chard', 'eg-110': 'taro-chard', 'hm-045': 'taro-chard', 'eg-567': 'eggplant-tahini', 'eg-021': 'fatta', 'eg-555': 'fatta', 'ar-037': 'harsha' });
Object.assign(ART_VARIANT_BY_ID, { 'mt-004': 1, 'tb-016': 1, 'tb-017': 1, 'eg-114': 1, 'mt-053': 1, 'mt-092': 1, 'mt-097': 1, 'wd-019': 1, 'mt-008': 1, 'mt-009': 1, 'mt-010': 1, 'mt-038': 1, 'mt-068': 1, 'mt-075': 1, 'ar-029': 1, 'af-009': 1, 'mt-122': 1, 'mt-128': 1, 'mt-082': 1, 'mt-084': 1, 'wd-021': 1, 'wd-045': 1, 'af-014': 1, 'mt-077': 1, 'mt-090': 1, 'mt-113': 1, 'wd-027': 1, 'eg-044': 1, 'mt-041': 1, 'mt-042': 1, 'mt-065': 1, 'tb-039': 1, 'tb-040': 1, 'eg-030': 1, 'eg-128': 1, 'hm-004': 1, 'mt-046': 1, 'tb-024': 1, 'eg-108': 1, 'mt-059': 1, 'tb-007': 1, 'tb-010': 1, 'eg-109': 1, 'eg-049': 1, 'eg-110': 1, 'hm-045': 1, 'eg-567': 1, 'eg-021': 1, 'eg-555': 1, 'ar-037': 1 });

/** Tier-A art, batch 8 (owner-approved 2026-12-05): 5 drawings for 5 dishes. Every id pinned to variant 1. */
Object.assign(ART_CLASS_BY_ID, { 'eg-022': 'trotters-kawari', 'eg-117': 'okra-trotters', 'eg-113': 'orzo-chicken', 'mt-114': 'cauliflower-chicken-bake', 'mt-047': 'cauliflower-sausage' });
Object.assign(ART_VARIANT_BY_ID, { 'eg-022': 1, 'eg-117': 1, 'eg-113': 1, 'mt-114': 1, 'mt-047': 1 });

/** Tier-A art, batch 9 (owner-approved 2026-12-05): 5 drawings for 6 plain side dishes that were showing a decorated
 *  rice or a stew. hm-058 رز بالبسلة was resolving to a pool photo; the class map is read before the pool in
 *  recipeImage, so the drawing wins. Every id pinned to variant 1. */
Object.assign(ART_CLASS_BY_ID, { 'eg-536': 'plain-white-rice', 'eg-102': 'vermicelli-rice', 'eg-562': 'peas-carrot-rice', 'hm-058': 'peas-carrot-rice', 'eg-048': 'roz-moammar', 'hm-047': 'boiled-cumin-potatoes' });
Object.assign(ART_VARIANT_BY_ID, { 'eg-536': 1, 'eg-102': 1, 'eg-562': 1, 'hm-058': 1, 'eg-048': 1, 'hm-047': 1 });

/** Tier-A art, batch 10 (owner-approved 2026-12-05, the last drop): 2 drawings for tb-006 صينية باذنجان بالجبنة
 *  الرومي and af-018 تشاكالاكا, both of which were showing a meat-and-potato stew. Every id pinned to variant 1. */
Object.assign(ART_CLASS_BY_ID, { 'tb-006': 'eggplant-romi-cheese', 'af-018': 'chakalaka' });
Object.assign(ART_VARIANT_BY_ID, { 'tb-006': 1, 'af-018': 1 });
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
