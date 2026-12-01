// Single source of truth for ingredients. Drives UI, matching and validation.
// The validator never asks the AI to judge roles: role comes from here.
import { normalizeText, stripArticle } from './normalize';

export type Category = 'vegetables' | 'protein' | 'carbs' | 'dairy' | 'extras';
export type Role = 'main' | 'secondary' | 'pantry';
export interface Ingredient {
  id: string;
  nameAr: string;
  aliases: string[];
  category: Category;
  role: Role;
  isCustom?: boolean;
}

const e = (
  id: string,
  nameAr: string,
  category: Category,
  role: Role,
  aliases: string[] = [],
): Ingredient => ({ id, nameAr, aliases, category, role });
const V = (id: string, n: string, a?: string[]) => e(id, n, 'vegetables', 'main', a);
const P = (id: string, n: string, a?: string[]) => e(id, n, 'protein', 'main', a);
const C = (id: string, n: string, a?: string[]) => e(id, n, 'carbs', 'main', a);
const D = (id: string, n: string, a?: string[]) => e(id, n, 'dairy', 'main', a);

export const CATALOG: readonly Ingredient[] = [
  // vegetables (potato lives here only; it can still match carb-style dishes)
  V('potato', 'بطاطس', ['بطاطا', 'potato', 'potatoes']),
  V('tomato', 'طماطم', ['بندورة', 'tomato', 'tomatoes']),
  V('onion', 'بصل', ['onion', 'onions']),
  V('garlic', 'ثوم', ['garlic']),
  V('zucchini', 'كوسة', ['كوسا', 'zucchini']),
  V('carrot', 'جزر', ['carrot', 'carrots']),
  V('cucumber', 'خيار', ['cucumber']),
  V('pepper', 'فلفل', ['فلفل رومي', 'فلفل اخضر', 'pepper', 'bell pepper']),
  V('eggplant', 'باذنجان', ['eggplant', 'aubergine']),
  V('peas', 'بسلة', ['بازلاء', 'peas']),
  V('green_beans', 'فاصوليا', ['فاصوليا خضراء', 'green beans']),
  V('spinach', 'سبانخ', ['spinach']),
  V('molokhia', 'ملوخية', ['ملوخيه', 'molokhia', 'jute mallow']),
  V('cauliflower', 'قرنبيط', ['قنبيط', 'زهرة', 'cauliflower']),
  V('broccoli', 'بروكلي', ['broccoli']),
  V('cabbage', 'كرنب', ['ملفوف', 'cabbage']),
  // protein
  P('chicken', 'فراخ', ['دجاج', 'chicken']),
  P('beef', 'لحمة', ['لحم', 'كندوز', 'beef', 'meat']),
  P('minced_beef', 'لحمة مفرومة', ['لحم مفروم', 'مفروم', 'ground beef', 'minced meat']),
  P('fish', 'سمك', ['fish']),
  P('tuna', 'تونة', ['تونه', 'tuna']),
  P('eggs', 'بيض', ['egg', 'eggs']),
  P('fava', 'فول', ['fava beans', 'foul']),
  P('lentils', 'عدس', ['lentils']),
  P('chickpeas', 'حمص', ['chickpeas']),
  // carbs
  C('rice', 'رز', ['ارز', 'rice']),
  C('pasta', 'مكرونة', ['باستا', 'مكرونه', 'pasta', 'macaroni']),
  C('bread', 'عيش', ['خبز', 'عيش بلدي', 'bread']),
  C('fino', 'عيش فينو', ['فينو', 'fino']),
  C('oats', 'شوفان', ['oats']),
  C('flour', 'دقيق', ['طحين', 'flour']),
  // dairy
  D('milk', 'لبن', ['حليب', 'milk']),
  D('white_cheese', 'جبنة بيضاء', ['جبن ابيض', 'جبنه بيضاء', 'feta']),
  D('romi_cheese', 'جبنة رومي', ['جبن رومي', 'roomy cheese']),
  D('mozzarella', 'جبنة موتزاريلا', ['موتزاريلا', 'mozzarella']),
  D('yogurt', 'زبادي', ['yogurt', 'yoghurt']),
  D('cream', 'قشطة', ['قشدة', 'كريمة', 'cream']),
  // extras: mushrooms are main (not in the "small extra" list); the rest are small optional additions
  e('mushroom', 'مشروم', 'extras', 'main', ['عيش غراب', 'mushroom', 'mushrooms']),
  e('lemon', 'ليمون', 'extras', 'secondary', ['lemon']),
  e('olives', 'زيتون', 'extras', 'secondary', ['olives']),
  e('corn', 'ذرة', 'extras', 'secondary', ['corn']),
  e('tahini', 'طحينة', 'extras', 'secondary', ['طحينه', 'tahini']),
  e('parsley', 'بقدونس', 'extras', 'secondary', ['parsley']),
  e('fresh_herbs', 'أعشاب طازجة', 'extras', 'secondary', [
    'كزبرة خضراء',
    'شبت',
    'نعناع',
    'herbs',
    'fresh herbs',
  ]),
  e('tomato_paste', 'صلصة طماطم', 'extras', 'secondary', [
    'معجون طماطم',
    'صلصه',
    'tomato paste',
    'tomato sauce',
  ]),
  // pantry defaults (editable in Settings later). Not shown as selectable chips.
  e('ghee', 'سمنة', 'extras', 'pantry', ['سمن', 'ghee']),
  e('water', 'مية', 'extras', 'pantry', ['ماء', 'مياه', 'water']),
  e('salt', 'ملح', 'extras', 'pantry', ['salt']),
  e('oil', 'زيت', 'extras', 'pantry', ['زيت طعام', 'oil']),
  e('black_pepper', 'فلفل أسود', 'extras', 'pantry', ['black pepper']),
  e('cumin', 'كمون', 'extras', 'pantry', ['cumin']),
  e('dried_coriander', 'كزبرة ناشفة', 'extras', 'pantry', ['كزبرة مجففة', 'dried coriander']),
  e('chili', 'شطة', 'extras', 'pantry', ['فلفل حار', 'chili']),
  e('sugar', 'سكر', 'extras', 'pantry', ['sugar']),
  e('vinegar', 'خل', 'extras', 'pantry', ['vinegar']),
  e('spices', 'بهارات', 'extras', 'pantry', ['بهارات مشكلة', 'spices']),
];

