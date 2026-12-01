// Arabic (Egyptian) quantity formatter. Digits are Western (0-9) on purpose; fractions and small counts use spoken words.
import type { Unit } from './schema';

const WORDS = ['صفر', 'واحد', 'اتنين', 'تلاتة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'تمانية', 'تسعة', 'عشرة'];
interface Noun { one: string; two: string; few: string; many: string; adj?: { one: string; two: string; few: string } }
const NOUNS: Partial<Record<Unit, Noun>> = {
  g: { one: 'جرام', two: 'جرام', few: 'جرام', many: 'جرام' },
  ml: { one: 'مل', two: 'مل', few: 'مل', many: 'مل' },
  kg: { one: 'كيلو', two: 'كيلو', few: 'كيلو', many: 'كيلو' },
  l: { one: 'لتر', two: 'لتر', few: 'لتر', many: 'لتر' },
  cup: { one: 'كوباية', two: 'كوبايتين', few: 'كوبايات', many: 'كوباية' },
  tbsp: { one: 'ملعقة', two: 'ملعقتين', few: 'معالق', many: 'ملعقة', adj: { one: 'كبيرة', two: 'كبيرتين', few: 'كبيرة' } },
  tsp: { one: 'ملعقة', two: 'ملعقتين', few: 'معالق', many: 'ملعقة', adj: { one: 'صغيرة', two: 'صغيرتين', few: 'صغيرة' } },
  clove: { one: 'فص', two: 'فصين', few: 'فصوص', many: 'فص' },
  pinch: { one: 'رشة', two: 'رشتين', few: 'رشات', many: 'رشة' },
  can: { one: 'علبة', two: 'علبتين', few: 'علب', many: 'علبة' },
  bunch: { one: 'حزمة', two: 'حزمتين', few: 'حزم', many: 'حزمة' },
  handful: { one: 'حفنة', two: 'حفنتين', few: 'حفنات', many: 'حفنة' },
};
const FRACTION: Record<number, string> = { 0.25: 'ربع', 0.5: 'نص', 0.75: 'تلات ارباع' };
const FRAC_SUFFIX: Record<number, string> = { 0.25: 'وربع', 0.5: 'ونص', 0.75: 'وتلات ارباع' };
const EPS = 1e-9;

function split(q: number): { whole: number; frac: number } | null {
  const whole = Math.floor(q + EPS);
  const frac = Math.round((q - whole) * 4) / 4;
  if (Math.abs(q - (whole + frac)) > 1e-6 || frac >= 1) return null;
  return { whole, frac };
}
const numWord = (n: number) => (n >= 0 && n <= 10 ? WORDS[n]! : String(n));

/** "to taste" text for items with no numeric quantity. */
export const TO_TASTE = 'حسب الذوق';

export function formatQuantity(q: number | null, unit: Unit | null): string {
  if (q === null || q <= 0) return TO_TASTE;
  const s = split(q);
  if (!s) return `${Math.round(q * 100) / 100}${unit && unit !== 'none' && NOUNS[unit] ? ' ' + NOUNS[unit]!.one : ''}`; // not on a quarter step: plain number
  const { whole, frac } = s;
  // bare counts (piece / none): spoken words, e.g. "واحد ونص", "اتنين ونص", "نص"
  if (!unit || unit === 'none' || unit === 'piece') {
    if (whole === 0) return FRACTION[frac]!;
    return numWord(whole) + (frac ? ' ' + FRAC_SUFFIX[frac] : '');
  }
  const n = NOUNS[unit]!;
  const adj = (k: 'one' | 'two' | 'few') => (n.adj ? ' ' + n.adj[k] : '');
  const measure = unit === 'g' || unit === 'ml' || unit === 'kg' || unit === 'l';
  if (whole === 0) return `${FRACTION[frac]} ${n.one}${adj('one')}`; // نص ملعقة كبيرة
  let head: string;
  if (whole === 1) head = `${n.one}${adj('one')}`;
  else if (measure) head = `${whole} ${n.one}`;
  else if (whole === 2) head = `${n.two}${adj('two')}`;
  else if (whole <= 10) head = `${whole} ${n.few}${adj('few')}`;
  else head = `${whole} ${n.many}${adj('few')}`;
  return frac ? `${head} ${FRAC_SUFFIX[frac]}` : head;
}
