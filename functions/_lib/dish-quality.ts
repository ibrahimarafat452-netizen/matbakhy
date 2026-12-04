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

export function dishQualityCodes(r: Recipe, requestedDish: string): string[] {
  const codes: string[] = [];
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