export const CATEGORIES: readonly Category[] = ['vegetables', 'protein', 'carbs', 'dairy', 'extras'];

const byId = new Map(CATALOG.map((i) => [i.id, i]));
const byName = new Map<string, Ingredient>();
for (const i of CATALOG) for (const n of [i.nameAr, ...i.aliases]) byName.set(normalizeText(n), i);

export const customId = (nameAr: string) => `custom:${normalizeText(nameAr)}`;
export const selectable = (): Ingredient[] => CATALOG.filter((i) => i.role !== 'pantry');
export const getById = (id: string): Ingredient | undefined => byId.get(id);
export const roleOf = (id: string): Role | undefined => byId.get(id)?.role;

/** Alias lookup: exact normalized name/alias, then without the Arabic article. */
export function matchCatalog(input: string): Ingredient | undefined {
  const n = normalizeText(input);
  if (!n) return undefined;
  return byName.get(n) ?? byName.get(stripArticle(n));
}

/** Search for the selector: substring match on the normalized name or any alias. Pantry is excluded. */
export function searchCatalog(query: string, category?: Category): Ingredient[] {
  const q = normalizeText(query);
  const pool = selectable().filter((i) => !category || i.category === category);
  if (!q) return pool;
  const qs = stripArticle(q);
  return pool.filter((i) =>
    [i.nameAr, ...i.aliases].some((n) => {
      const x = normalizeText(n);
      return x.includes(q) || x.includes(qs);
    }),
  );
}

/** Custom ingredient input: alias match first; otherwise a custom entry whose role the user chooses (default main). */
export function resolveInput(
  input: string,
):
  | { kind: 'catalog'; ingredient: Ingredient }
  | { kind: 'custom'; id: string; nameAr: string }
  | { kind: 'invalid' } {
  const name = input
    .replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  if (normalizeText(name).length < 2) return { kind: 'invalid' };
  const hit = matchCatalog(name);
  if (hit) return { kind: 'catalog', ingredient: hit };
  return { kind: 'custom', id: customId(name), nameAr: name };
}
