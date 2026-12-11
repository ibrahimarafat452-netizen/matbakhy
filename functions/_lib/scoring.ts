/** How good a library dish is for what the cook actually picked. Size-agnostic on purpose: the same
 *  signals work for one ingredient or forty, with no cap anywhere (main 2026-12-03, the app's foundation).
 *
 *  Signals, all in [0,1] except the counts:
 *  - coverage: the share of the dish's own core ingredients the cook has.
 *  - defining: the share of the dish's defining ingredients (protein, starchy base, or anything named in
 *    the dish's own title) the cook has. A dish missing its defining part is not a match, it is a wish.
 *  - usage: the share of the cook's own picks the dish actually uses - a dish that uses three of forty picks
 *    is thin, a dish that uses three of three is a hit. Nothing is normalised away by a fixed target.
 *  Nothing here reads a hard limit; callers may pass any number of picks. */
import { CATALOG, selectable } from '../../src/lib/ingredients/taxonomy';
import { normalizeText } from '../../src/lib/ingredients/normalize';
import type { LibraryIndexEntry } from '../../src/contract/library';

const cat = new Map(CATALOG.map((c) => [c.id, c]));

/** The name with the definite article dropped from every word, so «الفول السوداني» still matches «فول سوداني».
 *  Comparing the raw strings missed every title written with «ال» on each word (Ibrahim 11 Dec 2026 via main). */
const bare = (s: string): string => normalizeText(s).split(' ').map((w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w)).join(' ');
/** The ids the fridge screen actually offers (catalog v6.3: main + secondary). Everything else - pantry, the typing
 *  vocabulary, a variant the picker never shows - cannot be chosen by the cook, so it must never be the reason a dish is
 *  held back (Ibrahim 11 Dec 2026, via main: «الطبق ما يتحجبش على حاجة هو أصلًا مش قادر يحددها»). */
const PICKABLE: ReadonlySet<string> = new Set(selectable().map((i) => i.id));
/** A name split into words, with the article and the «ب/و/ك/ف» preposition taken off the front of each word, so
 *  «بالطماطم» is «طماطم» and «والليمون» is «ليمون». */
const nameWords = (s: string): string[] => normalizeText(s).split(' ').filter(Boolean).map((w) => {
  let x = w;
  if (x.length > 3 && x.startsWith('ال')) x = x.slice(2);
  for (const pre of ['بال', 'وال', 'كال', 'فال']) {
    if (x.length > pre.length && x.startsWith(pre)) { x = x.slice(pre.length); if (x.length > 3 && x.startsWith('ال')) x = x.slice(2); break; }
  }
  return x;
});
/** Whole words, never a substring (Ibrahim 11 Dec 2026, via main): «بالحمص» is not «لحم» and «بالطحينة» is not «طحين».
 *  A multi-word ingredient («لحمة ضاني») matches only as the same run of words. */
const hasWords = (hay: string[], term: string): boolean => {
  const t = nameWords(term);
  if (!t.length || t.join('').length < 3) return false;
  for (let i = 0; i + t.length <= hay.length; i++) if (t.every((w, k) => hay[i + k] === w)) return true;
  return false;
};
/** The head of a dish name: the first two words. «محشي طماطم بالرز» is built on tomato; «باذنجان صغير محشي بصلصة الطماطم»
 *  and «فول بالطماطم والكزبرة» only carry it as a flavour or a sauce, which is the difference the assumed-ingredient rule
 *  turns on. Two words, because an Arabic dish name leads with its form and its subject (شوربة طماطم، سلطة طماطم، محشي طماطم). */
export const inHead = (name: string, id: string): boolean => {
  const c = cat.get(id);
  if (!c) return false;
  const words: string[] = [];
  for (const w of bare(name).split(' ')) {
    if (w.startsWith('بال') || w.startsWith('وال') || w.startsWith('كال') || w.startsWith('فال')) break; // «فول بالطماطم» is not built on tomato
    if (words.length === 2) break;
    words.push(w);
  }
  const head = nameWords(words.join(' '));
  return [c.nameAr, ...c.aliases].some((w) => hasWords(head, w));
};

