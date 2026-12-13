// Single source of truth for ingredients. Drives UI, matching and validation.
// The validator never asks the AI to judge roles: role comes from here.
import { normalizeText, stripArticle } from './normalize';

export type Category = 'vegetables' | 'protein' | 'carbs' | 'dairy' | 'extras';
// 'typing': text-match only (owner 2026-12-02, catalog v4; roster extended by v6.3) - never displayed, never photographed, never assumed present.
// A recipe may use a typing ingredient only when the user actually wrote/selected it.
export type Role = 'main' | 'secondary' | 'pantry' | 'typing';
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

/** Main-role items that cannot carry a dish on their own (owner rule, QA round 9): a tomato, an onion, a cucumber, a
 *  green pepper or a carrot by itself is not lunch. Garlic, rocket, chili, lemon and salt are pantry and already
 *  covered by the pantry-only rule; this set is the extra guard for the vegetables that are role 'main'. */
export const WEAK_IDS: ReadonlySet<string> = new Set(['tomato', 'onion', 'cucumber', 'pepper', 'carrot']);

export const CATALOG: readonly Ingredient[] = [
  // Catalog v6.3 (owner-approved 2026-12-02): 37 main + 37 pantry + 81 typing = 155. Pantry is silently assumed
  // present everywhere; typing entries match text only - no display, no photos. زعتر pending at the owner.
  V('potato', 'بطاطس', ['بطاطا', 'potato', 'potatoes']),
  V('tomato', 'طماطم', ['بندورة', 'قوطة', 'قوطه', 'طماطة', 'طماطه', 'tomato', 'tomatoes', 'طماطمية']),
  V('onion', 'بصل', ['onion', 'onions', 'بصلة']),
  e('garlic', 'ثوم', 'vegetables', 'pantry', ['garlic', 'توم']), // owner 2026-12-02 (main 9:25): garlic is taken for granted, like salt and oil
  V('zucchini', 'كوسة', ['كوسا', 'zucchini']),
  V('carrot', 'جزر', ['carrot', 'carrots']),
  V('cucumber', 'خيار', ['cucumber']),
  V('pepper', 'فلفل', ['فلفل رومي', 'فلفل اخضر', 'pepper', 'bell pepper']),
  V('eggplant', 'باذنجان', ['eggplant', 'aubergine', 'بتنجان']),
  V('peas', 'بسلة', ['بازلاء', 'peas']),
  V('green_beans', 'فاصوليا خضرا', ['فاصوليا', 'فاصوليا خضراء', 'green beans']),
  V('spinach', 'سبانخ', ['spinach']),
  V('molokhia', 'ملوخية', ['ملوخيه', 'molokhia', 'jute mallow']),
  V('cabbage', 'كرنب', ['ملفوف', 'cabbage', 'كرومب']),
  P('chicken', 'فراخ', ['دجاج', 'chicken', 'فرخة']),
  P('beef', 'لحمة', ['لحم', 'كندوز', 'beef', 'meat']),
  P('minced_beef', 'لحمة مفرومة', ['لحم مفروم', 'مفروم', 'ground beef', 'minced meat']),
  // Ibrahim 2026-12-07 (via main): minced chicken is an accepted alternative to minced beef, and the other way round.
  // The typed name «فراخ مفرومة» used to fall through to custom:فراخ مفرومة and matched nothing, so كفتة دجاج never showed.
  P('minced_chicken', 'فراخ مفرومة', ['فرخة مفرومة', 'فراخ مفرومه', 'فرخة مفرومه', 'minced chicken', 'ground chicken']),
  P('fish', 'سمك', ['fish']),
  P('tuna', 'تونة', ['تونه', 'tuna']),
  P('eggs', 'بيض', ['بيضة', 'بيضه', 'egg', 'eggs']),
  P('fava', 'فول', ['fava beans', 'foul', 'فول مدمس']),
  P('white_beans', 'فاصوليا بيضاء', ['فاصوليا بيضا', 'white beans', 'cannellini']),
  // Catalog additions for the reviewer's dish ids (main 2026-12-04): four things the catalog had no entry for.
  // The reviewer's cut and variant ids (lamb_ribs, lamb_leg, chicken_thighs, herring, coarse_salt, vermicelli, tomato_sauce) are
  // MAPPED to the existing ids instead, never added: a cut must satisfy a pick of the animal, never the other way round.
  V('artichoke', 'خرشوف', ['خرشوفة', 'قنارية', 'artichoke']),
  V('green_fava', 'فول أخضر', ['فول اخضر', 'فول بلدي أخضر', 'green fava']),
  P('mokhasi', 'مخاصي', ['مخاصي ضاني', 'mokhasi']),
  // Ibrahim 2026-12-11 (via main): turkey is its own ingredient, never a stand-in for chicken, essential in its dishes and
  // typed only - the same 'typing' role the cheeses got, so it cannot reach the picker even if art is added later.
  e('turkey', 'ديك رومي', 'protein', 'typing', ['ديك رومي', 'تركي', 'تيركي', 'دجاج رومي', 'turkey']),
  P('lentils', 'عدس', ['lentils']),
  C('rice', 'رز', ['ارز', 'rice']),
  C('pasta', 'مكرونة', ['باستا', 'مكرونه', 'pasta', 'macaroni', 'مكروني', 'شعرية', 'شعيرية', 'لسان عصفور', 'سباجيتي', 'لازانيا', 'نودلز']),
  C('bread', 'عيش', ['خبز', 'عيش بلدي', 'bread', 'تورتيلا', 'توست', 'أرغفة تاكوس', 'أرغفة تورتيلا', 'أرغفة برجر']),
  C('flour', 'دقيق', ['طحين', 'flour']),
  D('milk', 'لبن', ['حليب', 'milk']),
  // Ibrahim 2026-12-11 (via main): no cheese in the fridge picker. The cheeses stay real catalog ingredients and stay
  // essential in the dishes that need them, but the cook reaches them by TYPING them (role 'typing' = never displayed,
  // text-match only). The alias map still resolves every one, including «رومي» alone and «موتزاريلا»/«موزاريلا».
  D('white_cheese', 'جبنة بيضاء', ['جبن ابيض', 'جبنه بيضاء', 'feta', 'جبنة فيتا']),
  D('romi_cheese', 'جبنة رومي', ['جبن رومي', 'رومي', 'roomy cheese', 'جبنة قديمة']),
  D('mozzarella', 'جبنة موتزاريلا', ['موتزاريلا', 'mozzarella', 'موزاريلا']),
  D('yogurt', 'زبادي', ['yogurt', 'yoghurt']),
  e('labneh', 'لبنة', 'dairy', 'typing', ['لبنه', 'labneh', 'labne']),
  e('lemon', 'ليمون', 'extras', 'pantry', ['lemon', 'لمون']),
  e('tahini', 'طحينة', 'extras', 'typing', ['طحينه', 'tahini']),
  e('parsley', 'بقدونس', 'extras', 'pantry', ['parsley']),
  e('fresh_herbs', 'نعناع', 'extras', 'typing', ['نعناع بلدي', 'mint', 'fresh mint', 'herbs', 'fresh herbs', 'أعشاب طازجة', 'خضرة مشكلة']),
  e('tomato_paste', 'صلصة طماطم', 'extras', 'pantry', ['معجون طماطم', 'صلصه', 'tomato paste', 'tomato sauce']),
  e('ghee', 'سمنة', 'extras', 'pantry', ['سمن', 'ghee']),
  e('water', 'مية', 'extras', 'pantry', ['ماء', 'مياه', 'water']),
  e('salt', 'ملح', 'extras', 'pantry', ['salt']),
  e('oil', 'زيت', 'extras', 'pantry', ['زيت طعام', 'oil']),
  e('black_pepper', 'فلفل أسود', 'extras', 'pantry', ['black pepper']),
  e('cumin', 'كمون', 'extras', 'pantry', ['cumin']),
  e('dried_coriander', 'كزبرة ناشفة', 'extras', 'pantry', ['كزبرة مجففة', 'dried coriander']),
  e('chili', 'شطة', 'extras', 'pantry', ['فلفل حار', 'chili', 'فلفل أحمر حار']),
  e('sugar', 'سكر', 'extras', 'pantry', ['sugar']),
  e('vinegar', 'خل', 'extras', 'pantry', ['vinegar']),
  e('spices', 'بهارات', 'extras', 'pantry', ['بهارات مشكلة', 'spices', 'ماسالا', 'جارام ماسالا', 'جرام ماسالا']),
  D('areesh_cheese', 'جبنة قريش', ['جبنه قريش', 'قريش', 'areesh cheese', 'qarish cheese']),
  P('liver', 'كبدة', ['كبد', 'كبدة اسكندراني', 'liver']),
  P('liver_beef', 'كبدة بقري', ['كبدة بقري', 'كبدة عجالي', 'كبدة ضاني', 'كبدة بتلو', 'beef liver']),
  P('liver_chicken', 'كبدة فراخ', ['كبدة فراخ', 'كبدة دجاج', 'chicken liver']),
  P('sujuk', 'سجق', ['سجوح', 'سجق بلدي', 'sujuk', 'soujouk', 'نقانق مرقاز']),
  P('basturma', 'بسطرمة', ['بسطرمه', 'basturma', 'pastirma', 'pastrami']),
  // Ibrahim 2026-12-11 (via main): cream is essential in 10 dishes, so the fridge screen offers it (was typing)
  e('cream', 'قشطة', 'dairy', 'secondary', ['قشدة', 'كريمة', 'cream']),
  e('olive_oil', 'زيت زيتون', 'extras', 'pantry', ['زيت الزيتون', 'olive oil']),
  e('cinnamon', 'قرفة', 'extras', 'pantry', ['قرفه', 'cinnamon']),
  e('cardamom', 'حبهان', 'extras', 'pantry', ['هيل', 'هال', 'cardamom']),
  e('broth', 'مرقة', 'extras', 'pantry', ['مرقه', 'شوربة', 'broth', 'stock']),
  e('butter', 'زبدة', 'extras', 'pantry', ['زبده', 'butter']),
  e('yeast', 'خميرة', 'extras', 'pantry', ['خميره', 'خميرة فورية', 'yeast']),
  e('turmeric', 'كركم', 'extras', 'pantry', ['kurkum', 'turmeric', 'كركم بودر']),
  e('lamb', 'لحمة ضاني', 'protein', 'typing', ['ضاني', 'ضأن', 'لحم خروف', 'خروف', 'lamb', 'mutton']),
  e('cheddar_cheese', 'جبنة شيدر', 'dairy', 'typing', ['شيدر', 'cheddar']),
  e('mayonnaise', 'مايونيز', 'extras', 'typing', ['مايو', 'mayo', 'mayonnaise']),
  e('baking_soda', 'بيكنج صودا', 'extras', 'pantry', ['بيكربونات الصوديوم', 'صودا الخبز', 'بيكربوناتو', 'baking soda']),
  e('radish', 'فجل', 'vegetables', 'typing', ['فيجل', 'radish']),
  e('ketchup', 'كاتشب', 'extras', 'typing', ['كاتشاب', 'ketchup']),
  e('luncheon', 'لانشون', 'protein', 'typing', ['لنشون', 'مرتديلا', 'luncheon']),
  e('sweet_potato', 'بطاطا حلوة', 'vegetables', 'typing', ['البطاطا الحلوة', 'بطاطه حلوه', 'sweet potato']),
  e('fesikh', 'فسيخ', 'protein', 'typing', ['fesikh', 'fermented fish', 'فسيخ ريحة']),
  e('kidneys', 'كلاوي', 'protein', 'typing', ['كلى', 'كلاوي ضاني', 'kidneys']),
  e('squid', 'كاليماري', 'protein', 'typing', ['سبيط', 'حبار', 'squid', 'calamari']),
  e('sardines', 'سردين', 'protein', 'typing', ['سردينة', 'sardines']),
  e('sausage', 'سوسيس', 'protein', 'typing', ['نقانق', 'هوت دوج', 'sausage', 'hot dog']),
  e('tilapia', 'سمك بلطي', 'protein', 'typing', ['بلطي', 'tilapia']),
  e('mullet', 'سمك بوري', 'protein', 'typing', ['بوري', 'mullet']),
  e('seabass', 'سمك قاروص', 'protein', 'typing', ['قاروص', 'دنيس', 'seabass', 'sea bass']),
  e('mackerel', 'سمك ماكريل', 'protein', 'typing', ['ماكريل', 'mackerel']),
  e('mixed_nuts', 'مكسرات', 'extras', 'typing', ['مكسرات مشكلة', 'mixed nuts']),
  e('sesame', 'سمسم', 'extras', 'pantry', ['سمسم أبيض', 'sesame']),
  // Ibrahim 2026-12-11 (via main): soy sauce is the base of teriyaki and kecap manis, so the picker offers it
  e('soy_sauce', 'صويا صوص', 'extras', 'secondary', ['صويا', 'soy sauce']),
  e('nutmeg', 'جوزة الطيب', 'extras', 'pantry', ['جوزة الطيب مبشورة', 'nutmeg']),
  e('raisins', 'زبيب', 'extras', 'typing', ['زبيب أصفر', 'زبيب أسود', 'raisins']),
  e('cornstarch', 'نشا', 'extras', 'pantry', ['نشا الذرة', 'نشي', 'cornstarch', 'دقيق ذرة']),
  e('almonds', 'لوز', 'extras', 'typing', ['لوز مقشر', 'almonds']),
  e('honey', 'عسل', 'extras', 'pantry', ['عسل نحل', 'honey']),
  e('ginger', 'زنجبيل', 'extras', 'pantry', ['جنزبيل', 'زنجبيل بودر', 'ginger', 'جنزبيل بودرة']),
  e('thyme', 'زعتر', 'extras', 'typing', ['زعتر ناشف', 'thyme', 'zaatar']),
  e('phyllo', 'جلاش', 'carbs', 'typing', ['عجين الجلاش', 'ورق جلاش', 'عجين ورقة', 'phyllo']),
  e('semolina', 'سميد', 'carbs', 'typing', ['سميد خشن', 'semolina']),
  e('vanilla', 'فانيليا', 'extras', 'pantry', ['فانيلا', 'فانيلين', 'vanilla']),
  V('okra', 'بامية', ['باميه', 'بامية ناشفة', 'okra']),
  e('trotters', 'كوارع', 'protein', 'typing', ['كوارع بقري', 'trotters']),
  e('roqaq', 'رقاق', 'carbs', 'typing', ['رقاق بلدي', 'رقاق ناشف', 'roqaq']),
  P('shrimp', 'جمبري', ['قمرون', 'جمبري وسط', 'shrimp', 'prawns']),
  e('coconut', 'جوز هند', 'extras', 'typing', ['جوز الهند', 'جوز هند مبشور', 'coconut']),
  e('lettuce', 'خس', 'vegetables', 'typing', ['خس بلدي', 'lettuce']),
  e('bulgur', 'برغل', 'carbs', 'typing', ['برغل خشن', 'bulgur']),
  e('pine_nuts', 'صنوبر', 'extras', 'typing', ['حب صنوبر', 'pine nuts']),
  e('grape_leaves', 'ورق عنب', 'vegetables', 'typing', ['دوالي', 'ورق دوالي', 'grape leaves', 'vine leaves']),
  e('breadcrumbs', 'بقسماط', 'extras', 'typing', ['بقسماط ناشف', 'عيش ناشف مطحون', 'breadcrumbs', 'rusks']),
  e('chard', 'سلق', 'vegetables', 'typing', ['سلق بلدي', 'chard', 'swiss chard']),
  e('wheat', 'قمح', 'carbs', 'typing', ['بليلة', 'قمح بليلة', 'قمح مجروش', 'جريش', 'wheat berries']),
  e('kunafa', 'كنافة', 'carbs', 'typing', ['كنافه', 'كنافة بلدي', 'kunafa', 'knafeh']),
  e('green_onion', 'بصل أخضر', 'vegetables', 'typing', ['spring onion', 'scallions']),
  e('samosa_dough', 'عجين سمبوسة', 'carbs', 'typing', ['رقائق سمبوسة', 'عجينة سمبوسة', 'samosa sheets', 'spring roll sheets', 'ورقات بريك', 'ورق بريك']),
  e('sumac', 'سماق', 'extras', 'typing', ['سماق بودر', 'sumac']),
  e('saffron', 'زعفران', 'extras', 'typing', ['saffron']),
  e('dates', 'تمر', 'extras', 'typing', ['بلح ناشف', 'dates']),
  e('basil', 'ريحان', 'extras', 'typing', ['حبق', 'ريحان طازج', 'basil']),
  e('mushroom', 'فطر', 'vegetables', 'typing', ['مشروم', 'عيش الغراب', 'mushroom', 'champignon']),
  e('curry', 'كاري', 'extras', 'pantry', ['بهارات كاري', 'curry', 'curry powder']),
  e('sesame_oil', 'زيت سمسم', 'extras', 'pantry', ['زيت السمسم', 'sesame oil']),
  e('rabbit', 'أرنب', 'protein', 'typing', ['أرانب', 'ارنب', 'rabbit']),
  e('mumbar', 'ممبار', 'protein', 'typing', ['ممبار بلدي', 'mumbar']),
  e('duck', 'بط', 'protein', 'typing', ['بط بلدي', 'duck']),
  e('pigeon', 'حمام', 'protein', 'typing', ['حمام بلدي', 'pigeon', 'squab']),
  e('freekeh', 'فريك', 'carbs', 'typing', ['فريكة', 'freekeh']),
  e('oxtail', 'عكاوي', 'protein', 'typing', ['عكاوي بقري', 'oxtail']),
  e('taro', 'قلقاس', 'vegetables', 'typing', ['قلقاس أرضي', 'taro']),
  e('renga', 'رنجة', 'protein', 'typing', ['رنجه', 'renga', 'smoked herring']),
  e('molasses', 'عسل أسود', 'extras', 'pantry', ['عسل اسود', 'دبس', 'molasses', 'black honey']),
  e('qamar_el_din', 'قمر الدين', 'extras', 'typing', ['قمرالدين', 'مشمشية', 'amar al din', 'apricot leather']),
  e('bran', 'ردة', 'extras', 'typing', ['ردة قمح', 'نخالة', 'bran']),
  e('cowpeas', 'لوبيا', 'protein', 'typing', ['لوبيه', 'black-eyed peas', 'cowpeas']),
  e('malban', 'ملبن', 'extras', 'typing', ['حلاوة الملبن', 'turkish delight']),
  e('bakers_ammonia', 'نشادر', 'extras', 'typing', ["baker's ammonia", 'hartshorn']),
  e('pomegranate', 'رمان', 'extras', 'typing', ['رمان بلدي', 'pomegranate']),
  e('jameed', 'لبن جميد', 'dairy', 'typing', ['جميد', 'jameed']),
  e('walnuts', 'جوز', 'extras', 'typing', ['عين جمل', 'walnuts']),
  e('prunes', 'برقوق', 'extras', 'typing', ['برقوق مجفف', 'prunes']),
  e('preserved_lemon', 'ليمون مخلي', 'extras', 'typing', ['ليمون مخلل', 'preserved lemon']),
  e('couscous', 'كسكس', 'carbs', 'typing', ['كسكسي', 'couscous']),
  e('turnip', 'لفت', 'vegetables', 'typing', ['لفت أبيض', 'turnip']),
  e('celery', 'كرفس', 'vegetables', 'typing', ['كرفس أخضر', 'celery']),
  e('banana', 'موز', 'extras', 'typing', ['موز بلدي', 'banana']),
  e('nachos', 'ناتشوز', 'carbs', 'typing', ['رقائق ناتشوز', 'tortilla chips']),
  e('red_beans', 'فاصوليا حمراء', 'protein', 'typing', ['فاصوليا حمرا', 'red kidney beans']),
  e('pickles', 'خيار مخلل', 'extras', 'typing', ['مخلل خيار', 'طرشي', 'pickles']),
  e('cauliflower', 'قرنبيط', 'vegetables', 'secondary', ['قرنبيط', 'زهرة', 'cauliflower']),
  e('fino', 'عيش فينو', 'carbs', 'typing', ['فينو', 'خبز فينو', 'fino']),
  e('oats', 'شوفان', 'carbs', 'secondary', ['اوتس', 'oats']),
  e('broccoli', 'بروكلي', 'vegetables', 'typing', ['broccoli']),
  e('pineapple', 'أناناس', 'extras', 'typing', ['اناناس', 'pineapple']),
  e('mustard', 'خردل', 'extras', 'typing', ['مستردة', 'مسترده', 'mustard']),
  e('paprika', 'بابريكا', 'extras', 'typing', ['فلفل بابريكا', 'paprika']),
  e('peanuts', 'فول سوداني', 'extras', 'typing', ['فول سوداني مقشر', 'peanuts']),
  e('baking_powder', 'بيكنج باودر', 'extras', 'pantry', ['بيكنج بودر', 'رويال', 'baking powder']),
  e('bay_leaf', 'ورق لورا', 'extras', 'pantry', ['ورق غار', 'bay leaf', 'ورقات لورا', 'ورقات غار']),
  e('black_beans', 'فاصوليا سوداء', 'protein', 'typing', ['فاصوليا سودا', 'black beans']),
  e('chickpeas', 'حمص', 'protein', 'secondary', ['حمص حب', 'chickpeas']),
  e('olives', 'زيتون', 'extras', 'typing', ['زيتون أخضر', 'زيتون أسود', 'olives']),
  e('orange_blossom_water', 'ماء زهر', 'extras', 'typing', ['ماء الزهر', 'orange blossom water']),
  e('fresh_coriander', 'كزبرة خضرا', 'extras', 'pantry', ['كزبرة خضراء', 'كزبرة بلدي', 'fresh coriander', 'cilantro', 'كزبرة', 'كزبرة خضرة', 'كزبرة مفرومة']),
  e('dill', 'شبت', 'extras', 'pantry', ['شبت طازج', 'dill']),
  e('arugula', 'جرجير', 'vegetables', 'typing', ['جرجير بلدي', 'arugula', 'rocket']),
  e('cloves', 'قرنفل', 'extras', 'pantry', ['قرنفل صحيح', 'cloves']),
  e('onion_powder', 'بصل بودرة', 'extras', 'pantry', ['بصل بودر', 'onion powder']),
  e('garlic_powder', 'ثوم بودرة', 'extras', 'pantry', ['ثوم بودر', 'garlic powder']),
  // Reviewer batch additions (main 2026-12-04): the ids the new dishes need. Without them a dish that needs سلمون
  // can never be reached from the fridge flow, because the picker offers only catalog entries.
  P('lamb_ribs', 'ريش ضاني', ['lamb ribs', 'ريش غنم']),
  P('lamb_leg', 'فخذة ضاني', ['موزة ضاني', 'lamb leg']),
  e('salmon', 'سلمون', 'protein', 'typing', ['salmon', 'سالمون']),
  P('crab_sticks', 'أصابع كابوريا', ['crab sticks', 'كراب ستيك']),
  V('beetroot', 'بنجر', ['beetroot', 'beet', 'شمندر']),
  C('puff_pastry', 'بف باستري', ['puff pastry', 'عجينة بف باستري']),
  C('sushi_rice', 'رز سوشي', ['sushi rice']),
  e('cashew', 'كاجو', 'extras', 'main', ['cashew', 'cashews']),
  e('nori', 'نوري', 'extras', 'main', ['nori']),
];

