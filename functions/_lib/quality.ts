// Extra post-generation checks used ONLY with the compact prompt (weaker, terser output). Pure; returns reason codes, empty = fine.
// Source: designer's rejection of compact v1 (null durations, broken names/steps/tips, generic dishType, durations vs total, feminine wording).
import type { Recipe } from '../../src/contract/schema';

const DANGLING = new Set(['بال', 'ب', 'و', 'في', 'مع', 'من', 'على', 'ال', 'بـ']);
const TYPE_KEYWORDS: Array<[RegExp, string]> = [
  [/محشي|حشو/, 'stuffed'], [/شوربة|شربة/, 'soup'], [/مكرونة|معكرونة|بشاميل/, 'pasta'], [/^رز |^أرز |كشري/, 'rice'],
  [/طاجن|ملوخية|بامية|يخني|ورك|فخذ/, 'stew'], [/مشوي|مشوية|كفتة|كباب|شواء/, 'grill'], [/مقلي|مقلية|طعمية|تقلية/, 'fried'],
  [/سلطة/, 'salad'], [/بيض|شكشوكة|أومليت|عجة|اومليت/, 'eggs'], [/سمك|جمبري|صيادية/, 'fish'], [/سندوتش|ساندوتش|حواوشي/, 'sandwich'],
  [/بسبوسة|كنافة|مهلبية|حلو|كيك/, 'dessert'], [/فول|عدس|لوبيا|فاصوليا|حمص/, 'legumes'],
];
const STRONG_TYPE: Array<[RegExp, string]> = [[/محشي|محشية/, 'stuffed'], [/شوربة/, 'soup'], [/سلطة/, 'salad'], [/سندوتش|ساندوتش/, 'sandwich'], [/شكشوكة|أومليت|اومليت|عجة/, 'eggs'], [/مكرونة|بشاميل/, 'pasta']];
const FEMININE = /(^|\s)(اتأكدي|تأكدي|سيبي|ضيفي|حطي|اخلطي|قطعي|قشري|استني|اطبخي|شوحي|نقعي|سخني|زوّدي|زودي)(\s|$|[.،!؟])/;
const LATIN = /[A-Za-z]{2,}/;

function brokenText(s: string, minLen: number, isName = false): boolean {
  const t = s.trim();
  if (t.length < minLen) return true;
  if (LATIN.test(t)) return true;
  const w = t.split(/\s+/);
  for (let i = 1; i < w.length; i++) if (w[i] === w[i - 1] && w[i]!.length > 1) return true; // doubled word
  if (w.some((x) => x === 'بال' || x === 'بـ') || (isName && DANGLING.has(w[0]!))) return true;
  const last = w[w.length - 1]!.replace(/[.،!؟:]+$/, '');
  return DANGLING.has(last);
}

export function compactQualityCodes(r: Pick<Recipe, 'name' | 'dishType' | 'steps' | 'tips' | 'totalTimeMinutes' | 'description'>): string[] {
  const codes: string[] = [];
  if (r.steps.some((s) => typeof s.durationMinutes !== 'number' || !Number.isFinite(s.durationMinutes) || s.durationMinutes < 0)) codes.push('STEP_DURATION_MISSING');
  else {
    const sum = r.steps.reduce((a, s) => a + (s.durationMinutes ?? 0), 0);
    if (r.totalTimeMinutes > 0 && (sum > r.totalTimeMinutes * 1.3 + 2 || sum < r.totalTimeMinutes * 0.4)) codes.push('STEP_DURATION_VS_TOTAL');
  }
  if (brokenText(r.name, 3, true) || r.name.split(/\s+/).length > 9) codes.push('NAME_BROKEN');
  if (r.dishType === 'generic' && TYPE_KEYWORDS.some(([re]) => re.test(r.name))) codes.push('DISHTYPE_GENERIC');
  else if (STRONG_TYPE.some(([re, t]) => re.test(r.name) && r.dishType !== t)) codes.push('DISHTYPE_MISMATCH');
  if (r.steps.some((s) => brokenText(s.instruction, 8))) codes.push('STEP_BROKEN');
  if (r.tips.some((t) => brokenText(t, 10))) codes.push('TIP_BROKEN');
  if (brokenText(r.description, 8)) codes.push('DESCRIPTION_BROKEN');
  if ([...r.steps.map((s) => s.instruction), ...r.tips, r.description].some((t) => FEMININE.test(t))) codes.push('FEMININE_WORDING');
  return codes;
}

