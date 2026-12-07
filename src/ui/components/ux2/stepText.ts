import { ingredientAmount, type LineIngredient } from './ingredientLine';
import { TO_TASTE } from '@/lib/recipe-engine/format';
import { norm, wordsOf, stepIngredients } from './stepIngredients';

/** Ibrahim via main 2026-12-07 (voice note): «اتعامل كإني واقف في المطبخ» - a cook standing at the stove reads one idea at a
 *  time. Two things were noise on every step and are removed here, at render time, so no dish file changes:
 *  1. a parenthetical that is not a quantity and not a food: «(وقت سلبي مش محسوب)», «(مش غامق ولا أبيض)», «(عشان الملوخية ما تنزلش)».
 *  2. thermometer talk - «والترمومتر في أتخن حتة يقول 74 درجة لو معاك» - nobody owns one. Oven degrees («على 180 درجة») are real
 *     cooking heat and stay.
 *  The rule for a parenthesis: it stays when it carries a measure (a digit, or كوب/ملعقة/دقيقة/ساعة/جرام/مللي/نص/ربع), when it is a
 *  short ingredient alternative («أو أوراك»), or when it names a food the dish actually uses («من غير جبنة جواه»). Anything else goes. */

const THERMO = /ترمومتر|ميزان حرارة/;
/** «74 درجة» is thermometer talk too when the word itself was in a parenthesis that went: an oven is 150-250, a meat probe is 60-90. */
const PROBE_DEG = /(?:^|[^\d٠-٩])(?:6\d|7\d|8\d)\s*درجة/;
const isThermo = (c: string) => THERMO.test(c) || PROBE_DEG.test(c);
/** main 2026-12-07: removing the thermometer is a swap, never a deletion - a cook still needs to know when the bird is done.
 *  The swap only ever goes where a doneness test was already missing; the 221 meat dishes that never had a test get nothing added. */
const SENSORY = /العصارة|العصير|صافي|صافيه|ابيض|أبيض|وردي|العضم|العظم|الشوكة|الشوكه|يتفكك|سايب العضم/;
const PROTEINS: Array<{ words: string[]; text: string }> = [
  { words: ['فراخ', 'فرخة', 'دجاج', 'دجاجة'], text: 'استوت لما العصارة تطلع صافية واللحم يبقى أبيض من جوه جنب العظم' },
  { words: ['بط', 'بطة'], text: 'استوت لما العصارة تطلع صافية واللحم يبقى داكن طري وسايب العضم' },
  { words: ['حمام', 'حمامة'], text: 'استوت لما العصارة تطلع صافية واللحم يبقى طري وسايب العضم' },
  { words: ['لحمة', 'لحم', 'بتلو', 'ضاني', 'ضأن', 'كندوز'], text: 'استوت لما اللحمة تتفكك بالشوكة والعصارة تطلع صافية' },
  { words: ['سمك', 'سلمون', 'جمبري', 'بلطي', 'بوري'], text: 'استوى لما اللحم يتفصل بالشوكة ويبقى معتم مش شفاف' },
];
function donenessFor(ingredients: LineIngredient[]): string | null {
  const names = ingredients.map((i) => i.name).join(' ');
  return PROTEINS.find((p) => p.words.some((w) => names.includes(w)))?.text ?? null;
}
const MEASURE = /[0-9٠-٩]|كوب|كوباية|كوبايات|ملعقة|معلقة|معالق|دقيقة|دقايق|دقائق|ساعة|ساعات|جرام|كيلو|مللي|لتر|نص|ربع|شوية|رشة/;
const PAREN = /[\(\（]([^)\）]*)[\)\）]/g;

/** Clauses split on the Arabic comma / full stop / semicolon, delimiter kept, so a removed clause leaves the sentence whole. */
function clauses(text: string): string[] {
  return text.split(/(?<=[،.؛])\s*/).filter((c) => c.trim().length > 0);
}

const words = (s: string) => s.replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);

/** Does this parenthesis name a food the dish uses? «من غير جبنة جواه» stays on a dish with جبنة in it. */
function namesFood(content: string, ingredients: LineIngredient[]): boolean {
  const toks = words(content).map(norm);
  return ingredients.some((ing) => wordsOf(ing.name).some((w) => toks.some((t) => t === w)));
}

