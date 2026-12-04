/** Which sides FIT a main dish (Ibrahim via main 2026-12-04 14:14): chosen from the dish's type and name (what it already
 *  contains, how heavy it is, what the plate lacks), not from a rotation. Deterministic per dish: the order inside one tier
 *  (equally good fits) is broken by the dish id, never by the day. Pure data, no UI. */
export interface FitDish { id?: string; name?: string; dishType?: string }
export interface Fit { ids: string[]; reason: string }

const RICE = /(^|\s)(ب)?(ال)?(أرز|ارز|رز)(\s|$)|كشري|مندي|برياني|بريانى|فريكة|مجدرة|مجدّرة|ملفوف|محشي|محشى|كبسة|فتة|فته|ثريد/;
const YOGURT = /زبادي|لبن|شيخ المحشي|كشك|روب/;
const TAHINI = /طحينة|طحينية|حمص|بابا غنوج|فلافل|طعمية/;
const FISHY = /سمك|جمبري|بلطي|ماكريل|تونة|سردين|صيادية|كاليماري|سبيط/;
const SALADY = /سلطة|سلطه/;
const SOUPY = /شوربة|شربة|كريمة/;
/** beans cooked as a saucy stew (with or without meat): they are served like a stew, with rice and a salad */
const BEAN_STEW = /فاصوليا|لوبيا|ويكة|تشيلي|مافيه|فيجوادا|دال|ميسير|عدس/;
const ASIAN = /تيرياكي|ساتيه|تيكا|ماسالا|ستير فراي|كاري|كوري|كاتسو|سويت|سوتيه|باد تاي|نودلز|تشاو|سويا|بيري بيري|رامن|فو بالدجاج|تاكو|فاهيتا|بوريتو|سوشي/;
const DAIRYLESS_NO = /جبنة|جبن/;
const KUSHARI = /كشري/;
/** pickles only beside things pickles belong with, and never when the name already says pickle */
const PICKLY = /ساندوتش|حواوشي|شاورما|كبدة|برجر|هامبرجر|هوت دوج|جيروس|بسطرمة|فول|طعمية|فلافل|سجق/;