// ---- Content checks (name vs ingredients, duplicates). Used for the weakest providers (env QUALITY_SCREEN) and with compact. ----
const norm = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
// A word in the dish name that promises an ingredient: the ingredients must contain at least one of the alternatives.
const NAME_PROMISES: Array<[string, string[]]> = [
  ['جبنه', ['جبنه', 'جبن']], ['بيض', ['بيض']], ['بطاطس', ['بطاطس']], ['طماطم', ['طماطم', 'صلصه']], ['فراخ', ['فراخ', 'دجاج']],
  ['لحمه', ['لحمه', 'لحم', 'كفته']], ['كوسه', ['كوسه']], ['باذنجان', ['باذنجان']], ['سمك', ['سمك', 'فيليه']], ['جمبري', ['جمبري']], ['عدس', ['عدس']],
  ['فول', ['فول']], ['ثوم', ['ثوم']], ['بصل', ['بصل']], ['ليمون', ['ليمون']], ['تونه', ['تونه']], ['شعريه', ['شعريه']], ['مكرونه', ['مكرونه', 'معكرونه']],
  ['ارز', ['رز', 'ارز']], ['رز', ['رز', 'ارز']], ['بسله', ['بسله']], ['جزر', ['جزر']], ['سبانخ', ['سبانخ']], ['ملوخيه', ['ملوخيه']], ['بامي', ['بامي']],
];
// Dish names that imply a structure: [name word, required ingredient alternatives (all groups must be present)].
const NAME_STRUCTURE: Array<[string, string[][]]> = [
  ['فته', [['عيش', 'خبز', 'رز', 'ارز']]],
  ['بشاميل', [['دقيق', 'نشا'], ['لبن']]],
  ['وايت صوص', [['دقيق', 'نشا'], ['لبن']]],
  ['محشي', [['رز', 'ارز', 'لحمه', 'فريك']]],
  ['كشري', [['عدس'], ['مكرونه', 'رز', 'ارز']]],
  ['شوربه', [['ماء', 'ميه', 'مرق', 'مرقه', 'ماي']]],
];
export function contentMismatchCodes(r: Pick<Recipe, 'name' | 'ingredients'>): string[] {
  const codes: string[] = [];
  const names = r.ingredients.map((i) => norm(i.name));
  const has = (alts: string[]) => names.some((n) => alts.some((a) => n.includes(a)));
  const nm = norm(r.name);
  const bare = nm.split(/\s+/).map((w) => w.replace(/^و(?=..)/, '').replace(/^ال/, ''));
  if (bare.length >= 2 && bare.every((w) => NAME_PROMISES.some(([p]) => w === p))) codes.push('NAME_IS_INGREDIENT_LIST');
  const seen = new Set<string>();
  for (const n of names) { if (seen.has(n)) { codes.push('DUPLICATE_INGREDIENT'); break; } seen.add(n); }
  const words = nm.split(/\s+/).map((w) => w.replace(/^(بال|وال|ب|و)/, '').replace(/ال/, ''));
  for (const [word, alts] of NAME_PROMISES) {
    if (words.some((w) => w === word || w.startsWith(word)) && !has(alts)) { codes.push('NAME_INGREDIENT_MISSING'); break; }
  }
  for (const [key, groups] of NAME_STRUCTURE) {
    if (nm.includes(key) && !groups.every((g) => has(g))) { codes.push('NAME_STRUCTURE_MISMATCH'); break; }
  }
  return codes;
}

// ---- Light QA (designer's list). Heuristics only: they cannot catch tool/pan contradictions across steps (tray, then pot), wrong dialect, or odd technique. ----
const FOODS: Array<[string, string[]]> = [
  ['بطاطس', ['بطاطس']], ['طماطم', ['طماطم', 'صلصه']], ['بصل', ['بصل']], ['ثوم', ['ثوم']], ['جبنه', ['جبنه', 'جبن']], ['بيض', ['بيض']], ['لبن', ['لبن', 'حليب']],
  ['فراخ', ['فراخ', 'دجاج']], ['لحمه', ['لحمه', 'لحم']], ['سمك', ['سمك']], ['كوسه', ['كوسه']], ['باذنجان', ['باذنجان']], ['جزر', ['جزر']], ['بسله', ['بسله']],
  ['فلفل', ['فلفل']], ['ليمون', ['ليمون']], ['بقدونس', ['بقدونس']], ['كزبره', ['كزبره']], ['شبت', ['شبت']], ['نعناع', ['نعناع']], ['زيتون', ['زيتون']], ['عدس', ['عدس']],
  ['ارز', ['رز', 'ارز']], ['مكرونه', ['مكرونه', 'معكرونه']], ['دقيق', ['دقيق']], ['زبده', ['زبده']], ['سمن', ['سمن']], ['خل', ['خل']], ['طحينه', ['طحينه']], ['كمون', ['كمون']],
];
const AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
export function normalizeDigits(s: string): string { return s.replace(AR_DIGITS, (d) => String(d.charCodeAt(0) >= 0x6f0 ? d.charCodeAt(0) - 0x6f0 : d.charCodeAt(0) - 0x660)); } // Persian ۰-۹ and Arabic-Indic ٠-٩ both land on ASCII (reviewer 2026-12-05)
const MANDATORY_VERB = /(?<![\u0621-\u064a])(?:قلي|اقلي|تقلي|يتقلي|سلق|اسلق|حمر|حمّر|شوح|شوّح|اشوي)(?![\u0621-\u064a])/;
const OPTIONAL_PHRASE = /(ممكن تضيف|لو حابب|لو عايز)/;
const GARBLED = /(?:^|\s)(?:يتشوا|تسك|يتسك|تسكّ)(?:\s|$|[.،])/; // only words seen garbled in real samples; a general detector is not possible with heuristics

