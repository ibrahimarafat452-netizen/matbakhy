import { normalizeText } from '@/lib/ingredients/normalize';

/** Offline dish-name search over the static library index. Pure: no network, no storage, no server cost. */
export type DishEntry = { id: string; name: string; aliases?: string[]; hasContent?: boolean; reviewed?: boolean; kind?: 'dish' | 'side' | 'both' };
export type DishHit = { id: string; name: string; score: number };

/** Common spoken names mapped to the name stored in the library. Keys and values are matched after normalization. */
export const DISH_ALIASES: Record<string, string[]> = {
  'كشري': ['كشرى', 'كوشري'],
  'طعمية': ['فلافل مصرية'],
  'ملوخية': ['ملوخيه'],
  'كنافة': ['كنافه'],
  'أم علي': ['ام على', 'اوم على'],
  'محشي ورق عنب': ['ورق عنب', 'ورق العنب', 'دلمه'],
  'محشي كرنب': ['ملفوف', 'كرنب محشي'],
  'فراخ مشوية': ['دجاج مشوي', 'فرخه مشويه'],
  'فراخ بانية': ['شيكن', 'دجاج مقرمش', 'بانيه'],
  'مكرونة بشاميل': ['مكرونه فرن', 'بشاميل'],
  'كبدة إسكندراني': ['كبده اسكندراني', 'كبدة اسكندرانى'],
  'حواوشي': ['حواوشى'],
  'شكشوكة مصرية': ['شكشوكه'],
  'بسبوسة': ['هريسة حلوة', 'بسبوسه'],
  'رز بلبن': ['ارز باللبن'],
  'رز أبيض مفلفل': ['أرز أبيض مفلفل', 'ارز ابيض مفلفل', 'رز مفلفل'],
  'فول مدمس': ['فول'],
  'كفتة بالطاسة': ['كفته'],
  'مكرونة بالصلصة': ['معكرونة', 'باستا'],
};

/** Proteins a dish name can add that the cook did not type: «كبدة» must not lead with «كبدة فراخ». */
const PROTEIN_WORDS = ['فراخ', 'دجاج', 'لحمة', 'لحم', 'سمك', 'جمبري', 'روبيان', 'بطة', 'حمام', 'كفتة', 'سجق'];

/** Letters Egyptians swap when they type fast or spell by ear (س/ش/ص/ث، ز/ذ، ت/ط، ك/ق): «كسري» means كشري, not كاري. */
const fold = (s: string) => s.replace(/[شصث]/g, 'س').replace(/ذ/g, 'ز').replace(/ط/g, 'ت').replace(/ق/g, 'ك');
// Owner 2026-12-05 (Ibrahim, via main): hamza and taa marbuta are spelled both ways - «عشاء»/«عشا», «غداء»/«غدا»
// are the same word to a cook, so the search normalizer drops the standalone hamza too (normalizeText already folds
// أإآ -> ا and ة -> ه).
const norm = (s: string) => normalizeText(s).replace(/ء/g, '').replace(/[()،,.؟?!"'-]/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s: string) => norm(s).split(' ').filter(Boolean).map((w) => (w.length > 5 && w.startsWith('بال') ? w.slice(3) : w.length > 5 && (w.startsWith('بل') || w.startsWith('با')) ? w.slice(2) : w.length > 3 && w.startsWith('ال') ? w.slice(2) : w));

/** Levenshtein within a limit (early exit). */
export function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let lo = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v); if (v < lo) lo = v;
    }
    if (lo > max) return false;
    prev = cur;
  }
  return prev[b.length]! <= max;
}
const tol = (w: string, multi = false) => (w.length >= 7 ? 2 : w.length >= 4 || (multi && w.length >= 3) ? 1 : 0);

