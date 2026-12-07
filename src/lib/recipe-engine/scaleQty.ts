import { pieceStep } from './format';
/** Scales the quantity written at the start of a library ingredient line ("2 كوب أرز", "ربع كوب زيت", "4-5 فصوص ثوم", "معلقتين ملح").
 *  Library dishes carry quantities inside the ingredient text (quantity/unit fields are null), so scaling works on the text.
 *  Lines without a recognizable leading quantity ("ملح", "رشة فلفل", "بصلة") stay exactly as written: never guess. */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toLatin = (s: string): string => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace('٫', '.');
const WORD: Record<string, number> = { ربع: 0.25, نص: 0.5, نصف: 0.5, تلت: 1 / 3, ثلث: 1 / 3 };
/** dual forms ("معلقتين") are the number 2 plus the singular unit */
const DUAL: Record<string, string> = { معلقتين: 'معلقة', كوبين: 'كوب', فصين: 'فص', ملعقتين: 'ملعقة', حبتين: 'حبة', بيضتين: 'بيضة', علبتين: 'علبة', حزمتين: 'حزمة', عودين: 'عود', فلفلتين: 'فلفلة', بصلتين: 'بصلة', مكعبين: 'مكعب' };
/** unit forms: [singular, dual, plural 3-10]; 11+ and fractions take the singular, 2 takes the dual (no digit), 1 the singular */
const UNITS: Array<[string, string, string]> = [
  ['فص', 'فصين', 'فصوص'], ['كوب', 'كوبين', 'أكواب'], ['معلقة', 'معلقتين', 'معالق'], ['ملعقة', 'ملعقتين', 'ملاعق'], ['حبة', 'حبتين', 'حبات'],
  ['علبة', 'علبتين', 'علب'], ['حزمة', 'حزمتين', 'حزم'], ['عود', 'عودين', 'أعواد'], ['مكعب', 'مكعبين', 'مكعبات'], ['فلفلة', 'فلفلتين', 'فلفلات'],
  ['بصلة', 'بصلتين', 'بصلات'], ['بيضة', 'بيضتين', 'بيضات'], ['طماطمة', 'طماطمتين', 'طماطمات'], ['قطعة', 'قطعتين', 'قطع'], ['شريحة', 'شريحتين', 'شرايح'],
];
const UNIT_OF = new Map<string, [string, string, string]>(UNITS.flatMap((u) => u.map((f) => [f, u] as [string, [string, string, string]])));
/** the written quantity + unit word, agreed with the number (Arabic counted-noun rule) */
function withUnit(num: string, value: number, unit: string, tail: string): string {
  const u = UNIT_OF.get(unit);
  const body = tail.slice(unit.length).trim();
  // «كيلو ونص» and «لتر ونص» read better than «١ ونص كيلو»: with one whole, the unit goes first
  if (!u && /^(كيلو|لتر|كوباية|كوبايات)$/.test(unit) && !Number.isInteger(value) && Math.floor(value + 1e-9) === 1) {
    const w0 = fmtWord(value - 1);
    if (w0) return `${unit} و${w0}${body ? ` ${body}` : ''}`;
  }
  if (!u) return `${num}${tail ? ` ${tail}` : ''}`;
  const isInt = Number.isInteger(value);
  if (isInt && value === 2) return `${u[1]}${body ? ` ${body}` : ''}`;
  const form = isInt && value >= 3 && value <= 10 ? u[2] : u[0];
  // «كوب ونص» reads better than «١ ونص كوب»: with one whole, the unit goes first
  const whole = Math.floor(value + 1e-9);
  const rest = value - whole;
  const w = !isInt && whole === 1 ? fmtWord(rest) : null;
  if (w) return `${u[0]} و${w}${body ? ` ${body}` : ''}`;
  return `${num} ${form}${body ? ` ${body}` : ''}`;
}
const WEIGHT = /^(جرام|جم|غرام|كيلو|مل|لتر)/;

const fmtWord = (n: number): string | null => {
  const near = (a: number) => Math.abs(n - a) < 0.04;
  if (near(0.25)) return 'ربع';
  if (near(0.5)) return 'نص';
  if (near(1 / 3)) return 'تلت';
  if (near(0.75)) return 'تلات أرباع';
  return null;
};
const AR = '٠١٢٣٤٥٦٧٨٩';
/** words that count a thing by the piece, so the ingredient's own kind decides how finely it may be cut */
const PIECE_WORDS = new Set(['فص', 'فصوص', 'حبة', 'حبات', 'بصلة', 'بصلات', 'بيضة', 'بيضات', 'طماطمة', 'طماطمات', 'فلفلة', 'فلفلات', 'قطعة', 'قطع', 'عود', 'أعواد', 'علبة', 'علب', 'شريحة', 'شرايح', 'مكعب', 'مكعبات', 'حزمة', 'حزم']);
const pieceStepOf = (hint: string): number => {
  const w0 = hint.split(/\s+/)[0] ?? '';
  return w0 && PIECE_WORDS.has(w0) ? pieceStep(hint) : QUARTER;
};
/** every number a cook reads is Arabic-Indic */
const arDigits = (s: string): string => s.replace(/[0-9]/g, (d) => AR[+d]!);
/** Round UP to a kitchen step: never below the exact amount, so nobody is left with less than the recipe's own share
 *  (Ibrahim via main 2026-12-07). */
