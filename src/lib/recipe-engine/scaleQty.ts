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
  if (!u) return `${num}${tail ? ` ${tail}` : ''}`;
  const isInt = Number.isInteger(value);
  if (isInt && value === 2) return `${u[1]}${body ? ` ${body}` : ''}`;
  const form = isInt && value >= 3 && value <= 10 ? u[2] : u[0];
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
const COUNTABLE = new Set(['فص', 'فصوص', 'حبة', 'حبات', 'بصلة', 'بصلات', 'بيضة', 'بيضات', 'طماطمة', 'طماطمات', 'فلفلة', 'فلفلات', 'قطعة', 'قطع', 'عود', 'أعواد', 'علبة', 'علب', 'شريحة', 'شرايح', 'مكعب', 'مكعبات', 'حزمة', 'حزم']);
/** sensible kitchen rounding: whole pieces for countables; quarters (1.5, 0.25 as "ربع") for spoons and cups; grams/ml in steps of 10/25/50 */
function nice(n: number, unitHint: string): string {
  const u0 = unitHint.split(/\s+/)[0] ?? '';
  if (WEIGHT.test(unitHint) && !/^(كيلو|لتر)/.test(unitHint)) {
    const step = n < 100 ? 10 : n < 500 ? 25 : 50;
    return String(Math.max(step, Math.round(n / step) * step));
  }
  if (COUNTABLE.has(u0)) {
    if (n < 0.75) return 'نص';
    return String(Math.max(1, Math.round(n)));
  }
  if (n < 1) { const q = Math.max(0.25, Math.round(n * 4) / 4); return fmtWord(q) ?? String(q); }
  if (n < 10) {
    const q = Math.round(n * 4) / 4;
    const whole = Math.floor(q); const frac = q - whole;
    if (frac === 0) return String(whole);
    return String(q);
  }
  return String(Math.round(n));
}

export function scaleIngredientText(text: string, factor: number): string {
  if (!(factor > 0) || Math.abs(factor - 1) < 1e-9) return text;
  const t = toLatin(text.trim());
  // dual unit: "معلقتين ملح"
  const first = t.split(/\s+/)[0] ?? '';
  const rest = t.slice(first.length).trim();
  if (DUAL[first]) { const v = 2 * factor; return withUnit(nice(v, rest), v, DUAL[first]!, `${DUAL[first]} ${rest}`.trim()); }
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
