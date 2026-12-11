/** Typed products (Ibrahim via main, 2026-12-11): a cook who types «تيرياكي» means the bottle the dish names, so the text
 *  resolves to the dish's own id instead of a dead `custom:تيرياكي`. These are the products the library carries but the
 *  fridge cannot photograph or list; typing is the only way in, which is exactly how they are meant to work.
 *  Keys are matched after normalizeText, so «جوجوتشانج» and «جوتشوجانج» are one entry. Data only: a new product is a line
 *  here, never a code change. The ids are the ones the dish files already carry. */
import { normalizeText } from '../lib/ingredients/normalize';

/** the product's own Arabic name, used for the chip and for tests */
export const PRODUCT_NAMES: Readonly<Record<string, string>> = {
  'custom:teriyaki_sauce': 'صوص تيرياكي',
  'custom:kimchi': 'كيمتشي',
  'custom:gochujang': 'جوجوتشانج',
  'custom:kecap_manis': 'كيتشاب مانيس',
  'custom:peanut_butter': 'زبدة فول سوداني',
  'custom:coconut_milk': 'حليب جوز هند',
  'custom:sun_dried_tomato': 'طماطم مجففة',
  'custom:dried_lime': 'دبس ليمون',
  'custom:pizza_dough': 'عجينة بيتزا',
  'custom:pesto': 'بستو',
  'custom:corn': 'ذرة',
  'custom:custard': 'كاسترد',
  'custom:bechamel': 'بشاميل',
  'custom:pickled_carrot': 'جزر مخلل',
};

const ALIASES: Readonly<Record<string, readonly string[]>> = {
  'custom:teriyaki_sauce': ['تيرياكي', 'صوص تيرياكي', 'صلصة تيرياكي', 'تيريوكي'],
  'custom:kimchi': ['كيمتشي', 'كيمشي', 'ملفوف كيمتشي'],
  'custom:gochujang': ['جوجوتشانج', 'جوتشوجانج', 'جوجوجانج', 'صلصة جوجوتشانج', 'معجون فلفل كوري'],
  'custom:kecap_manis': ['كيتشاب مانيس', 'كيتشب مانيس', 'كاتشاب مانيس', 'صوص كيتشاب مانيس', 'كيتشاب مانس'],
  'custom:peanut_butter': ['زبدة فول سوداني', 'زبدة فول سودانى', 'زبدة فستق سوداني', 'بيست بتر'],
  'custom:coconut_milk': ['حليب جوز هند', 'لبن جوز هند', 'حليب جوز الهند', 'لبن جوز الهند', 'كريمة جوز هند'],
  'custom:sun_dried_tomato': ['طماطم مجففة', 'طماطم مجففه', 'طماطم شمسية', 'طماطم مجففة بالشمس'],
  'custom:dried_lime': ['دبس ليمون', 'لومي', 'ليمون اسود', 'ليمون مجفف', 'دبس ليمون اسود'],
  'custom:pizza_dough': ['عجينة بيتزا', 'عجين بيتزا', 'عجينة البيتزا'],
  'custom:pesto': ['بستو', 'صلصة بستو', 'صوص بستو', 'بستو جاهز'],
  'custom:corn': ['ذرة', 'ذره', 'ذرة حلوة', 'ذرة مسلوقة'],
  'custom:custard': ['كاسترد', 'كريمة كاسترد', 'بودرة كاسترد'],
  'custom:bechamel': ['بشاميل', 'صلصة بشاميل', 'صوص بشاميل'],
  'custom:pickled_carrot': ['جزر مخلل', 'جزر مخلل حار'],
};

const BY_ALIAS: ReadonlyMap<string, string> = new Map(
  Object.entries(ALIASES).flatMap(([id, names]) => names.map((n) => [normalizeText(n), id] as const)),
);

/** The product a typed name means, or undefined when the text is not one of them. */
export const productFor = (name: string): string | undefined => BY_ALIAS.get(normalizeText(name));

/** Every alias, for the fridge's suggestion list and for tests. */
export const PRODUCT_ALIASES: Readonly<Record<string, readonly string[]>> = ALIASES;
