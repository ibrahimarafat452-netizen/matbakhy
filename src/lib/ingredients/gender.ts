// Gender of a counted ingredient (Ibrahim via main 2026-12-08): the numeral has to agree with the noun the cook reads,
// so «واحدة ونص فرخة» and «أربع ورقات غار», never «واحد ونص فرخة» or «أربعة ورقات».
//
// Every counted head word the library uses is classified here BY HAND, in one of the two lists. There is no rule over the
// letters: «فلفل» and «باذنجان» end in nothing feminine and «بصلة» ends in a ta-marbuta, but a letter test cannot tell
// «مكعبات» from «بهارات», and guessing is how a masculine noun came out with a feminine numeral. A head word that is in
// neither list comes back null, the amount is then written as a plain number, and a test fails until it is classified.
import { normalizeText } from './normalize';

export type CountGender = 'm' | 'f';

/** one masculine thing: a stick, a loaf, a cube, a breast, a bag, a glass of juice - and the collectives and spices a
 *  cook counts with the masculine numeral («فلفل»، «باذنجان»، «عيش»، «خبز»، «سمك»، «كرفس»، «بهار»، «قرنفل»، «هيل»، «حبهان») */
const MASCULINE = new Set([
  'عود', 'صدر', 'مكعب', 'رغيف', 'راس', 'كيس', 'عصير', 'فيليه', 'خرشوف', 'بنجر', 'افوكادو', 'قرع', 'تيركي', 'لومي',
  'فلفل', 'باذنجان', 'بهار', 'قرنفل', 'هيل', 'حبهان', 'سمك', 'كرفس', 'عيش', 'خبز',
]);

/** one feminine thing (ta-marbuta or alif: بصلة، كوسا، بيضة، ليمونة) and the plural and collective nouns that take the
 *  feminine numeral («أربع بيضات»، «خمس صدور»، «ست أعواد»، «تلات أسياخ») */
const FEMININE = new Set([
  'بصله', 'ليمونه', 'جزره', 'فرخه', 'بيضه', 'كوسه', 'ورقه', 'خياره', 'فلفله', 'باذنجانه', 'كرنبه', 'عبوه', 'ثمره',
  'عجينه', 'شريحه', 'نجمه', 'لمونه', 'برتقاله', 'فليفله', 'قطعه', 'جبنه', 'مكرونه', 'زبده', 'قرفه', 'مستكه', 'رنجه', 'بطاطا', 'كوسا',
  'ارغفه', 'بصلات', 'ورقات', 'بيضات', 'مكعبات', 'نجمات', 'حمامات', 'طماطم', 'بصل', 'بطاطس', 'بيض', 'ليمون', 'لمون', 'جزر',
  'خيار', 'موز', 'كرنب', 'قرنبيط', 'رقاق', 'ورق', 'شرايح', 'صدور', 'اوراك', 'اعواد', 'بصلتين', 'طماطمتين', 'جزرتين', 'حمام',
  'فطر', 'زيتون', 'جمبري', 'سجق', 'نقانق', 'صفار', 'قشر', 'قطع', 'سيقان', 'رقائق', 'رقايق', 'كوارع', 'اصابع', 'اسياخ',
]);

/** the head word of an ingredient name, normalised the same way the rest of the ingredient code normalises */
export function headWord(name?: string | null): string {
  if (!name) return '';
  return (normalizeText(name).split(' ')[0] ?? '').replace(/^ال/, '');
}

/** `null` when the head word has not been classified: the caller must not fall back to the masculine form. */
export function countGender(name?: string | null): CountGender | null {
  const head = headWord(name);
  if (!head) return null;
  if (MASCULINE.has(head)) return 'm';
  if (FEMININE.has(head)) return 'f';
  return null;
}

/** every classified head word, for the test that keeps the library and this file in step */
export const CLASSIFIED: ReadonlySet<string> = new Set([...MASCULINE, ...FEMININE]);
