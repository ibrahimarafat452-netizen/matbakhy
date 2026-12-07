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
/** main 2026-12-07: «74 درجة» is thermometer talk too when the word itself sat in a parenthesis that went. An oven runs 150-250,
 *  a meat probe 60-90, so only the probe range is a thermometer reading. Nothing is put in its place: no doneness claim is added. */
const PROBE_DEG = /(?:^|[^\d٠-٩])(?:6\d|7\d|8\d)\s*درجة/;
const isThermo = (c: string) => THERMO.test(c) || PROBE_DEG.test(c);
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


/** Cut only the thermometer's own segment out of a clause, so a doneness test glued to it survives:
 *  «وتأكد إن العصارة صافية والترمومتر في أتخن حتة يقول 74 درجة» -> «وتأكد إن العصارة صافية». */
function dropThermoSegment(clause: string): string {
  const m = THERMO.exec(clause) ?? PROBE_DEG.exec(clause);
  if (!m) return clause;
  const i = m.index;
  let cut = 0;
  for (let k = i - 1; k >= 0; k -= 1) {
    if (clause[k] === '،' || clause[k] === '؛') { cut = k + 1; break; }
    if (clause[k] === 'و' && (k === 0 || /\s/.test(clause[k - 1] ?? ' '))) { cut = k; break; }
  }
  let end = clause.length;
  for (let k = i; k < clause.length; k += 1) {
    if (clause[k] === '،' || clause[k] === '؛' || clause[k] === '.') { end = k + 1; break; }
  }
  return `${clause.slice(0, cut)} ${clause.slice(end)}`.replace(/\s{2,}/g, ' ').trim();
}

/** The step as the cook should read it: no procedural asides, no thermometer, no empty punctuation left behind. */
export function cleanStep(text: string, ingredients: LineIngredient[] = []): string {
  // a parenthesis that holds the thermometer next to a real alternative keeps the alternative:
  // «(لو عندك ترمومتر 180 درجة، أو طرف معلقة خشب ...)» -> «(أو طرف معلقة خشب ...)»
  const repaired = text.replace(PAREN, (m, inner: string) => {
    if (!isThermo(inner)) return m;
    const rest = inner.split(/،\s*/).filter((part: string) => !isThermo(part)).join('، ').trim();
    return rest ? `(${rest})` : '';
  });
  const kept = clauses(repaired).map((c) => (isThermo(c) ? dropThermoSegment(c) : c)).filter((c) => c.trim().length > 0);
  const out = kept
    .map((c) => c.replace(PAREN, (m, inner: string) => (keepParen(inner, ingredients) ? m : '')).replace(/\s{2,}/g, ' '))
    .join(' ')
    .replace(/\s+([،.؛])/g, '$1')
    .replace(/([،؛])\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/[،؛]\s*$/, '.')
    .trim();
  return out || text.trim();
}



/** Ibrahim via main 2026-12-07: a step must not read as one block. It becomes short sentences, each one a whole thought ending in
 *  a full stop. The rule is not «split on every comma»: a comma only ends a sentence when what follows starts a new action (an
 *  imperative cooking verb) or a new stage («بعدين»، «ثم»، «بعد كده»). Everything else - a list of ingredients, a condition, a
 *  result, a reason - stays inside its sentence, because cutting it there would leave two half-thoughts. */
const ACTION = /^(?:و\s*)?(?:شوح|ضيف|أضف|اضف|حط|اخلط|أخلط|اخلطي|اضرب|أضرب|رش|تبّل|تبل|اعجن|صب|وزّع|حمّر|حمر|اقلبي|اقلط|اقل|قلّب|قلب|غطي|غطّي|سيب|اسلق|اسلقي|دخل|ادخل|طلع|اطلع|اخرج|قدم|صفّي|صفي|شيل|اكشف|كشّف|لف|قطّع|قطع|افرد|اعمل|نضّف|جفف|جفّف|سخن|سخّن|انزل|بلل|دهّن|ادهن|رص|رتب|حضّر|كمل|كمّل|عيد|كرر|زين|زيّن|برّد|ارفع|هوّي|صفّيها|جمد|جمّد|اسكب|صبّ|اقلب|اقلي|اقليها|ضع|ضعي)/;
const STAGE = /^(?:و\s*)?(?:بعدين|ثم|بعد كده|بعدها|بعد ذلك|أخيرًا|اخيرا|في الآخر|في الاخر|الخطوة اللي بعدها)/;

const VERB_LIST = 'شوح|ضيف|أضف|اضف|حط|اخلط|أخلط|اضرب|رش|تبّل|تبل|اعجن|صب|وزّع|حمّر|حمر|اقل|قلّب|قلب|غطي|غطّي|سيب|اسلق|دخل|ادخل|طلع|اطلع|اخرج|قدم|صفّي|صفي|شيل|اكشف|كشّف|لف|قطّع|قطع|افرد|اعمل|نضّف|جفف|جفّف|سخن|سخّن|انزل|بلل|دهّن|ادهن|رص|رتب|حضّر|كمل|كمّل|عيد|كرر|زين|زيّن|برّد|ارفع|هوّي|اسكب|صبّ|اقلي|ضع|ضعي|تبل|أضيف|اضيف|كشف|غطى|قدمي|ضيفي';
const AND_ACTION = new RegExp(`\\s+(?=و(?:${VERB_LIST})\\b)`);

/** One sentence per action, each ending with a full stop. */
export function splitStepSentences(text: string): string[] {
  const out: string[] = [];
  const push = (s: string) => { const t = s.trim(); if (t) out.push(t); };
  for (const base of text.split(/(?<=[.؛!؟])\s*/)) {
    let cur = '';
    for (const part of base.split(/(?<=،)\s*/)) {
      const next = part.trim();
      if (!next) continue;
      if (cur && (ACTION.test(next) || STAGE.test(next))) { push(cur); cur = next; continue; }
      // inside a part, «و» plus a new action also starts a sentence, but only once the sentence already says something
      const chunks = next.split(AND_ACTION);
      if (chunks.length > 1 && cur) { push(cur); cur = ''; }
      chunks.forEach((chunk, i) => {
        const piece = chunk.trim();
        if (!piece) return;
        if (!cur) { cur = piece; return; }
        if (i > 0) { push(cur); cur = piece; return; }
        cur = `${cur} ${piece}`;
      });
    }
    push(cur);
  }
  return out
    .map((s) => s.replace(/[،؛]\s*$/, '').trim())
    .filter(Boolean)
    .map((s) => (/[.؛!؟]$/.test(s) ? s : `${s}.`));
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