function keepParen(content: string, ingredients: LineIngredient[]): boolean {
  const c = content.trim();
  if (!c) return false;
  if (MEASURE.test(c)) return true;
  if (/^(أو|او)\s/.test(c) && words(c).length <= 4) return true;
  return namesFood(c, ingredients);
}

/** The step as the cook should read it: no procedural asides, no thermometer, no empty punctuation left behind. */
export function cleanStep(text: string, ingredients: LineIngredient[] = []): string {
  // a parenthesis that holds the thermometer next to a real alternative keeps the alternative:
  // «(لو عندك ترمومتر 180 درجة، أو طرف معلقة خشب ...)» -> «(أو طرف معلقة خشب ...)»
  const noThermoParen = text.replace(PAREN, (m, inner: string) => {
    if (!isThermo(inner)) return m;
    const rest = inner.split(/،\s*/).filter((part: string) => !isThermo(part)).join('، ').trim();
    return rest ? `(${rest})` : '';
  });
  const all = clauses(noThermoParen);
  const withoutThermo = all.filter((c) => !isThermo(c));
  const restText = withoutThermo.join(' ');
  const swapped = all.map((c) => {
    if (!isThermo(c)) return c;
    if (SENSORY.test(restText)) return ''; // the step already says how to tell it is done
    const done = donenessFor(ingredients);
    return done ? `${done}.` : '';
  });
  const out = swapped
    .map((c) => c.replace(PAREN, (m, inner: string) => (keepParen(inner, ingredients) ? m : '')).replace(/\s{2,}/g, ' '))
    .join(' ')
    .replace(/\s+([،.؛])/g, '$1')
    .replace(/([،؛])\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/[،؛]\s*$/, '.')
    .trim();
  return out || text.trim();
}

/** Ibrahim via main 2026-12-07: «واحد بصل» is not how a cook talks. A bare count of one, two or three pieces becomes the counted
 *  phrase a person would say - «بصلة», «بصلتين», «٣ حبات حبهان» - and only from four up does a number sit next to a noun. Spices
 *  and things you cannot count one by one keep «حبة/حبتين/٣ حبات» so nothing turns into «حبهانة». */
const MASS = ['حبهان', 'ملح', 'فلفل', 'كمون', 'قرفة', 'شطة', 'بهارات', 'زعتر', 'سمنة', 'زيت', 'مية', 'لبن', 'دقيق', 'ارز', 'مكرونة', 'شعرية', 'جبنة', 'سكر', 'شاي', 'خميرة', 'نشا', 'عصير', 'صلصة', 'عسل', 'كريمة', 'لحمة', 'فراخ', 'سمك'];

const firstWord = (name: string) => name.trim().split(/\s+/)[0] ?? '';
const isMass = (name: string) => MASS.some((m) => norm(firstWord(name)).includes(norm(m)));
const feminine = (w: string) => /[ةه]$/.test(w);
const singular = (w: string) => (feminine(w) ? w : `${w}ة`);
const dual = (w: string) => (feminine(w) ? `${w.slice(0, -1)}تين` : `${w}ين`);

/** The whole phrase a step shows for one ingredient: «بصلة», «بصلتين», «٣ حبات حبهان», or the normal amount for everything else. */
export function stepAmountLine(ing: LineIngredient, factor = 1): string {
  const q = (ing.quantity ?? 0) * (factor > 0 ? factor : 1);
  const unit = String(ing.unit ?? '');
  const whole = Math.round(q);
  const bare = unit === '' || unit === 'none' || unit === 'piece';
  if (bare && Math.abs(q - whole) < 1e-9 && whole >= 1 && whole <= 3) {
    const w = firstWord(ing.name);
    const rest = ing.name.trim().slice(w.length).trim();
    const tail = rest ? ` ${rest}` : '';
    if (isMass(ing.name)) return whole === 1 ? ing.name : whole === 2 ? `حبتين ${ing.name}` : `٣ حبات ${ing.name}`;
    if (whole === 1) return `${singular(w)}${tail}`;
    if (whole === 2) return `${dual(singular(w))}${tail}`;
    return `٣ ${ing.name}`;
  }
  return ingredientAmount(ing, factor) ? `${ingredientAmount(ing, factor)} ${ing.name}` : ing.name;
}