export const CATEGORIES: readonly Category[] = ['vegetables', 'protein', 'carbs', 'dairy', 'extras'];

const byId = new Map(CATALOG.map((i) => [i.id, i]));
const byName = new Map<string, Ingredient>();
for (const i of CATALOG) for (const n of [i.nameAr, ...i.aliases]) byName.set(normalizeText(n), i);

export const customId = (nameAr: string) => `custom:${normalizeText(nameAr)}`;
export const selectable = (): Ingredient[] => CATALOG.filter((i) => i.role === 'main' || i.role === 'secondary');
export const getById = (id: string): Ingredient | undefined => byId.get(id);
export const roleOf = (id: string): Role | undefined => byId.get(id)?.role;

/** Alias lookup: exact normalized name/alias, then without the Arabic article. */
export function matchCatalog(input: string): Ingredient | undefined {
  const n = normalizeText(input);
  if (!n) return undefined;
  return byName.get(n) ?? byName.get(stripArticle(n));
}

/** Edit distance (Levenshtein + adjacent transposition) over normalized text, for typo tolerance. */
function editDistance(a: string, b: string): number {
  const m = a.length, n = b.length;
  let prevprev: number[] = [];
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      let d = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prevprev[j - 2]! + 1);
      cur[j] = d;
    }
    prevprev = prev;
    prev = cur;
  }
  return prev[n]!;
}

