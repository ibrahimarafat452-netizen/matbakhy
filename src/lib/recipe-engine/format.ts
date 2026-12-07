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
/** The only fractions the app ever says, and the closest one a scaled amount lands on: a cook measures in
 *  ثمن / ربع / تلت / نص / تلتين / تلات ارباع, never in 0.13 of a cup. */
const FRACTIONS: Array<[number, string, string]> = [
  [0.125, 'ثمن', 'وتْمن'],
  [0.25, 'ربع', 'وربع'],
  [1 / 3, 'تلت', 'وتلت'],
  [0.5, 'نص', 'ونص'],
  [2 / 3, 'تلتين', 'وتلتين'],
  [0.75, 'تلات ارباع', 'وتلات ارباع'],
];
const EPS = 1e-9;

function nearestFraction(rest: number): [number, string, string] | null {
  let best: [number, string, string] | null = null;
  let bestGap = Infinity;
  for (const f of FRACTIONS) { const gap = Math.abs(rest - f[0]); if (gap < bestGap) { bestGap = gap; best = f; } }
  return best;
}

/** A whole plus the nearest measurable fraction; null when the amount is not near one (then the caller rounds). */
function split(q: number): { whole: number; frac: number; word: string; suffix: string } | null {
  const whole = Math.floor(q + EPS);
  const rest = q - whole;
  if (rest < 1e-6) return { whole, frac: 0, word: '', suffix: '' };
  const f = nearestFraction(rest);
  if (!f) return null;
  if (f[0] >= 0.95) return { whole: whole + 1, frac: 0, word: '', suffix: '' };
  return { whole, frac: f[0], word: f[1], suffix: f[2] };
}
const numWord = (n: number) => (n >= 0 && n <= 10 ? WORDS[n]! : String(n));

/** "to taste" text for items with no numeric quantity. */
export const TO_TASTE = 'حسب الذوق';

/** Kitchen units: a scaled cup under a quarter becomes spoons, a spoon under a quarter becomes teaspoons, grams and
 *  millilitres round to steps a scale can show. Nothing here ever shows a raw decimal. */
function kitchen(q: number, unit: Unit | null): { q: number; unit: Unit | null } {
  let v = q;
  let u = unit;
  if (u === 'cup' && v < 0.25) { v *= 16; u = 'tbsp'; }
  if (u === 'tbsp' && v < 0.25) { v *= 3; u = 'tsp'; }
  if (u === 'tsp' && v < 0.25) v = 0.25;
  if (u === 'tbsp' || u === 'tsp') v = v >= 1 ? Math.round(v * 4) / 4 : Math.max(0.25, Math.round(v * 4) / 4);
  if (u === 'g' || u === 'ml') v = v < 10 ? Math.round(v) : v < 100 ? Math.round(v / 5) * 5 : v < 500 ? Math.round(v / 10) * 10 : Math.round(v / 25) * 25;
  if (u === 'kg' || u === 'l') v = Math.round(v * 100) / 100;
  // Ibrahim via main 2026-12-07: a counted thing comes in ربع / نص / تلات ارباع / واحد صحيح, rounded UP so a cook is never
  // short. No «ثمن فرخة» and no 0.33 of a piece. Measured units keep their own snapping above.
  if (!u || u === 'none' || u === 'piece') v = Math.max(0.25, Math.ceil(v * 4 - 1e-9) / 4);
  return { q: v, unit: u };
}

export function formatQuantity(q: number | null, unit: Unit | null): string {
  if (q === null || q <= 0) return TO_TASTE;
  const k = kitchen(q, unit);
  q = k.q; unit = k.unit;
  const s = split(q);
  if (!s) return `${Math.round(q * 100) / 100}${unit && unit !== 'none' && NOUNS[unit] ? ' ' + NOUNS[unit]!.one : ''}`; // far from any fraction: plain number
  const { whole, frac, word, suffix } = s;
  // bare counts (piece / none): spoken words, e.g. "واحد ونص", "اتنين ونص", "نص"
  if (!unit || unit === 'none' || unit === 'piece') {
    if (whole === 0) return word;
    return numWord(whole) + (frac ? ' ' + suffix : '');
  }
  const n = NOUNS[unit]!;
  const adj = (k2: 'one' | 'two' | 'few') => (n.adj ? ' ' + n.adj[k2] : '');
  const measure = unit === 'g' || unit === 'ml' || unit === 'kg' || unit === 'l';
  if (whole === 0) return `${word} ${n.one}${adj('one')}`; // نص ملعقة كبيرة
  let head: string;
  if (whole === 1) head = `${n.one}${adj('one')}`;
  else if (measure) head = `${whole} ${n.one}`;
  else if (whole === 2) head = `${n.two}${adj('two')}`;
  else if (whole <= 10) head = `${whole} ${n.few}${adj('few')}`;
  else head = `${whole} ${n.many}${adj('few')}`;
  return frac ? `${head} ${suffix}` : head;
}