export function lightQaCodes(r: Pick<Recipe, 'name' | 'ingredients' | 'steps' | 'tips'>): string[] {
  const codes: string[] = [];
  const names = r.ingredients.map((i) => norm(i.name));
  const have = (alts: string[]) => names.some((n) => alts.some((a) => n.includes(a)));
  const stepText = r.steps.map((s) => norm(s.instruction));
  const words = (t: string) => t.split(/[\s،.!؟:()]+/).map((w) => w.replace(/^(بال|وال|لل|ال|وب|ب|و|ل)/, ''));
  for (const t of stepText) {
    const ws = words(t);
    const miss = FOODS.find(([k, alts]) => ws.some((w) => w === k) && !have(alts) && !have([k]));
    if (miss) { codes.push('STEP_UNKNOWN_INGREDIENT'); break; }
  }
  if (r.steps.some((s) => OPTIONAL_PHRASE.test(s.instruction) && MANDATORY_VERB.test(s.instruction))) codes.push('FILLER_ON_MANDATORY_STEP');
  const all = [...r.steps.map((s) => s.instruction), ...r.tips].join(' ');
  if (r.steps.some((s) => /(منقوع|ناشف)/.test(s.instruction) && /(سلق|اسلق|يستوي|ينضج|يتسلق)/.test(s.instruction) && typeof s.durationMinutes === 'number' && s.durationMinutes < 30)) codes.push('UNREALISTIC_TIME');
  const nm = norm(r.name);
  if (/(مكرونه|عدس)/.test(nm) && have(['زيتون', 'بقدونس']) && !/(زيتون|بقدونس)/.test(nm)) codes.push('GARNISH_TEMPLATE');
  if (GARBLED.test(all)) codes.push('GARBLED_WORD');
  return codes;
}
/** One numeral style (western) across all user-visible text of a recipe. */
export function unifyRecipeDigits<T extends { description: string; steps: Array<{ instruction: string }>; tips: string[] }>(r: T): T {
  return { ...r, description: normalizeDigits(r.description), steps: r.steps.map((s) => ({ ...s, instruction: normalizeDigits(s.instruction) })), tips: r.tips.map(normalizeDigits) };
}

// ---- Dish-specific tips (AI path): a tip must fit only this dish. A tip that names none of the recipe's own ingredients
// and carries no dish cue is generic ("قدمه سخن") and is dropped rather than shown. Pure; never invents text. ----
const GENERIC_TIP = /^(?:قدمه|قدميها|قدميه|بالهنا|الف هنا|استمتع|حافظ على الطعم|اضبط الملح|بالهنا والشفا)/;
const TIP_STOP = new Set(['مبشوره', 'مبشور', 'شرائح', 'مفروم', 'مفرومه', 'مقطع', 'مقطعه', 'مفتوح', 'مسلوق', 'مسلوقه', 'طازج', 'طازجه', 'صغير', 'صغيره', 'كبير', 'كبيره', 'بلدي', 'وسط', 'حسب', 'الرغبه']);
const tipTokens = (s: string) => norm(s).split(/[\s،,.!؟:()]+/).filter((w) => w.length >= 3 && !TIP_STOP.has(w));
/** True when the tip names one of the recipe's own ingredients (or the dish name), i.e. it is not interchangeable. */
export function isDishSpecificTip(tip: string, r: { name: string; ingredients: Array<{ name: string }>; steps?: Array<{ instruction: string }> }): boolean {
  if (GENERIC_TIP.test(norm(tip))) return false;
  // Distinctive words from this dish's own steps (a word that appears in only one step is about that step, not boilerplate).
  const stepTokens = (r.steps ?? []).map((s) => new Set(tipTokens(s.instruction).filter((w) => w.length >= 4)));
  const once = new Set<string>();
  const many = new Set<string>();
  for (const set of stepTokens) {
    for (const w of set) {
      if (many.has(w)) continue;
      if (once.has(w)) { once.delete(w); many.add(w); } else once.add(w);
    }
  }
  const pool = new Set([...r.ingredients.flatMap((i) => tipTokens(i.name)), ...tipTokens(r.name), ...once]);
  const words = tipTokens(tip);
  return words.some((w) => [...pool].some((p) => p === w || p.includes(w) || w.includes(p)));
}
/** Drop tips that would fit any dish; keep order. Returns the recipe and how many were dropped. */
export function pruneGenericTips<T extends { name: string; ingredients: Array<{ name: string }>; tips: string[]; steps?: Array<{ instruction: string }> }>(r: T): { recipe: T; dropped: number } {
  const kept = r.tips.filter((t) => isDishSpecificTip(t, r));
  return { recipe: { ...r, tips: kept }, dropped: r.tips.length - kept.length };
}
