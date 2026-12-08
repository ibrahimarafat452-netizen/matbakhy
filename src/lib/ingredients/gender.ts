// Gender of a counted ingredient (Ibrahim via main 2026-12-08): the numeral has to agree with the noun the cook reads,
// so «واحدة ونص فرخة» and «أربع ورقات غار», never «واحد ونص فرخة» or «أربعة ورقات». Every counted ingredient in the
// library is placed here on purpose; a head word that is not in the lists and carries no feminine marker comes back
// `null` and the formatter then writes the plain number, because guessing «واحد» is how the bug got in.
import { normalizeText } from './normalize';

export type CountGender = 'm' | 'f';

/** Counted things that are one masculine thing: a stick, a loaf, a cube, a breast, a bag, a glass of juice. */
const MASCULINE = new Set([
  'عود', 'صدر', 'مكعب', 'رغيف', 'راس', 'كيس', 'عصير', 'فيليه', 'خرشوف', 'بنجر', 'افوكادو', 'قرع', 'تيركي', 'لومي',
]);

/** Counted things that are feminine: the ta-marbuta and alif heads («بصلة», «كوسا») and the alif heads are caught by the
 *  marker below, so this list is the collective and plural nouns that Arabic counts with the feminine numeral -
 *  «أربع بصل», «خمس بيض», «ست صدور», «تلات أسياخ» - plus the broken plurals the marker cannot see. */
const FEMININE = new Set([
  'طماطم', 'بصل', 'فلفل', 'بطاطس', 'بيض', 'ليمون', 'لمون', 'جزر', 'باذنجان', 'خيار', 'موز', 'كرنب', 'قرنبيط', 'عيش',
  'خبز', 'رقاق', 'ورق', 'شرايح', 'صدور', 'اوراك', 'اعواد', 'بصلتين', 'طماطمتين', 'جزرتين', 'حمام', 'سمك', 'كرفس', 'فطر',
  'زيتون', 'جمبري', 'سجق', 'نقانق', 'صفار', 'قشر', 'بهار', 'هيل', 'حبهان', 'قرنفل', 'قطع', 'سيقان', 'رقائق', 'رقايق', 'كوارع', 'اصابع', 'اسياخ',
]);

/** `null` when the head word is not known: the caller must not fall back to the masculine form. */
export function countGender(name?: string | null): CountGender | null {
  if (!name) return null;
  const head = (normalizeText(name).split(' ')[0] ?? '').replace(/^ال/, '');
  if (!head) return null;
  if (MASCULINE.has(head)) return 'm';
  if (FEMININE.has(head)) return 'f';
  // the ta-marbuta (written ه after normalisation), the alif of «كوسا», and the sound feminine plural «بيضات»
  if (/(ه|ا|ات)$/.test(head)) return 'f';
  return null;
}
