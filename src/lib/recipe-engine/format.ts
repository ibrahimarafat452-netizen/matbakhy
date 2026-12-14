// Arabic (Egyptian) quantity formatter. Ibrahim via main 2026-12-07: digits are Arabic-Indic (٠١٢٣) and fractions are
// spoken words, and every rounding goes UP so a cook is never short of what the recipe's own share would give them.
import type { Unit } from './schema';
import { fuzzyMatchCatalog, matchCatalog } from '../ingredients/taxonomy';
import { normalizeText } from '../ingredients/normalize';
import { countGender } from '../ingredients/gender';

const WORDS = ['صفر', 'واحد', 'اتنين', 'تلاتة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'تمانية', 'تسعة', 'عشرة'];
/** the same numbers for a feminine counted noun: «واحدة فرخة», «اتنتين بصلة», «تلات ورقات», «أربع بيضات». Above ten a
 *  counted noun takes one form, and that is the plain number the caller writes. */
const WORDS_F = ['صفر', 'واحدة', 'اتنتين', 'تلات', 'أربع', 'خمس', 'ست', 'سبع', 'تمان', 'تسع', 'عشر'];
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
const numWord = (n: number, g: 'm' | 'f' | null) => {
  if (n < 0 || n > 10) return String(n);
  if (g === 'f') return WORDS_F[n]!;
  return g === 'm' ? WORDS[n]! : String(n); // no known gender: the plain number, never a masculine guess
};

/** "to taste" text for items with no numeric quantity. */
export const TO_TASTE = 'حسب الذوق';

/** Kitchen units: a scaled cup under a quarter becomes spoons, a spoon under a quarter becomes teaspoons, grams and
 *  millilitres round to steps a scale can show. Nothing here ever shows a raw decimal. */
/** Round UP to a kitchen step: never below the exact amount, because anything less leaves each person with less than
 *  the recipe's own share (Ibrahim via main 2026-12-07). */
const up = (v: number, step: number): number => Math.ceil(v / step - 1e-9) * step;
const QUARTER = 0.25;
/** a tenth of a kilo or a litre: 100 g / 100 ml (Ibrahim via main 2026-12-08) */
const HECTO = 0.1;
/** is this remainder exactly one of the fractions the app says out loud? */
const onFractionGrid = (rest: number): boolean => FRACTIONS.some(([v]) => Math.abs(rest - v) < 1e-6);

/** How finely a thing counted by the piece may be cut (Ibrahim via main 2026-12-07): vegetables and fruit are bought and
 *  counted in halves - «ربع بصلة» is not a quantity anyone buys - eggs are whole, and a bird or a cut of meat may be a
 *  quarter, because «ربع فرخة» makes sense and «ثمن» does not. Anything the catalog cannot place keeps the quarter. */
const FRUITS = ['ليمون', 'برتقان', 'تفاح', 'موز', 'مانجا', 'فراوله', 'عنب', 'جوافه', 'بطيخ', 'خوخ', 'مشمش', 'رمان', 'تين', 'بلح', 'كمثري', 'اناناس', 'كيوي'];
export function pieceStep(name?: string | null): number {
  if (!name) return QUARTER;
  const flat = normalizeText(name);
  if (FRUITS.some((f) => flat.includes(f))) return 0.5; // fruit is bought and counted in halves like vegetables
  const hit = matchCatalog(name) ?? fuzzyMatchCatalog(name);
  if (!hit) return QUARTER;
  if (hit.id === 'eggs') return 1;
  return hit.category === 'vegetables' ? 0.5 : QUARTER;
}

function kitchen(q: number, unit: Unit | null, name?: string | null): { q: number; unit: Unit | null } {
  let v = q;
  let u = unit;
  if (u === 'cup' && v < QUARTER) { v *= 16; u = 'tbsp'; }
  if (u === 'tbsp' && v < QUARTER) { v *= 3; u = 'tsp'; }
  // a spoon or a cup is measured in quarters and halves - «كوباية وتلت» and «0.13 كوباية» are gone
  if (u === 'tbsp' || u === 'tsp' || u === 'cup') v = Math.max(QUARTER, up(v, QUARTER));
  if (u === 'g' || u === 'ml') v = v < 10 ? Math.ceil(v) : v < 100 ? up(v, 5) : v < 500 ? up(v, 10) : up(v, 25);
  // Ibrahim via main 2026-12-08 (12:54am): a kilo or a litre rounds to 100 g / 100 ml, not to a quarter - «كيلو وربع»
  // for 1.05 kg was a 250 g jump. Still up, never below the exact amount.
  if (u === 'kg' || u === 'l') v = Math.max(HECTO, up(v, HECTO));
  // a counted thing is cut as finely as its own kind allows: no «ثمن فرخة» and no 0.33 of a piece
  if (!u || u === 'none' || u === 'piece') { const step = pieceStep(name); v = Math.max(step, up(v, step)); }
  return { q: v, unit: u };
}

/** Ibrahim via main 2026-12-14 (point 11): every number a cook reads is a Latin digit with a Latin decimal point.
 *  Arabic-Indic ٥ is a closed circle and reads as a zero, which turned «50 دقيقة» into «٠ دقيقة». Input parsing still
 *  accepts Arabic-Indic digits; only what we print changed. */
const arDigits = (s: string): string => s;

/** `name` is the ingredient the amount belongs to: it decides how finely a counted thing may be cut, and which gender
 *  the numeral has to agree with (Ibrahim via main 2026-12-08). */
export function formatQuantity(q: number | null, unit: Unit | null, name?: string | null): string {
  if (q === null || q <= 0) return TO_TASTE;
  return arDigits(formatQuantityWords(q, unit, name));
}

function formatQuantityWords(q: number, unit: Unit | null, name?: string | null): string {
  const k = kitchen(q, unit, name);
  q = k.q; unit = k.unit;
  // a kilo or a litre is on the 100 g grid now, so most amounts are not on the spoken-fraction grid at all. An amount
  // that lands exactly on a fraction a cook says out loud keeps its words at every size («نص كيلو», «كيلو ونص»); anything
  // else under one kilo reads in grams («٩٠٠ جرام») and anything else above one reads as a plain number («١٫٤ كيلو»),
  // never a fraction word standing in for a different weight.
  if ((unit === 'kg' || unit === 'l') && q < 1 - EPS && !onFractionGrid(q)) { q = Math.round(q * 1000); unit = unit === 'kg' ? 'g' : 'ml'; }
  const s = split(q);
  const rest = q - Math.floor(q + EPS);
  if (!s || ((unit === 'kg' || unit === 'l') && rest > 1e-6 && !onFractionGrid(rest)))
    return `${Math.round(q * 100) / 100}${unit && unit !== 'none' && NOUNS[unit] ? ' ' + NOUNS[unit]!.one : ''}`; // far from any fraction: plain number
  const { whole, frac, word, suffix } = s;
  // bare counts (piece / none): spoken words, e.g. "واحد ونص", "اتنين ونص", "نص" - or, in a column beside the name,
  // the plain number the amount actually is: «١٫٧٥», «٥٫٥», «٢»
  if (!unit || unit === 'none' || unit === 'piece') {
    // a bare fraction («نص»، «ربع») agrees with nothing, so it stays a word
    if (whole === 0) return word;
    // a noun whose gender nobody wrote down: the plain number, which never guesses the masculine
    const g = countGender(name);
    if (!g) return String(Math.round(q * 100) / 100);
    return numWord(whole, g) + (frac ? ' ' + suffix : '');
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