export const inTitle = (name: string, id: string): boolean => {
  const c = cat.get(id);
  if (!c) return false;
  const t = nameWords(name);
  return [c.nameAr, ...c.aliases].some((w) => hasWords(t, w));
};

/** A defining ingredient: the protein, the starchy base, or the thing the dish is named after. */

/** Egyptian taste first (Ibrahim via main 2026-12-03): the kitchen is global, but for the picks an Egyptian cook
 *  makes the Egyptian classic must come first. A small bonus, never a filter: a clearly better foreign dish still wins. */
const EGYPTIAN = new Set(['مصري', 'egyptian']);
const ARAB = new Set(['شامي', 'لبناني', 'فلسطيني', 'سعودي', 'مغربي', 'تونسي', 'levantine', 'lebanese', 'moroccan']);
export function tasteRank(cuisine?: string): number {
  if (!cuisine) return 0;
  if (EGYPTIAN.has(cuisine)) return 2;
  return ARAB.has(cuisine) ? 1 : 0;
}

/** The dish's defining ids, computed and never hand-written: the protein, the starchy base, and anything the dish's own
 *  name says it is made of. Ibrahim's rule (11 Dec 2026, via main): the defining part is what the dish cannot be made
 *  without; everything else can be swapped or left out. A curated defIds list used to override this and let a base go
 *  missing - «أرز جولوف» asked for فراخ and «محشي طماطم بالرز» asked for رز - so the rule is the only source now. */
export const defOf = (e: LibraryIndexEntry): string[] => {
  const rule = e.coreIds.filter((i) => isDefining(e, i)); // an id the catalog does not know still counts: never guess it away
  // a hand-written id may add protection (a custom ingredient, a dish the catalog does not know), never remove it
  // a hand-written id adds protection only for something the cook can actually pick (Ibrahim 11 Dec 2026, via main)
  const tagged = (e.defIds ?? []).filter((i) => e.coreIds.includes(i) && !rule.includes(i) && (!cat.get(i) || PICKABLE.has(i)));
  const out = [...rule, ...tagged];
  // A dish made only of vegetables and dairy has no protein, no starch and no name ingredient, so the rule alone would leave
  // it unguarded: «سلطة يونانية» came back for any fridge with a tomato (Ibrahim 11 Dec 2026, via main). Its first core id
  // is then the thing it cannot be made without.
  // the fallback picks a core id the cook can actually choose, so an unofferable staple never becomes the guard
  return out.length ? out : e.coreIds.filter((i) => !cat.get(i) || PICKABLE.has(i)).slice(0, 1);
};

export function isDefining(e: LibraryIndexEntry, id: string): boolean {
  const c = cat.get(id);
  if (!c) return true; // unknown/custom: assume it matters, never guess it away
  // Nothing the fridge screen cannot offer can hold a dish back (Ibrahim 11 Dec 2026, via main): a typing id, a pantry
  // staple or a variant the picker never shows is not something the cook can pick, so it is never the defining part.
  if (!PICKABLE.has(id)) return false;
  // The dish's own name comes first (Ibrahim 11 Dec 2026, via main): a dish built on a staple still needs it - محشي طماطم
  // needs tomato even once tomato is assumed in every kitchen, and شوربة بصل فرنسية needs the onion.
  if (inTitle(e.name, id)) return true;
  if (c.role === 'pantry') return false;
  return c.category === 'protein' || c.category === 'carbs';
}

export interface DishScore {
  coverage: number;
  defining: number;
  /** share of the cook's picks this dish uses, 0..1 */
  usage: number;
  /** 0..1, higher is a better fit for this exact pick */
  score: number;
  /** dishes missing a defining ingredient are never offered as matches */
  blocked: boolean;
  missing: number;
  usedPicks: number;
}