/**
 * Typo-tolerant lookup for user-typed text only (free add, search fallback): nearest catalog name/alias
 * by edit distance — one wrong letter for short words, two for longer ones. Returns a hit only when it
 * is unambiguous (a single best candidate). Strict matching (validation, library) keeps matchCatalog.
 * Owner requirement 2026-12-02 (relayed by main): real typos, not just letter forms.
 */
export function fuzzyMatchCatalog(input: string): Ingredient | undefined {
  const exact = matchCatalog(input);
  if (exact) return exact;
  const n = normalizeText(input);
  const q = stripArticle(n);
  if (q.length < 3) return undefined;
  const maxDist = q.length <= 4 ? 1 : 2;
  const perIng = new Map<string, { ing: Ingredient; d: number }>();
  for (const [key, ing] of byName) {
    const k = stripArticle(key);
    if (Math.abs(k.length - q.length) > maxDist) continue;
    const d = Math.min(editDistance(q, k), editDistance(n, key));
    if (d > maxDist) continue;
    const cur = perIng.get(ing.id);
    if (!cur || d < cur.d) perIng.set(ing.id, { ing, d });
  }
  let best: { ing: Ingredient; d: number } | undefined;
  let second = Infinity;
  for (const cand of perIng.values()) {
    if (!best || cand.d < best.d) { second = best?.d ?? Infinity; best = cand; }
    else if (cand.d < second) second = cand.d;
  }
  return best && best.d < second ? best.ing : undefined;
}