const h = (s: string): number => { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
/** order equally-good ids inside a tier by the dish id, so a dish always gets the same table */
const tierOrder = (tier: string[], key: string): string[] => { if (tier.length < 2) return tier; const k = h(key) % tier.length; return [...tier.slice(k), ...tier.slice(0, k)]; };

type Tiers = string[][];
interface Rule { tiers: Tiers; reason: string }

export function fitRule(d: FitDish): Rule | null {
  const n = d.name ?? '';
  const hasRice = RICE.test(n);
  if (/(أرز|رز|ارز) باللبن|حلوى|حلويات/.test(n)) return null; // rice pudding and sweets are not mains
  if (/^سلطة|^سلطه/.test(n)) return null; // a salad is itself a side
  if (/^(أرز|رز|ارز)( أبيض| مفلفل)+$/.test(n.trim())) return null; // plain rice is itself a side
  if (d.dishType !== 'soup' && /مكرونة|مكرونه|باستا|سباجيتي|لازانيا/.test(n)) return { tiers: [['green_salad'], ['coleslaw', 'tomato_cuke']], reason: 'مكرونة نشا وصلصة: سلطة خضرا فقط، من غير أرز' };
  if (/فسيخ|رنجة|ملوحة|سردين مملح/.test(n)) return { tiers: [['green_salad'], ['bread'], ['tomato_cuke']], reason: 'سمك مملح: سلطة خضرا (جرجير وبصل وطماطم) وعيش، من غير طحينة أو أرز' };
  let t = d.dishType ?? '';
  if (t === 'generic') { if (/بيتزا/.test(n)) t = 'sandwich'; else if (/فتة|فته|دجاج|لحم|فراخ/.test(n) && !/سوشي/.test(n)) t = 'stew'; else if (/^بطاطس/.test(n)) t = 'stew'; }
  if (t === 'stew' && /^(طاجن )?بطاطس/.test(n) && !/فراخ|لحم|كفتة|دجاج|سجق|كبدة|مفروم/.test(n)) return { tiers: [['green_salad', 'tomato_cuke'], ['yogurt_salad'], ['bread']], reason: 'بطاطس نشا بالفعل: سلطة أو زبادي من غير أرز' };
  if (t === 'eggs' && BEAN_STEW.test(n) && !/بيض(?!ا)|شكشوكة|عجة/.test(n)) t = 'stew';
  if (t === 'legumes' && SOUPY.test(n)) t = 'soup';
  else if (t === 'legumes' && KUSHARI.test(n)) t = 'rice';
  else if (t === 'legumes' && BEAN_STEW.test(n) && !/فول(?! السوداني)|بصارة|بيسارة/.test(n)) t = 'stew';
  switch (t) {
    case 'rice':
      return { tiers: [['green_salad', 'tomato_cuke'], ['yogurt_salad'], ['coleslaw']], reason: 'طبق نشا تقيل: سلطة خفيفة تفتح الشهية، من غير أرز تاني' };
    case 'stuffed':
      return { tiers: [['yogurt_salad'], ['green_salad', 'tomato_cuke'], ['bread']], reason: 'محشي فيه أرز بالفعل: زبادي أو سلطة تخفف التقل' };
    case 'stew':
      return hasRice
        ? { tiers: [['green_salad', 'tomato_cuke'], ['bread']], reason: 'فيه أرز أو نشا بالفعل: سلطة خفيفة' }
        : { tiers: [['white_rice'], ['green_salad', 'tomato_cuke'], ['bread']], reason: 'يخنة بمرقة: أرز يشرب المرقة وسلطة تقابلها' };
    case 'grill':
      return { tiers: [hasRice ? ['bread'] : ['white_rice', 'bread'], ['tahini_salad', 'green_salad'], ['yogurt_salad', 'coleslaw']], reason: 'مشويات ناشفة: نشا (أرز أو عيش) وطحينة أو سلطة منعشة' };
    case 'soup':
      if (/رامن|فو بالدجاج/.test(n)) return { tiers: [['green_salad']], reason: 'شوربة نودلز آسيوية وجبة كاملة: سلطة خفيفة بس' };
      return { tiers: [['bread'], ['green_salad', 'tomato_cuke']], reason: 'الشوربة خفيفة: عيش يشبّعها وسلطة خفيفة' };
    case 'fish':
      if (hasRice) return { tiers: [['green_salad'], ['coleslaw']], reason: 'فيه أرز بالفعل: سلطة خضرا فقط' };
      return { tiers: [['green_salad'], ['tahini_salad'], hasRice ? ['tomato_cuke'] : ['white_rice', 'bread']], reason: 'السمك خفيف: سلطة وطحينة، وأرز أو عيش لو مفيهوش نشا' };
    case 'fried':
      return { tiers: [['coleslaw', 'green_salad'], ['bread']], reason: 'مقلي تقيل: سلطة مقرمشة منعشة تكسر الدسم، من غير طحينة وزبادي مع بعض' };
    case 'sandwich':
      return { tiers: [['coleslaw', 'green_salad'], ['tomato_cuke'], ['pickles']], reason: 'السندوتش فيه عيش: خضار مقرمشة بدل نشا زيادة' };
    case 'legumes':
      return { tiers: [['tahini_salad', 'tomato_cuke'], ['green_salad'], ['bread'], ['pickles']], reason: 'بقوليات: خضار طازة وطحينة وعيش' };
    case 'pasta':
      return { tiers: [['green_salad'], ['coleslaw', 'tomato_cuke']], reason: 'مكرونة نشا وصلصة: سلطة خضرا فقط، من غير أرز' };
    case 'eggs':
      return { tiers: [['tomato_cuke'], ['bread'], ['white_cheese', 'olives']], reason: 'بيض: خضار طازة وعيش وجبنة أو زيتون' };
    default:
      return null;
  }
}

/** ranked side ids for one dish: best first, at most 4, with the dish's own contents removed */
export function fitFor(d: FitDish): Fit | null {
  const rule = fitRule(d);
  if (!rule) return null;
  const n = d.name ?? '';
  const drop = new Set<string>();
  if (YOGURT.test(n)) drop.add('yogurt_salad');
  if (TAHINI.test(n) || /بصارة|بيسارة/.test(n) || (ASIAN.test(n)) || /جمبري|كابوريا|سبيط|كاليماري/.test(n)) drop.add('tahini_salad');
  if (ASIAN.test(n)) drop.add('bread');
  if (d.dishType === 'eggs' && DAIRYLESS_NO.test(n)) drop.add('white_cheese');
  if (RICE.test(n) || d.dishType === 'rice' || d.dishType === 'pasta') drop.add('white_rice');
  if (FISHY.test(n)) drop.add('tuna_salad');
  if (SALADY.test(n)) { drop.add('green_salad'); drop.add('tomato_cuke'); }
  if (!PICKLY.test(n) || /مخلل|خل/.test(n)) drop.add('pickles');
  if (/فتة|فته|عيش|خبز|توست|ساندوتش|بيتزا/.test(n)) drop.add('bread');
  const key = d.id ?? n;
  const ids = rule.tiers.flatMap((tier) => tierOrder(tier, key)).filter((id) => !drop.has(id));
  // one fresh-veg salad only: green salad and tomato-cucumber are the same job, never both on one plate
  let veg = false;
  const out = ids.filter((id) => { if (id !== 'green_salad' && id !== 'tomato_cuke') return true; if (veg) return false; veg = true; return true; });
  return { ids: out.slice(0, 4), reason: rule.reason };
}