/** Steps that only heat, wait, cover, check or serve carry no amount: the cook cannot get anything wrong there.
 *  A step gets amounts only when it both names an ingredient of the dish and asks for an adding/measuring action. */
const ADD = /ضيف|أضف|اضف|حط|اخلط|أخلط|اضرب|أضرب|رش|تبّل|تبل|اعجن|صب|وزّع|شوح|حمّر|حمر|نزل/;

export function stepNeedsAmount(step: string, ingredients: LineIngredient[], factor = 1): boolean {
  if (!ADD.test(step)) return false;
  return stepIngredients(step, ingredients, factor).length > 0;
}

/** Variant B: the amount rides inside the sentence, right after the ingredient the step names - «ضيف الجزر واحد والبسلة نص كيلو»
 *  instead of a second line under the step. It is skipped wherever it would read wrong: a step that already states the quantity
 *  («ضيف الصلصة وكوب مية»), a seasoning measured by taste, or a mention inside a parenthesis. */
export function inlineStep(text: string, ingredients: LineIngredient[], factor = 1, max = 6): string {
  const toks = text.split(/(\s+)/);
  const at = (i: number): string => toks[i] ?? '';
  const isWord = (i: number) => i % 2 === 0 && at(i) !== '';
  const bare = toks.map((t) => norm(t.replace(/[^\p{L}\p{N}\s]/gu, '')));
  const word = (i: number): string => bare[i] ?? '';
  const inParen = new Set<number>();
  let depth = 0;
  for (let i = 0; i < toks.length; i += 1) {
    if (/[\(\（]/.test(at(i))) depth += 1;
    if (depth > 0) inParen.add(i);
    if (/[\)\）]/.test(at(i))) depth = Math.max(0, depth - 1);
  }
  // «دقيقة» normalizes to the same root as «دقيق» (flour), so a time word never counts as an ingredient mention
  const TIME_WORD = new Set(['دقيق', 'دقايق', 'دقائق', 'ساع', 'ساعات', 'ثاني']);
  const used = new Set<number>();
  const usedWords = new Set<string>();
  const allWords = new Set<string>();
  for (const ing of ingredients) for (const w of wordsOf(ing.name)) allWords.add(w);

  let inserted = 0;
  const ordered = [...ingredients].sort((a, b) => b.name.length - a.name.length);
  for (const ing of ordered) {
    if (inserted >= max) break;
    const amount = ingredientAmount(ing, factor);
    if (!amount || amount === TO_TASTE) continue;
    if (toks.join('').includes(amount)) continue; // the step already says how much
    const ws = wordsOf(ing.name);
    if (ws.some((w) => usedWords.has(w))) continue;
    const first = bare.findIndex((t, i) => isWord(i) && !inParen.has(i) && !used.has(i) && !TIME_WORD.has(t) && ws.some((w) => t === w));
    if (first < 0) continue;
    const ahead = [word(first + 2), word(first + 4), word(first + 6)].filter(Boolean).join(' ');
    if (MEASURE.test(ahead) || /[0-9٠-٩]/.test(ahead)) continue;
    // the mention can be several words («فلفل رومي»), and a definite adjective after it belongs to it («اللبن الدافي»);
    // the amount goes after the whole phrase, never between two words of it.
    let end = first;
    while (isWord(end + 2) && !inParen.has(end + 2) && ws.some((w) => w === word(end + 2))) end += 2;
    if (isWord(end + 2) && /^ال/.test(at(end + 2)) && !inParen.has(end + 2) && !allWords.has(word(end + 2))) end += 2;
    used.add(end);
    for (const w of ws) usedWords.add(w);
    const tok = at(end);
    const tail = /[.,،؛:!؟]+$/u.exec(tok)?.[0] ?? '';
    toks[end] = `${tok.slice(0, tok.length - tail.length)} ${amount}${tail}`;
    inserted += 1;
  }
  return toks.join('').replace(/\s{2,}/g, ' ').trim();
}