type Prep = { n: string; nw: string[]; nj: string; raw: string[] };
const prepCache = new Map<string, Prep>();
function prep(label: string): Prep {
  let p = prepCache.get(label);
  if (!p) { const nw = words(label); p = { n: norm(label), nw, nj: nw.join(' '), raw: norm(label).split(' ') }; prepCache.set(label, p); }
  return p;
}
function scoreOne(q: string, qw: string[], label: string): number {
  const { n, nw, nj, raw } = prep(label);
  if (!n) return 0;
  const qj = qw.join(' ');
  if (q === n || qj === nj) return 100;
  if (nj.startsWith(qj)) return 90;
  // every query word is the start of some name word
  if (qw.every((w) => nw.some((x) => x.startsWith(w)))) return 80;
  // A query that only sits INSIDE a word is not a match: «عشا» used to return «بالأعشاب» (owner 2026-12-05). The
  // fallback now needs the query at the start of a word, or the whole multi-word query somewhere in the joined name.
  // ...after the conjunction and article a cook types: «والأعشاب» must still answer «أعشاب» (و/ف + ب + ال).
  const bare = (w: string) => w.replace(/^(?:و|ف)?(?:ب)?(?:ال)?/, '');
  if (raw.some((x) => x.startsWith(q) || bare(x).startsWith(q)) || (qw.length > 1 && nj.includes(qj))) return 70;
  // same word with a swapped look-alike letter: ranks above a plain one-letter typo so «كسري» finds كشري and not كاري
  if (fold(qj) === fold(nj)) return 66;
  if (qw.every((w) => nw.some((x) => fold(x).startsWith(fold(w))))) return 65;
  // typo tolerant: each query word is within edits of a name word (or its prefix)
  const qraw = norm(q).split(' ');
  const ok = qw.every((w, qi) => nw.some((x) => x === w || within(w, x, tol(w, qw.join('').length >= 6)) || (w.length >= 5 && within(w, x.slice(0, w.length), 1))) || raw.some((x) => qraw[qi] !== undefined && qraw[qi]!.length >= 4 && within(qraw[qi]!, x, 1)));
  return ok ? 60 : 0;
}

/** Labels a dish can be found by: its name, the text in brackets, explicit aliases and the shared alias map. */
const aliasNorm = new Map<string, string[]>(Object.entries(DISH_ALIASES).map(([k, v]) => [norm(k), v]));
function labels(e: DishEntry): string[] {
  const out = [e.name, ...(e.aliases ?? [])];
  const m = e.name.match(/^(.*?)\s*\((.*?)\)\s*$/);
  if (m) out.push(m[1]!, m[2]!);
  const al = aliasNorm.get(norm(e.name));
  if (al) out.push(...al);
  return out;
}

export function searchDishes(index: DishEntry[], query: string, limit = 6): DishHit[] {
  const q = norm(query); const qw = words(query);
  if (q.length < 2 || !qw.length) return [];
  const hits: DishHit[] = [];
  for (const e of index) {
    if (e.hasContent === false || e.kind === 'side') continue; // a side-only record is never a dish hit; serving follows content: the reviewed badge is provenance, not a gate (2026-12-04)
    let best = 0;
    for (const l of labels(e)) { const s = scoreOne(q, qw, l); if (s > best) best = s; if (best === 100) break; }
    if (best > 0) hits.push({ id: e.id, name: e.name, score: best });
  }
  // A name the cook typed exactly (or its variants) must not sit next to a name that is only one letter away:
  // «كشري» used to end with «كاري خضار», which reads wrong (main 2026-12-04). When anything scores 80 or more the
  // list is those names only; the typo-tolerant 60s are shown only when nothing better exists, which is what makes
  // «كشرى» still find كشري.
  // Qualifier tolerance: «ممبار محشي بالأرز» must find the library's «ممبار» before any paid generation. A dish counts when
  // EVERY word of its name is among the typed words and the typed head word (the dish itself) is one of them, so a trailing
  // qualifier is ignored but a side word («أرز») can never make a rice dish out of a ممبار request. Most specific name first.
  if (hits.length === 0) {
    const head = qw[0]!;
    for (const e of index) {
      if (e.hasContent === false || e.kind === 'side') continue;
      for (const l of labels(e)) {
        const lw = words(l);
        if (lw.length && lw.length < qw.length && lw.includes(head) && lw.every((w) => qw.includes(w))) { hits.push({ id: e.id, name: e.name, score: 85 }); break; }
      }
    }
  }
  const best = hits.reduce((m, h) => Math.max(m, h.score), 0);
  const kept = best >= 80 ? hits.filter((h) => h.score >= 80) : best >= 65 ? hits.filter((h) => h.score >= 65) : hits;
  // R10 (auditor 2026-12-04): «كبدة» led with «كبدة فراخ». A hit whose name adds a protein the cook did not type
  // waits behind the hits that add none, so bare «كبدة» finds the liver dishes first and «كبدة فراخ» still shows.
  const addsProtein = (name: string): number => {
    const nw = words(name);
    return PROTEIN_WORDS.some((w) => nw.includes(w)) && !PROTEIN_WORDS.some((w) => qw.includes(w)) ? 1 : 0;
  };
  // shorter names first on ties: «فول» finds plain فول before long variants
  return kept.sort((a, b) => b.score - a.score || addsProtein(a.name) - addsProtein(b.name) || a.name.length - b.name.length || a.name.localeCompare(b.name, 'ar')).slice(0, limit);
}