const up = (v: number, step: number): number => Math.ceil(v / step - 1e-9) * step;
const QUARTER = 0.25;
/** a snapped amount as the cook reads it: Arabic-Indic digits and the fraction in words («١ وربع», «نص», «٢») */
function show(n: number): string {
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  if (rest < 1e-6) return arDigits(String(whole));
  const w = fmtWord(rest) ?? arDigits(String(Math.round(rest * 100) / 100));
  return whole === 0 ? w : `${arDigits(String(whole))} و${w}`;
}
/** sensible kitchen rounding, always up: quarters and halves for spoons, cups and counted things; grams/ml in steps a
 *  scale can show (5 under 100, 10 under 500, 25 above); kilos and litres in quarters. */
function nice(n: number, unitHint: string): string {
  if (WEIGHT.test(unitHint) && !/^(كيلو|لتر)/.test(unitHint)) {
    const step = n < 100 ? 5 : n < 500 ? 10 : 25;
    return arDigits(String(Math.max(step, up(n, step))));
  }
  const step = pieceStepOf(unitHint);
  return show(Math.max(step, up(n, step)));
}

export function scaleIngredientText(text: string, factor: number): string {
  if (!(factor > 0) || Math.abs(factor - 1) < 1e-9) return text;
  const t = toLatin(text.trim());
  // dual unit: "معلقتين ملح"
  const first = t.split(/\s+/)[0] ?? '';
  const rest = t.slice(first.length).trim();
  if (DUAL[first]) { const v = 2 * factor; return withUnit(nice(v, `${DUAL[first]} ${rest}`.trim()), v, DUAL[first]!, `${DUAL[first]} ${rest}`.trim()); }
  // "نص كوب" / "ربع كوب": fraction word then unit
  if (WORD[first] !== undefined) { const v = WORD[first]! * factor; return withUnit(nice(v, rest), v, rest.split(/\s+/)[0] ?? '', rest); }
  // ranges "4-5 فصوص", numbers "1.5 كيلو", "2 كوب"
  const m = /^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*(.*)$/.exec(t);
  if (!m) {
    // a bare countable ("بصلة", "بيضة كبيرة") is one of it
    const u0 = UNIT_OF.get(first);
    if (u0 && u0[0] === first && ['بصلة', 'بيضة', 'حبة', 'طماطمة', 'فلفلة', 'قطعة'].includes(first)) { const v = factor; return withUnit(nice(v, rest), v, first, t); }
    return text;
  }
  const a = parseFloat(m[1]!); const b = m[2] ? parseFloat(m[2]) : null; const tail = m[3] ?? '';
  const unit = tail.split(/\s+/)[0] ?? '';
  const hi = (b ?? a) * factor;
  const out = b === null ? nice(a * factor, unit) : `${nice(a * factor, unit)}-${nice(b * factor, unit)}`;
  const shown = parseFloat(nice(hi, unit).replace(',', '.'));
  return withUnit(out, Number.isNaN(shown) || /[^\d.]/.test(nice(hi, unit)) ? hi : shown, unit, tail);
}

/** Quantities written inside a step ("4 معالق من الزيت", "نص كوب مية", "معلقتين دقيق"): only a number/fraction word followed by a known
 *  measuring word is scaled. Times ("دقيقتين", "ساعة"), temperatures and "صباعين" stay as written. */
const MEASURE_WORDS = [...new Set([...UNITS.flat(), 'جرام', 'جم', 'غرام', 'كيلو', 'مل', 'لتر', 'كوباية', 'كوبايات'])].sort((a, b) => b.length - a.length);
const M = MEASURE_WORDS.join('|');
const STEP_NUM = new RegExp(`(^|[\\s(،,])((?:[0-9٠-٩]+(?:[.٫][0-9٠-٩]+)?(?:\\s*-\\s*[0-9٠-٩]+(?:[.٫][0-9٠-٩]+)?)?|ربع|نص|نصف|تلت|ثلث)\\s+(?:${M}))(?![\\u0621-\\u064A])`, 'g');
const STEP_DUAL = new RegExp(`(^|[\\s(،,])(${Object.keys(DUAL).join('|')})(?![\\u0621-\\u064A])`, 'g');
export function scaleStepText(text: string, factor: number): string {
  if (!(factor > 0) || Math.abs(factor - 1) < 1e-9) return text;
  return text
    .replace(STEP_NUM, (_m, pre: string, frag: string) => pre + scaleIngredientText(frag, factor))
    .replace(STEP_DUAL, (_m, pre: string, frag: string) => pre + scaleIngredientText(frag, factor));
}