/** `have` = picks plus pantry staples. `picks` = only what the cook chose (pantry is not a pick). */
export function scoreDish(e: LibraryIndexEntry, have: ReadonlySet<string>, picks: ReadonlySet<string>): DishScore {
  const core = e.coreIds;
  if (!core.length) return { coverage: 0, defining: 0, usage: 0, score: 0, blocked: true, missing: 0, usedPicks: 0 };
  const covered = core.filter((i) => have.has(i));
  const definingIds = defOf(e);
  const definingCovered = definingIds.filter((i) => have.has(i));
  // what the dish uses, not only what it is: a tray bake that calls for your broccoli uses it
  const all = e.allIds?.length ? e.allIds : core;
  const usedPicks = all.filter((i) => picks.has(i)).length;
  const coverage = covered.length / core.length;
  const defining = definingIds.length ? definingCovered.length / definingIds.length : 1;
  // The share of what the cook actually has: two of two is a hit, two of thirty is not (main 2026-12-03).
  const usage = picks.size ? usedPicks / picks.size : 0;
  const missing = core.length - covered.length;
  const blocked = defining < 1;
  // Weighted, then a hard penalty for a dish whose defining part is not in the kitchen.
  const raw = coverage * 0.4 + defining * 0.25 + usage * 0.35;
  // Ibrahim 2026-12-11 (via main, 12:48): a dish that is missing one of its non-defining ingredients loses 10 points of
  // its score and two lose 20 - the multiplier he asked for (the 15/30 in the earlier proposal became 10/20). A blocked
  // dish never competes, so every missing id counted here is a non-defining one.
  const discount = 0.1 * missing;
  // Egyptian taste first: a small bonus on top of the match score, never a filter (Ibrahim via main 2026-12-03)
  return { coverage, defining, usage, score: (blocked ? raw * 0.25 : raw) - discount + 0.05 * tasteRank(e.cuisine), blocked, missing, usedPicks };
}

export type Group = 'most' | 'some' | 'few';
/** Three honest buckets instead of one long list, so a big pick reads well and a tiny pick is not padded.
 *  The bar is relative to the best dish found for this pick: with forty ingredients no single dish eats half
 *  of them, so an absolute share would leave the top bucket permanently empty and say nothing.
 *  `most` = compared with what else we found, this dish uses the most of the cook's own picks and most of it
 *  is here; `some` = a real fit; `few` = it touches the pick lightly (never hidden, just ranked last). */
export function groupFor(s: DishScore, picks: number, maxUsed: number): Group {
  if (s.blocked) return 'few';
  const n = Math.max(picks, 1);
  const mostNeed = Math.min(n, Math.max(2, Math.ceil(maxUsed * 0.6)));
  const someNeed = Math.min(n, Math.max(1, Math.ceil(maxUsed * 0.3)));
  if (s.coverage >= 0.6 && s.usedPicks >= mostNeed) return 'most';
  if (s.coverage >= 0.4 || s.usedPicks >= someNeed) return 'some';
  return 'few';
}

/** Rank any number of dishes for any number of picks. Never returns an empty list because of size:
 *  a huge pick simply has more `most` entries, a tiny pick leans on `some` and `few`. */
export function rankDishes(
  entries: LibraryIndexEntry[],
  have: ReadonlySet<string>,
  picks: ReadonlySet<string>,
): { most: LibraryIndexEntry[]; some: LibraryIndexEntry[]; few: LibraryIndexEntry[] } {
  const scored = entries.map((e) => ({ e, s: scoreDish(e, have, picks) }));
  const maxUsed = scored.reduce((m, x) => Math.max(m, x.s.usedPicks), 0);
  const byScore = (a: { e: LibraryIndexEntry; s: DishScore }, b: { e: LibraryIndexEntry; s: DishScore }) =>
    b.s.score - a.s.score || b.s.usedPicks - a.s.usedPicks || a.s.missing - b.s.missing || a.e.id.localeCompare(b.e.id);
  const pick = (g: Group) => scored.filter((x) => groupFor(x.s, picks.size, maxUsed) === g).sort(byScore).map((x) => x.e);
  return { most: pick('most'), some: pick('some'), few: pick('few') };
}