/** On a miss: the closest names by the best per-word edit distance, so the user sees something to tap. */
export function closestDishes(index: DishEntry[], query: string, limit = 4): DishHit[] {
  const qw = words(query);
  if (!qw.length) return [];
  const scored = index.filter((e) => e.hasContent !== false && e.kind !== 'side').map((e) => {
    const nw = words(e.name);
    let s = 0;
    for (const w of qw) {
      if (nw.some((x) => x === w)) s += 3;
      else if (w.length >= 4 && nw.some((x) => x.startsWith(w.slice(0, 4)))) s += 2;
      else if (w.length >= 4 && nw.some((x) => within(w, x, w.length >= 7 ? 2 : 1))) s += 1.5;
      else if (nw.some((x) => x.includes(w) && w.length >= 3)) s += 1;
    }
    return { id: e.id, name: e.name, score: s };
  // floor: a miss like «سوشي» shares no head word and no real edit distance with anything, so it must fall through to the not-found state
  }).filter((x) => x.score >= 1.5);
  return scored.sort((a, b) => b.score - a.score || a.name.length - b.name.length).slice(0, limit);
}

/** Ingredients a cook names to say WHICH version of a dish they want. If one is typed and the dish has none of it, the swap must be said out loud. */
const QUALIFIERS = ['جمبري', 'روبيان', 'لحمه', 'لحم', 'فراخ', 'دجاج', 'جبنه', 'سمك', 'كبده', 'بيض', 'سجق', 'كفته', 'بطاطس', 'باذنجان', 'كوسه', 'سبانخ', 'عدس', 'حمص', 'مشروم', 'تونه', 'مكسرات', 'خضار', 'خضروات', 'بسطرمه', 'ارانب', 'بط', 'حمام', 'كاجو'];
const SAME: Record<string, string[]> = { لحمه: ['لحم', 'كفته', 'مفرومه', 'ضاني', 'بقري'], لحم: ['لحمه', 'كفته', 'مفرومه', 'ضاني', 'بقري'], فراخ: ['دجاج', 'فرخه'], دجاج: ['فراخ', 'فرخه'], جمبري: ['روبيان'], روبيان: ['جمبري'], خضار: ['خضروات'], خضروات: ['خضار'], جبنه: ['جبن'] };
/** Qualifier words in the typed text (as typed) that neither the dish's name nor its ingredient names contain. */
export function missingQualifiers(query: string, dishName: string, ingredientNames: string[]): string[] {
  const hay = norm(`${dishName} ${ingredientNames.join(' ')}`);
  const out: string[] = [];
  for (const tok of query.trim().split(/\s+/)) {
    const raw = norm(tok); const stripped = raw.replace(/^(و)?(بال|ال|ب|ل)?/, '');
    const w = QUALIFIERS.includes(raw) ? raw : stripped.length >= 3 && QUALIFIERS.includes(stripped) ? stripped : '';
    if (!w) continue;
    if (![w, ...(SAME[w] ?? [])].some((a) => hay.includes(a))) out.push(tok.replace(/^(و)?(بال|ال|ب|ل)?(?=\S{3})/, ''));
  }
  return out;
}