/** Search for the selector: substring match on the normalized name or any alias. Pantry is excluded. */
export function searchCatalog(query: string, category?: Category): Ingredient[] {
  const q = normalizeText(query);
  const pool = selectable().filter((i) => !category || i.category === category);
  if (!q) return pool;
  const qs = stripArticle(q);
  const hits = pool.filter((i) =>
    [i.nameAr, ...i.aliases].some((n) => {
      const x = normalizeText(n);
      return x.includes(q) || x.includes(qs);
    }),
  );
  if (hits.length > 0) return hits;
  // Typo fallback: nothing substring-matched — offer the nearest catalog ingredient (owner 2026-12-02).
  const near = fuzzyMatchCatalog(query);
  return near && pool.includes(near) ? [near] : [];
}

/** Custom ingredient input: alias match first; otherwise a custom entry whose role the user chooses (default main). */
export function resolveInput(
  input: string,
  opts: { strict?: boolean } = {},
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
  const hit = opts.strict ? matchCatalog(name) : matchCatalog(name) ?? fuzzyMatchCatalog(name);
  if (hit) return { kind: 'catalog', ingredient: hit };
  // «سمكه» typed with a trailing ه or ة is the same ingredient as «سمك» (QA step 3, typo tolerance): one more try
  // without the suffix before the pick becomes a custom name with no dishes behind it.
  if (!opts.strict) {
    const bare = name.replace(/[هة]$/u, '').trim();
    if (bare !== name && bare.length >= 2) {
      const again = matchCatalog(bare) ?? fuzzyMatchCatalog(bare);
      if (again) return { kind: 'catalog', ingredient: again };
    }
  }
  return { kind: 'custom', id: customId(name), nameAr: name };
}
