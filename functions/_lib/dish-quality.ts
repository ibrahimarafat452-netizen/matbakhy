// Quality gate for a dish generated from a typed name (QA 3 B2, 2026-12-04: «ممبار محشي» came back with a riddle for a
// description, «مربى طماطم» as an ingredient and no stuffing step). A recipe that fails is rejected like any invalid one:
// one retry with the reason code, then the next provider, then an honest failure. Codes only, never model text.
import type { Recipe } from './engine';

const norm = (s: string): string => s.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

/** A word in the dish name that obliges the steps to show a technique. */
const TECHNIQUES: { name: RegExp; steps: RegExp; code: string }[] = [
  { name: /محشي|محشو|ممبار|كرنب|ورق عنب|ورق\s*(العنب|كرنب)|دولمه/, steps: /حش|لف|املا|ملا|عبي|عب[او]/, code: 'NO_STUFFING_STEP' },
  { name: /بشاميل/, steps: /بشاميل|صوص ابيض|صلصه بيضا|ردة? (الصلصه|الصوص)|دقيق.*(لبن|حليب)|لبن.*دقيق|حليب.*دقيق|زبده.*دقيق/, code: 'NO_BECHAMEL_STEP' },
  { name: /مشوي|شوي|مشويه|كباب|كفته/, steps: /شوي|شو[يى]|اشو|جريل|فرن|فحم|تحمير/, code: 'NO_GRILL_STEP' },
  { name: /مقلي|مقليه|بانيه|مسقعه/, steps: /قل[يى]|حمر|سخن الزيت|زيت (ساخن|سخن)/, code: 'NO_FRY_STEP' },
];
/** Ingredient names that are not Egyptian kitchen terms for what they stand in for. */
const BAD_INGREDIENTS = /مربي طماطم|معجون مربي|طماطم مربي|مربى طماطم/;

/** Method checklists for the classics people ask for: the steps must carry the real method, and a known wrong method is rejected.
 *  A name match only; a dish outside this list is judged by the generic rules above. */
const METHODS: { name: RegExp; must: RegExp[]; mustNot?: { re: RegExp; code: string }[]; code: string }[] = [
  { name: /بشاميل/, code: 'BAD_BECHAMEL_METHOD',
    must: [/دقيق/, /زبد|سمن/, /لبن|حليب/, /فرن/],
    mustNot: [{ re: /نشا/, code: 'BECHAMEL_WITH_STARCH' }] },
  { name: /ممبار/, code: 'BAD_MUMBAR_METHOD', must: [/حش/, /غسل|اغسل|نضف|تنضيف|نظف|ليمون|خل/],
    mustNot: [{ re: /(قشر|قشّر)\s*(ال)?ممبار/, code: 'MUMBAR_PEELED_LIKE_VEG' }, { re: /ممبار.{0,12}(طرفين|رقيق)/, code: 'MUMBAR_CUT_LIKE_VEG' }] },
  { name: /محشي/, code: 'BAD_STUFFED_METHOD', must: [/حش|لف|ملا|املا/] },
  { name: /مكرونه? ?(بال)?(فرن|بشاميل)/, code: 'BAD_BAKED_PASTA_METHOD', must: [/فرن/] },
];
/** Phrases and words that are not Egyptian kitchen talk (QA 3 2026-12-04). Hard reject, never shown. */
const BAD_PHRASES = /دهن الفرن|مجمره|مجمّره|سوف |يجب ان|لكي |حيث ان|قم ب/;
const MSA_THEN = /(^|\s)ثم(\s|$)/;
const DANGLING_END = /،\s*(سيب|سيبه|سيبها|حط|حطه|قلب|اتركه|اتركها)\s*[.،]?\s*$/;

/** Language polish for any AI output: Arabic only, Egyptian register, no cut-off steps, a plain description. */
export function languageCodes(r: Recipe): string[] {
  const codes: string[] = [];
  const texts = [r.name, r.description ?? '', ...(r.ingredients ?? []).map((i) => i.name), ...(r.steps ?? []).map((s) => s.instruction)];
  if (texts.some((t) => /[A-Za-z]{2,}/.test(t))) codes.push('LATIN_WORD');
  if (texts.some((t) => BAD_PHRASES.test(norm(t)))) codes.push('NOT_EGYPTIAN');
  if ((r.steps ?? []).some((s) => MSA_THEN.test(s.instruction.replace(/[\u064B-\u0652]/g, '')))) codes.push('MSA_THEN');
  if ((r.steps ?? []).some((s) => DANGLING_END.test(s.instruction.trim()))) codes.push('DANGLING_PHRASE');
  if (/[\u064B-\u0652]/.test(r.description ?? '')) codes.push('DIACRITICS_IN_DESCRIPTION');
  return codes;
}

export function dishQualityCodes(r: Recipe, requestedDish: string): string[] {
  const codes: string[] = [];
  const wantAll = norm(`${requestedDish} ${r.name}`);
  const stepsAll = norm((r.steps ?? []).map((s) => s.instruction).join(' ') + ' ' + (r.ingredients ?? []).map((i) => i.name).join(' '));
  for (const m of METHODS) {
    if (!m.name.test(wantAll)) continue;
    if (!m.must.every((re) => re.test(stepsAll))) codes.push(m.code);
    for (const n of m.mustNot ?? []) if (n.re.test(stepsAll)) codes.push(n.code);
  }
  codes.push(...languageCodes(r));
  const want = norm(`${requestedDish} ${r.name}`);
  const stepsText = norm((r.steps ?? []).map((s) => s.instruction).join(' '));
  for (const t of TECHNIQUES) if (t.name.test(want) && !t.steps.test(stepsText)) codes.push(t.code);
  if ((r.ingredients ?? []).some((i) => BAD_INGREDIENTS.test(norm(i.name)))) codes.push('BAD_INGREDIENT_NAME');
  const d = norm(r.description ?? '').trim();
  const words = d.split(/\s+/).filter(Boolean);
  // a riddle: «X من X», a word repeated back to back, or a description that is not a sentence at all
  if (/(\S{3,})\s+من\s+(ال)?\1/.test(d) || words.some((w, i) => i > 0 && w.length > 2 && w === words[i - 1])) codes.push('RIDDLE_DESCRIPTION');
  if (d.length > 0 && (words.length < 3 || d.length > 220)) codes.push('BAD_DESCRIPTION');
  return codes;
}
