// Server-side recipe library: match -> serve (no provider calls) and intake (store validated generations).
// Owner decision 2026-12-02 (via main). All behaviour is behind env flags, default OFF:
//   LIBRARY_ENABLED=1            master switch
//   LIBRARY_COUNTS_QUOTA=1       owner decision (a) pending: a library serve uses one of the device's 3/day
//   LIBRARY_SERVE_UNREVIEWED=1   owner decision (b) pending: serve dishes the reviewer has not passed yet
import { normalizeText, stripArticle } from '../../src/lib/ingredients/normalize';
import { admitDraft } from './dish-gate';
import { CATALOG, customId, getById, matchCatalog } from '../../src/lib/ingredients/taxonomy';
import type { Recipe } from '../../src/lib/recipe-engine/schema';
import { defOf, inHead, scoreDish, tasteRank } from './scoring';
import type { Context } from '../../src/lib/recipe-engine/validate';
import { haramHit, haramText } from './enrich';
import { dishTagsSchema, fitsPrefs, widenByPrefs, PREF_KEYS, type PrefFlags, type PrefKey, LIBRARY_KV_INDEX_KEY, libraryBatchKey, libraryDishSchema, libraryIndexSchema, libraryKvKey, type LibraryIndexEntry } from '../../src/contract/library';
import { DESSERTS_IN_MEALS, isDessertDish } from '../../src/lib/library/dessertRule';
import { courseRank, iconRank } from '../../src/lib/library/mealFit';
import { economyOk } from '../../src/lib/library/economy';
import { healthConditionText, healthVerdict, healthyEnough } from '../../src/lib/library/healthVerdict';
import { DERIVED_BASES } from '../../src/contract/derivations';
import { ADVISORY_PRODUCTS } from '../../src/contract/advisoryProducts';
import { PRODUCT_NAMES } from '../../src/contract/productAliases';
import { FISH_IDS, GENERIC_STANDINS } from '../../src/contract/genericStandins';
import type { Env, KV } from './types';

/** The merged, validated index is pure CPU on EVERY request: two Zod passes over ~440KB of JSON, measured at 6.68ms for the
 *  index and 4.63ms for the tags, plus the merge - about 12.5ms before any matching runs. The Workers free plan allows 10ms
 *  of CPU per invocation, so a cold isolate died with error 1102 (Ibrahim via main, 2026-12-14). In production the merged
 *  index is kept per isolate after the first read, which is the same list every time: the static asset and the KV tier only
 *  change on a deploy or an intake write, and an isolate restart picks those up. Tests and dev always read it fresh, so no
 *  case can see another case's index. */
let indexCache: LibraryIndexEntry[] | null = null;
/** Test helper: forget the isolate's cached index. */
export function resetLibraryIndexCache(): void { indexCache = null; }

/** The static (reviewed) index ships as an asset; auto-added entries live in KV. KV wins on id collision. */
export async function loadLibraryIndex(env: Env, staticIndex?: LibraryIndexEntry[]): Promise<LibraryIndexEntry[]> {
  const cacheable = !staticIndex && env.APP_ENV === 'production';
  if (cacheable && indexCache) return indexCache;
  const out = await loadLibraryIndexFresh(env, staticIndex);
  if (cacheable) indexCache = out;
  return out;
}

async function loadLibraryIndexFresh(env: Env, staticIndex?: LibraryIndexEntry[]): Promise<LibraryIndexEntry[]> {
  let base: LibraryIndexEntry[] = staticIndex ?? [];
  if (!staticIndex && env.ASSETS) {
    try {
      const res = await env.ASSETS.fetch(new Request('https://assets.library/library/index.json'));
      if (res.ok) {
        const parsed = libraryIndexSchema.safeParse(await res.json());
        // A broken static index means "no static library", never a 500 for the user. It must still be LOUD: one field
        // the schema does not know empties the whole library and sends every request to the AI chain (2026-12-04).
        if (parsed.success) base = parsed.data;
        else console.error('library index rejected: ' + parsed.error.issues.length + ' issues, first: ' + JSON.stringify(parsed.error.issues[0]?.path ?? []));
      } else console.error('library index asset not ok: ' + res.status);
    } catch (e) { console.error('library index unreadable: ' + (e instanceof Error ? e.message : 'unknown')); }
  }
  let extra: LibraryIndexEntry[] = [];
  try {
    // LIBRARY_MULTI: only the static library is served; dishes auto-added from earlier generations stay out of every result
    const raw = env.LIBRARY_MULTI === '1' ? null : await env.QUOTA_KV?.get(LIBRARY_KV_INDEX_KEY);
    if (raw) {
      const parsed = libraryIndexSchema.safeParse(JSON.parse(raw));
      if (parsed.success) extra = parsed.data;
    }
  } catch { /* unreadable KV index -> auto-added tier empty */ }
  const seen = new Set(extra.map((e) => e.id));
  const merged = [...extra, ...base.filter((e) => !seen.has(e.id))];
  if (staticIndex || !env.ASSETS) return merged;
  // Health is the reviewed classification v3 (src/data/health.json), not the old tag numbers: the verdict decides the
  // «صحي» filter and the condition words are the reviewed words, one for one (owner rule, Ibrahim 2026-12-08 via main).
  // tags.json carries the same verdicts (scripts/apply-health-v3.py), so the file on disk and this read cannot disagree;
  // a dish the review does not know (a generated dish) keeps whatever the tags say and is never hidden by the filter.
  const withVerdict = (e: LibraryIndexEntry): LibraryIndexEntry => {
    if (!healthVerdict(e.id)) return e;
    const { healthyCondition: _reviewed, ...rest } = e;
    const condition = healthConditionText(e.id);
    return { ...rest, healthy: healthyEnough(e.id), ...(condition ? { healthyCondition: condition } : {}) };
  };
  // preference tags: a separate data file merged by dish id; a missing/broken file just leaves dishes untagged
  try {
    const res = await env.ASSETS.fetch(new Request('https://assets.library/library/tags.json'));
    const tags = res.ok ? dishTagsSchema.safeParse(await res.json()) : null;
    if (tags?.success) { const by = new Map(tags.data.map((t) => [t.id, t])); return merged.map((e) => { const t = by.get(e.id); return withVerdict(t ? { ...e, healthy: t.healthy, quick: t.quick, economy: t.economy, ...(t.pg !== undefined ? { pg: t.pg } : {}), ...(t.min !== undefined ? { min: t.min } : {}), ...(t.economyReason !== undefined ? { economyReason: t.economyReason } : {}), ...(t.healthyCondition ? { healthyCondition: t.healthyCondition } : {}), ...(t.safetyNote ? { safetyNote: t.safetyNote } : {}), ...(t.essG !== undefined ? { essG: t.essG } : {}), ...(t.nonEssG !== undefined ? { nonEssG: t.nonEssG } : {}) } : e); }); }
  } catch { /* untagged */ }
  return merged.map(withVerdict);
}

/** An entry is serveable only when its full dish exists: static entries ship content under public/library/dish/,
 *  live (KV-intake) entries always store their dish next to the index entry. Index-only seed rows never match. */
/** A jar of pickles is never a meal suggestion (Ibrahim 2026-12-04 14:05): the only meal tag it has is 'pickles', so it is found by name and in the spread, never in breakfast/lunch/dinner/snack results. */
const pickleOnly = (e: LibraryIndexEntry): boolean => !!e.mealTypes?.length && e.mealTypes.every((m) => (m as string) === 'pickles');
const serveable = (e: LibraryIndexEntry): boolean => e.kind !== 'side' && !pickleOnly(e) && (e.hasContent === true || e.id.startsWith('live:'));
/** Serving depends on having a recipe, not on the badge. `reviewed` records one fact - an external source URL is
 *  on file - and that fact is display only. It used to gate serving too, which put a mark on 535 dishes and tied
 *  "we can show where this came from" to "we are willing to cook it" (owner decision via main, 2026-12-04). */
const allowed = (e: LibraryIndexEntry, serveUnreviewed: boolean): boolean =>
  e.id.startsWith('live:') ? serveUnreviewed || e.reviewed : true;

/** Everything the cook can count on: the selected items plus every pantry-role catalog entry (salt, oil, garlic ...) and the
 *  device's own pantry list. Pantry is "silently assumed present everywhere" (catalog v6.3), so a dish whose core lists
 *  oil/lemon/cumin/garlic must not be blocked by the fridge selection. */
const PANTRY_IDS = CATALOG.filter((i) => i.role === 'pantry').map((i) => i.id);
/** Does the dish use anything the cook picked (its whole ingredient list, not only its core)? */
export const usesPick = (e: LibraryIndexEntry, sel: ReadonlySet<string>): boolean =>
  (e.allIds?.length ? e.allIds : e.coreIds).some((id) => sel.has(id)) || anyOfOf(e).some((id) => sel.has(id));
/** Owner 2026-12-05 (via main): the protein a cook picks is a PRIORITY, not a requirement - a dinner of minced beef is
 *  never answered ONLY with a salad that ignores it, but a salad is no longer thrown out of the list either. The priority
 *  covers the animal proteins the owner named (chicken, beef, fish, shrimp, liver): a lentil or a bean is catalog-typed
 *  protein but it is not what «بروتين» means here, and treating it as one pushed lentil soup above a ready rice dish. */
const LEGUME_PROTEINS = new Set(['lentils', 'chickpeas', 'white_beans', 'red_beans', 'black_beans', 'cowpeas', 'green_fava', 'fava_beans']);
const isPickProtein = (id: string): boolean => { const c = getById(id); return !!c && c.category === 'protein' && !LEGUME_PROTEINS.has(id); };
const pickedProteins = (sel: ReadonlySet<string>): string[] => [...sel].filter(isPickProtein);
const usesPickedProtein = (e: LibraryIndexEntry, proteins: readonly string[]): boolean =>
  !proteins.length || (e.allIds?.length ? e.allIds : e.coreIds).some((id) => proteins.includes(id));
/** ZONES (Ibrahim final, via main 2026-12-04). A dish is never hidden for what is merely missing: it is hidden ONLY when one of its
 *  defining ids (1-3, scripts/defining.json) is absent and nothing the cook has can stand in for it. Everything else shows, in this order:
 *  ready (0 missing), then missing 1-2 (named, with the swap). That is the whole library list: the 3+ tier was cancelled
 *  (Ibrahim voice 2026-12-04 3:56-3:58, confirmed by main 3:59 «شلت منطقة ٣+» - past 1-2 the cook gets the Sundus AI offer,
 *  a shopping list comes back later as its own feature). No percentages. */
export const SWAP_FAMILIES: readonly (readonly string[])[] = [
  // Ibrahim 2026-12-11 (via main): a swap family may only stand in for something that is genuinely the same thing. The
  // cheese, poultry, fish, bean and yogurt families were removed - رومي and جبنة بيضاء make different dishes, and so do
  // فراخ and ديك رومي. Red meat keeps its family, and butter/ghee/oil are all pantry anyway.
  ['beef', 'lamb', 'minced_beef'],
  ['butter', 'ghee', 'oil'],
  ['lettuce', 'cucumber'],
];
const familyOf = (id: string): readonly string[] => SWAP_FAMILIES.find((f) => f.includes(id)) ?? [];
/** Arabic names for the library ids the catalog does not carry (custom: ids and a few real foods), so a card never shows a raw id or silently drops a missing item. */
export const EXTRA_NAMES: Readonly<Record<string, string>> = {
  'custom:custard': 'كاسترد', 'custom:bechamel': 'بشاميل', 'custom:kecap_manis': 'كيتشاب مانيس', 'custom:dried_lime': 'ليمون أسود مجفف', 'custom:corn': 'ذرة',
  'custom:sun_dried_tomato': 'طماطم مجففة', 'custom:pickled_carrot': 'جزر مخلل', 'custom:gochujang': 'جوتشوجانج', 'custom:coconut_milk': 'لبن جوز الهند',
  'custom:kimchi': 'كيمتشي', 'custom:pizza_dough': 'عجينة بيتزا', 'custom:teriyaki_sauce': 'صلصة تيرياكي', 'custom:pesto': 'بيستو', 'custom:peanut_butter': 'زبدة فول سوداني',
  turkey: 'ديك رومي', nori: 'ورق نوري', salmon: 'سلمون', artichoke: 'خرشوف', puff_pastry: 'عجينة مورقة (بف باستري)', cashew: 'كاجو', sushi_rice: 'أرز سوشي',
  lamb_ribs: 'ريش ضاني', mokhasi: 'مخاصي', beetroot: 'بنجر', green_fava: 'فول أخضر', crab_sticks: 'كراب ستيك (عيدان كابوريا)', lamb_leg: 'فخذة ضاني',
};
// A bought product the library carries has a real Arabic name (src/contract/productAliases.ts), so the card says «ناقصك
// كيمتشي» instead of showing a Latin id (Ibrahim 2026-12-11 via main: the missing product is named on the card).
const nameOfId = (id: string): string => getById(id)?.nameAr || EXTRA_NAMES[id] || PRODUCT_NAMES[id] || (id.startsWith('custom:') ? id.slice(7) : '');
/** A pick also counts as its family for finding dishes: tilapia is a fish pick, beef a lamb pick (the card then names the swap). */
export const expandPicks = (keys: string[]): Set<string> => new Set(keys.flatMap((k) => [k, ...familyOf(k)]));
/** What the cook has that can stand in for a missing id: the dish's own reviewed swap first, else a same-family item. */
export type Standin = { text: string } | { id: string } | undefined;
export const standinFor = (e: LibraryIndexEntry, id: string, have: ReadonlySet<string>): Standin => {
  const nm = normalizeText(nameOfId(id));
  const own = nm && e.swaps?.find((s) => { const f = normalizeText(s.for); return f === nm || f.split(' ').map(stripArticle)[0] === stripArticle(nm); });
  if (own) return { text: own.text };
  // A dish may name its own accepted alternative for one core id (Ibrahim 2026-12-07 via main: كفتة دجاج مشوية بالزبادي is
  // فراخ مفرومة, and لحمة مفرومة works in it too - a pair, not a replacement). The dish's own alternate beats the family,
  // so the pair stays on the one dish the owner asked about and never widens a family.
  const alt = e.alts?.find((a) => a.for === id)?.ids.find((x) => have.has(x));
  if (alt) return { id: alt };
  const f = familyOf(id).find((x) => x !== id && have.has(x));
  return f ? { id: f } : undefined;
};
/** Core ids the cook lacks, each with its stand-in when there is one. */
/** «مفروغ منهم» (Ibrahim 11 Dec 2026, via main): tomato and onion are taken for granted in every kitchen, so a dish that
 *  lists them is not missing them - except the dishes whose own name is built on them (محشي طماطم، شوربة بصل فرنسية), which
 *  still need the real thing. They keep their catalog role, so picking them still counts as a pick and returns dishes. */
export const ASSUMED_IDS = ['tomato', 'onion'] as const;
export const haveFor = (e: LibraryIndexEntry, have: ReadonlySet<string>): ReadonlySet<string> => {
  let out: Set<string> | null = null;
  for (const id of ASSUMED_IDS) {
    if (have.has(id) || inHead(e.name, id)) continue;
    out = out ?? new Set(have);
    out.add(id);
  }
  // A named fish counts as «سمك» (Ibrahim 2026-12-12 via main): FISH_IDS is the family, so بوري alone satisfies a dish whose
  // group is the fish family. Data only, src/contract/genericStandins.ts.
  if (FISH_IDS.some((id) => (out ?? have).has(id)) && !(out ?? have).has('fish')) { out = out ?? new Set(have); out.add('fish'); }
  // One forgiving «سمك» stands in for every named fish (Ibrahim 2026-12-11, confirmed via main): src/contract/genericStandins.ts.
  for (const [generic, ids] of Object.entries(GENERIC_STANDINS)) {
    if (!(out ?? have).has(generic)) continue;
    for (const id of ids) { out = out ?? new Set(have); out.add(id); }
  }
  // A home-made sauce the dish carries is here when its bases are (Ibrahim 2026-12-11, via main): the cook who has milk and
  // flour can make the بشاميل, so the dish is not missing it. One map in src/contract/sauceBases.ts, data only.
  for (const id of e.coreIds) {
    const bases = DERIVED_BASES[id];
    if (!bases || (out ?? have).has(id)) continue;
    if (bases.every((b) => (out ?? have).has(b))) { out = out ?? new Set(have); out.add(id); }
  }
  return out ?? have;
};

/** Ibrahim 2026-12-11 (via main): some dishes are defined by a GROUP, not a list. «شوربة خضار», «خضار مشوية», «صينية خضار»,
 *  «طاجن خضار», «كاري خضار» and «بيتزا خضار» need any ONE vegetable, and the one the cook has stands in for the dish's own
 *  vegetable ids. public/library/any-of.json is the data (carried into the index as `anyOf`); nothing here is a special case. */
export const ANY_OF_ID = 'any-of';
const ANY_OF_LABEL = 'خضار (أي نوع)';
export const anyOfOf = (e: LibraryIndexEntry): readonly string[] => e.anyOf ?? [];
/** true when the dish has no group, or one of the group is here */
export const anyOfOk = (e: LibraryIndexEntry, have: ReadonlySet<string>): boolean => {
  const g = anyOfOf(e);
  return !g.length || g.some((id) => have.has(id));
};
/** The ids this dish is still missing: its core minus the group ids once one of the group is here (one vegetable covers the
 *  vegetable part), and the group itself as ONE missing item when none of it is here. */
export const missingIds = (e: LibraryIndexEntry, have: ReadonlySet<string>): string[] => {
  const h = haveFor(e, have);
  const g = anyOfOf(e);
  const ok = anyOfOk(e, h);
  // A bought sauce is a NOTE, never a missing item (Ibrahim 2026-12-11 via main: if it cannot hide a dish it must not sink it
  // in the ranking either). It is named on the card by advisoryNotes below and counted nowhere.
  const out = e.coreIds.filter((id) => !h.has(id) && !ADVISORY_PRODUCTS.has(id) && !(ok && g.includes(id)));
  return ok || !g.length ? out : [...out, ANY_OF_ID];
};
/** The bought sauces this dish carries and the fridge does not have: a note on the card, nothing more. */
export const advisoryNotes = (e: LibraryIndexEntry, have: ReadonlySet<string>): string[] => {
  const h = haveFor(e, have);
  return e.coreIds.filter((id) => ADVISORY_PRODUCTS.has(id) && !h.has(id));
};
export const missingList = (e: LibraryIndexEntry, have: ReadonlySet<string>): { id: string; standin: Standin }[] =>
  missingIds(e, have).map((id) => ({ id, standin: standinFor(e, id, have) }));
/** True when a defining id is absent and nothing stands in for it, or when the dish's group has nothing in it: the only
 *  reasons a dish is hidden. */
export const hiddenFor = (e: LibraryIndexEntry, have: ReadonlySet<string>): boolean => {
  const h = haveFor(e, have);
  const g = anyOfOf(e);
  const ok = anyOfOk(e, h);
  // Ibrahim 2026-12-12 (via main): a dish defined by a group is open when ANY one of the group is here. A named fish (بوري،
  // بلطي، رنجة، ماكريل، سلمون، سبيط) opens the general fish dishes, and tuna and shrimp count as fish too. The group id in the
  // defining list is covered by whichever member the cook has, so it is not a second, literal requirement.
  // A bought sauce is advisory, never blocking (Ibrahim 2026-12-11): the dish shows and the card names it as missing.
  // main 2026-12-14: only a stand-in the cook actually HAS excuses a missing defining id. A dish's own swap TEXT is advice
  // about what cut to buy («لحمة كتف أو بتلو»), not something in the kitchen - it used to un-hide كباب مشوي on an empty fridge.
  const standinInStock = (id: string): boolean => { const st = standinFor(e, id, have); return !!st && 'id' in st; };
  return !ok || defOf(e).some((id) => !h.has(id) && !(ok && g.includes(id)) && !standinInStock(id) && !ADVISORY_PRODUCTS.has(id));
};
/** 0 ready, 1 missing 1-2, 2 missing 3+. */
export const zoneOf = (n: number): 0 | 1 | 2 => (n === 0 ? 0 : n <= 2 ? 1 : 2);
/** Labels for the card: «فراخ (ممكن لحمة بدلها)». Names already in the dish title are kept (a swapped title food is still missing). */
export const missingLabels = (e: LibraryIndexEntry, have: ReadonlySet<string>): string[] => {
  const labels = missingList(e, have).flatMap(({ id, standin }) => {
    if (id === ANY_OF_ID) return [ANY_OF_LABEL];
    const nm = nameOfId(id);
    if (!nm) return [];
    if (!standin) return [nm];
    return ['text' in standin ? `${nm} (${standin.text})` : `${nm} (ممكن ${nameOfId(standin.id)} بدلها)`];
  });
  // the bought sauce is still named, it just never counts (see advisoryNotes)
  return [...labels, ...advisoryNotes(e, have).map(nameOfId).filter((n) => !!n)];
};
/** Stable zone order for a served list: ready, then 1-2 missing, then 3+ (fewest missing first). With 2+ picks the dish using more picks comes first inside its zone. */
/** How suitable the dish is for the meal, out of 100 (Ibrahim 2026-12-12, final): the dish of this meal 100, the nearest
 *  meal 60, another meal 20. Nothing about the cook's ingredients is in this number - he refused a usage component
 *  explicitly - so readiness enters only as the flat penalty below, and a dish of another meal is kept at the end. */
export const MEAL_FIT = { own: 100, near: 60, other: 20 } as const;
export const MISSING_PENALTY = { one: 10, two: 20 } as const;

/** The served order's score: meal fit minus 10 for one missing non-essential ingredient, 20 for two or more. A dish missing
 *  its essential part never reaches this function (hiddenFor drops it). */
export function fitScore(e: LibraryIndexEntry, meal: Context['mealType'], have: ReadonlySet<string>): number {
  const rank = meal && meal !== 'any' ? mealRankOf(e, meal) : 0;
  const base = rank === 0 ? MEAL_FIT.own : rank === 1 ? MEAL_FIT.near : MEAL_FIT.other;
  const m = missingIds(e, have).length;
  return base - (m >= 2 ? MISSING_PENALTY.two : m === 1 ? MISSING_PENALTY.one : 0);
}

/** The order (Ibrahim 2026-12-12, final): another meal's dish at the end, then the score after the discount, descending, a
 *  missing dish allowed to beat a ready one when its score is higher. The tie between two dishes of the same score is no
 *  longer the id alone (Ibrahim 2026-12-13, via main, approved after the 100-fridge measurement): every ready dish of the
 *  meal scores exactly 100, so the id made the visible order alphabetical - 59 of 100 real fridges led with an African dish
 *  while an Egyptian one was ready, a dish using one pick led over a dish using two, and the picked protein was absent from
 *  the first card in 19 of 81 cases. The tie now reads, in this order:
 *    1. the dish uses the protein the cook picked (a yes/no, not a ratio);
 *    2. the nearer cuisine (tasteRank: Egyptian and Arab before international - the taste signal scoreDish already carried
 *       and this sort used to throw away);
 *    3. a dinner soup never leads while an Egyptian non-soup dish is ready (the QA-4 rule, MEAL_SPREAD's own note);
 *    4. a "complete plate": the dish uses the picked protein AND a picked starch (rice, pasta, bread, potato);
 *    5. the id, for stability only.
 *  The score itself is untouched: meal fit minus the missing discount. The number of picks and any "usage share" stay out of
 *  it (Ibrahim 2026-12-12): step 4 is a yes/no about one protein and one starch, not a count. */
const STARCH_IDS: ReadonlySet<string> = new Set(['rice', 'pasta', 'bread', 'potato']);
/** The order a served dish carries, as an explicit tuple so the sort and any test that measures it read the same rule.
 *  2026-12-14 (Ibrahim via main): the picked protein and the complete plate are tie-breaks inside this key - the meal fit
 *  still decides, and a sandwich, a salad or a dip never leads while a complete plate is on the table. */
export type ZoneKey = { off: number; s: number; tier: number; protein: number; taste: number; soupLead: number; plate: number };
export function zoneKeys<T extends LibraryIndexEntry>(list: readonly T[], have: ReadonlySet<string>, sel: ReadonlySet<string>, meal?: Context['mealType']): Map<string, ZoneKey> {
  // a dinner soup may only lead when nothing Egyptian and non-soup is ready (MEAL_SPREAD's own rule, QA 4 2026-12-05)
  const egyptianNonSoupReady = list.some((e) => e.dishType !== 'soup' && tasteRank(e.cuisine) >= 2 && missingIds(e, have).length === 0);
  // the picked proteins, from the helper the closest-list path already uses (isPickProtein keeps legumes out)
  const proteins = pickedProteins(sel);
  return new Map(list.map((e) => {
    const protein = proteins.length && usesPickedProtein(e, proteins) ? 1 : 0;
    const soupLead = meal === 'dinner' && e.dishType === 'soup' && egyptianNonSoupReady ? 0 : 1;
    const plate = protein && (e.allIds ?? e.coreIds).some((id) => STARCH_IDS.has(id) && sel.has(id)) ? 1 : 0;
    // Ibrahim via main 2026-12-14: a sandwich, a salad or a dip never leads while a complete plate is available.
    // 0 = complete plate (picked protein + picked starch), 1 = any other cooked dish, 2 = sandwich/salad/dip.
    const kind = e.dishType === 'sandwich' || e.dishType === 'salad' || e.dishType === 'dip' ? 2 : 1;
    const tier = plate ? 0 : kind;
    return [e.id, { off: meal ? Number(mealRankOf(e, meal) > 1) : 0, s: -fitScore(e, meal, have), tier, protein, taste: tasteRank(e.cuisine), soupLead, plate }] as const;
  }));
}
export const zoneCompare = (x: ZoneKey, y: ZoneKey): number =>
  x.off - y.off || x.s - y.s || x.tier - y.tier || y.protein - x.protein || y.taste - x.taste || y.soupLead - x.soupLead || y.plate - x.plate;
export function zoneSort<T extends LibraryIndexEntry>(list: T[], have: ReadonlySet<string>, sel: ReadonlySet<string>, meal?: Context['mealType']): T[] {
  const key = zoneKeys(list, have, sel, meal);
  return [...list].sort((a, b) => zoneCompare(key.get(a.id)!, key.get(b.id)!) || a.id.localeCompare(b.id));
}

export const haveSet = (ctx: Context): Set<string> => new Set([...ctx.selected.map((s) => s.key), ...PANTRY_IDS, ...ctx.pantryKeys]);

/** «سفرة» meal fit: one family list per meal, and a RANKING signal only (main 2026-12-06). Nothing is removed for not being
 *  a hearty dish - dishes of the meal's own families come first and the rest follow below. Breakfast has its own list, so a
 *  spread can lead with eggs, an omelette or a shakshuka; lunch keeps the hearty families; dinner keeps the light ones. */
const MEAL_SPREAD: Record<string, string[]> = {
  breakfast: ['eggs', 'legumes', 'dairy', 'bread', 'pastry', 'dip', 'salad', 'sandwich'],
  lunch: ['stew', 'rice', 'grill', 'stuffed', 'fish', 'pasta', 'legumes'],
  // dinner keeps the light-but-filling families. Soup is deliberately NOT an anchor: a spread anchor is the dish the meal is
  // built around, and QA 4 (2026-12-05) was a dinner of عدس+رز+بصل led by soups while nine ready rice and legume dishes waited.
  // Soup still shows in the list, ranked below the anchors (main 2026-12-06: decided from the family list, not from the test).
  dinner: ['rice', 'stew', 'grill', 'fish', 'pasta', 'legumes', 'stuffed', 'sandwich', 'eggs', 'dip', 'salad', 'side', 'pastry', 'generic'],
};
const spreadFit = (e: LibraryIndexEntry, meal: Context['mealType']): boolean => {
  const list = MEAL_SPREAD[meal ?? 'any'] ?? MEAL_SPREAD.lunch!;
  if (!list.includes(e.dishType ?? '')) return false;
  if (meal !== 'breakfast' && (e.mealTypes ?? []).length && (e.mealTypes ?? []).every((m) => m === 'snack' || m === 'breakfast')) return false;
  return true;
};
/** the old name, so the call sites that remain read the same thing */
const spreadAnchorOk = spreadFit;

/** Meal fit: a classified dish must list the requested meal; an unclassified one (no mealTypes) is allowed but ranked last. 'any' = no filter. */
/** Sweets and desserts. The type test and the word list live in src/lib/library/dessertRule.ts so the fridge, the surprise
 *  and the meal routes cannot disagree about what counts as one.
 *  Owner rule 2026-12-05: a dessert is a name-search dish only, so with DESSERTS_IN_MEALS off it is offered for no meal at
 *  all. A dessert the cook NAMES (typed كنافة, or a pick its name carries) is still honoured - see namedSweet in pool(). */
const isSweet = (e: LibraryIndexEntry): boolean => isDessertDish(e);
/** May a dessert be offered for this meal at all? Owner 2026-12-05: only with the switch on, and then only for فطار,
 *  «لقمة خفيفة» and «أي وقت», which is what the app did before the rule. */
const sweetMealAllowed = (meal: Context['mealType']): boolean =>
  DESSERTS_IN_MEALS && (meal === 'breakfast' || meal === 'snack' || meal === 'any');
/** The cook NAMED this sweet: a picked word is the dish's own head word (كنافة -> «كنافة بالكريمة»), never a pantry word
 *  that merely sits inside the name («دقيق» in «عصيدة دقيق باللبن»). Owner 2026-12-05: with DESSERTS_IN_MEALS off this is
 *  the only way a dessert reaches a meal route - the cook asked for it by name, which is the name search by another door. */
export const namesSweet = (e: LibraryIndexEntry, words: readonly string[]): boolean => {
  const head = stripArticle(normalizeText(e.name).split(' ')[0] ?? '');
  const full = normalizeText(e.name);
  return words.some((k) => { const p = stripArticle(normalizeText(k)); return p.length >= 3 && (head === p || full === p); });
};
/** QA 4 2026-12-05: a honey-sweet pastry or a breakfast-only sweet dish is a dessert in everything but its tag - dinner
 *  دقيق+لبن+شوفان came back with كريب باللبن والعسل and فطير بالجبنة والعسل. A savoury honeyed main (تاكوس لحمة بالعسل)
 *  is untouched: only pastry and breakfast/snack dishes take this rule. */
/* owner 2026-12-05, via main: the meal routes ask the same question the dessert family asks. There used to be a second
   opinion here - a name regex (/عسل|سكر|شربات|قطر|كراميل|شوكولات/) that made any pastry or breakfast/snack dish with a
   sweet word in its name a dessert. It dropped four honey breakfasts from every meal route (جبنة قريش بالعسل,
   فطير بالجبنة والعسل, كريب باللبن والعسل, شوفان باللبن والعسل) - none of them in the owner's dessert family, and two of
   which could then never be reached from their own ingredients. One rule now: isDessertDish. */
const sweetLike = (e: LibraryIndexEntry): boolean => isDessertDish(e);
const mealOk = (e: LibraryIndexEntry, meal: Context['mealType']): boolean => {
  if (!DESSERTS_IN_MEALS && isSweet(e)) return false;
  if (isSweet(e) && meal && meal !== 'any' && meal !== 'breakfast' && meal !== 'snack') return false;
  return !meal || meal === 'any' || !e.mealTypes || e.mealTypes.includes(meal);
};

/** A dish may be offered with something missing only when every missing core item is MINOR.
 *  Rule (owner, via main): a missing PRIMARY ingredient rules the dish out. Primary = the protein, the starchy base (rice, pasta, bread, flour),
 *  anything named in the dish's own title, and any custom/unknown id. Minor = everything else the dish lists as core: pantry items, spices,
 *  dairy and cream, nuts and dried fruit, sauces, and vegetables the title does not name (yogurt in a shawarma, raisins, a missing spice). */
const inTitle = (name: string, id: string): boolean => {
  const c = CATALOG.find((x) => x.id === id);
  if (!c) return false;
  const t = normalizeText(name);
  return [c.nameAr, ...c.aliases].some((w) => { const n = normalizeText(w); return n.length >= 3 && t.includes(n.startsWith('ال') ? n.slice(2) : n); });
};

/** `coverage` is the share of the dish's own core ingredients the cook actually has: the honest measure of
 *  "how much of this dish is already in the kitchen" (main 2026-12-03: rank by it, and never surface a dish
 *  where most of it is missing). */
export type Cand = { e: LibraryIndexEntry; missing: number; used: number; coverage: number };
/** Share of the dish the cook can actually put on the table: its whole ingredient list when the index knows it
 *  (allIds), else its core. Pantry staples are already in `have`, so a dish is not punished for salt and cumin. */
const coverageOf = (e: LibraryIndexEntry, have: Set<string>): number => {
  const all = e.allIds?.length ? e.allIds : e.coreIds;
  return all.length ? all.filter((id) => have.has(id)).length / all.length : 0;
};
/** Below this share of the dish the cook has, the dish is not offered as a match at all. */
export const MIN_COVERAGE = 0; // no hidden percentage rule: hidden only by hiddenFor()
/** Rank: fame inside the meal (never `reviewed`: that only means a source URL is on file), then fewest missing, then not
 *  recently served, then richer use of the selection (more selected items in the dish),
 *  then classified before unclassified, then index order (stable). */
function rank(cands: Cand[], ctx: Context): Cand[] {
  const idx = new Map(cands.map((c, n) => [c.e.id, n]));
  // R10 (auditor 2026-12-04): a cold starter led a fish pick - سيفيتشي came back as the first suggestion for سمك.
  // When the cook picks a protein, a salad or a dip is never the dish to lead with; it stays in the list, below the
  // cooked dishes. With no protein in the pick (a salad of vegetables) nothing is demoted.
  const proteinPicked = pickedProteins(new Set(ctx.selected.map((s) => s.key))).length > 0;
  const starter = (e: LibraryIndexEntry): number => Number(proteinPicked && (e.dishType === 'salad' || e.dishType === 'dip'));
  return [...cands].sort((a, b) =>
    iconRank(b.e.id) - iconRank(a.e.id)
    || Number(!mealOk(a.e, ctx.mealType)) - Number(!mealOk(b.e, ctx.mealType)) // a dish of the meal the cook chose leads
    || starter(a.e) - starter(b.e)
    || a.missing - b.missing
    || b.coverage - a.coverage
    || b.used - a.used
    || Number(!a.e.mealTypes) - Number(!b.e.mealTypes)
    || idx.get(a.e.id)! - idx.get(b.e.id)!);
}
const typeOf = (e: LibraryIndexEntry): string => e.dishType ?? 'generic';
/** How far a dish sits from the meal the cook chose: 0 = this meal (or unclassified), 1 = the nearest meal, 2 = another one. */
const NEAR_MEAL: Record<string, string[]> = { dinner: ['lunch', 'snack'], lunch: ['dinner', 'snack'], breakfast: ['snack'], snack: ['breakfast', 'dinner', 'lunch'] };
export const mealRankOf = (e: LibraryIndexEntry, meal: Context['mealType']): number => {
  const ms = (e.mealTypes ?? []).filter((m) => (m as string) !== 'pickles');
  if (!ms.length || ms.includes(meal as never)) return 0;
  return (NEAR_MEAL[meal ?? ''] ?? []).some((m) => ms.includes(m as never)) ? 1 : 2;
};
/** Main ruling 2026-12-05 (QA 4): a dish of another meal never sits in the served list while a dish of this meal (or the
 *  nearest one) is there. When neither has anything, the answer stands rather than emptying the screen. */
const narrowToMeal = <T extends { e: LibraryIndexEntry }>(list: T[], meal: Context['mealType']): T[] => {
  // Ibrahim 2026-12-12 (via main): a dish of another meal is never removed any more - it moves to the end of the results.
  // The order (zoneSort) already sorts by the off-meal flag, so this only has to stop dropping them.
  if (!meal || meal === 'any') return list;
  const near = list.filter((c) => mealRankOf(c.e, meal) <= 1);
  const far = list.filter((c) => mealRankOf(c.e, meal) > 1);
  return far.length ? [...near, ...far] : list;
};
/** Exclusion key: the name with punctuation and brackets dropped. The client sends back the names it was served, and
 *  sanitizeName strips brackets, so «أرز كون بويو (أرز أصفر بالفراخ)» came back as «أرز كون بويو أرز أصفر بالفراخ» and the
 *  dish was served again on the next «غيرهم» (QA step 3, exhaustion). */
export const exclusionKey = (s: string): string => normalizeText(s).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
/** What may be offered for the requested meal: a sweet never is (unless the cook asked for فطار or سناك), and a dish
 *  outside the meal must at least have one of the picks in its CORE. Fewer sensible dishes beat a full list of junk. */
const sensibleOutside = (e: LibraryIndexEntry, ctx: Context, sel: ReadonlySet<string>): boolean => {
  const sweetOk = sweetMealAllowed(ctx.mealType);
  if (isSweet(e) && !sweetOk) return false;
  return mealOk(e, ctx.mealType) || e.coreIds.some((id) => sel.has(id));
};

/** The Cairo day as a seed: the same fridge gives a different order tomorrow, and everyone gets the same order
 *  on the same day (no per-request randomness to debug or to make results feel arbitrary). */
export function daySeed(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const day = `${get('year')}-${get('month')}-${get('day')}`;
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 100000;
  return h;
}
/** Rotate inside bands of equal fit (main 2026-12-03): variety never lets a weaker dish jump a stronger one,
 *  because only dishes that tie on reviewed/missing/recent/used swap places. */
function rotateBands(ranked: Cand[], seed: number): Cand[] {
  // Ibrahim via main 2026-12-14: the day's rotation is bound to the date. What was already shown on the phone is no longer
  // an ordering key, so the same fridge on the same step serves the same fifteen in the same order however often it is opened.
  const key = (c: Cand) => `${Number(c.e.reviewed)}|${c.missing}|${c.used}`;
  const out: Cand[] = [];
  let i = 0;
  while (i < ranked.length) {
    const k = key(ranked[i]!);
    let j = i;
    while (j < ranked.length && key(ranked[j]!) === k) j++;
    const band = ranked.slice(i, j);
    const start = band.length ? ((seed % band.length) + band.length) % band.length : 0;
    out.push(...band.slice(start), ...band.slice(0, start));
    i = j;
  }
  return out;
}
/** Ranking with the day's rotation applied. Use this anywhere the cook sees an ordered list. */
export function rankForDay(cands: Cand[], ctx: Context, seed: number = daySeed()): Cand[] {
  return rotateBands(rank(cands, ctx), seed);
}

/** The Cairo day NUMBER (days since 1970-01-01, Cairo's own date), so the served rotation advances exactly one step per
 *  day instead of jumping at random. */
export function cairoDayNumber(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return Math.floor(Date.UTC(get('year'), get('month') - 1, get('day')) / 86_400_000);
}

/** How many dishes of a group the day rotation draws from (owner rule 2026-12-08, via main). */
export const ROTATION_WINDOW = 12;

/** The day's served order (owner rule, Ibrahim via main 2026-12-08):
 *   - a band is a completeness band - ready, then missing one, then missing two - and a dish NEVER leaves its band;
 *   - inside a band the meal fit leads (breakfast dishes first for breakfast), and the rotation never crosses it either;
 *   - inside one (band, meal fit) group the top ROTATION_WINDOW dishes take turns: the day's three start at a position
 *     that moves by a step coprime with the group, so the same fridge does not read the same three dishes on days two
 *     and three, every dish of the group gets its turn (nothing is buried for ever), and the three are put back in the
 *     group's own order (protein grams, then picks used, then the shorter dish) before they are served.
 *  A group of three or fewer has nothing to rotate: it is left exactly as it is. */
export function rotateForDay<T extends LibraryIndexEntry>(list: T[], ctx: Context, have: ReadonlySet<string>, now: Date = new Date()): T[] {
  if (list.length < 4) return list;
  const keyOf = (e: LibraryIndexEntry): string => `${e.coreIds.filter((id) => !haveFor(e, have).has(id)).length}|${mealRankOf(e, ctx.mealType)}`;
  const groups: T[][] = [];
  const byKey = new Map<string, T[]>();
  for (const e of list) {
    const k = keyOf(e);
    let g = byKey.get(k);
    if (!g) { g = []; byKey.set(k, g); groups.push(g); }
    g.push(e);
  }
  // the device's own counter wins when it sends one: the rotation moves with the cook's use, not with the clock
  const day = ctx.rotation ?? cairoDayNumber(now);
  const out: T[] = [];
  for (const g of groups) {
    const size = Math.min(ROTATION_WINDOW, g.length);
    if (size < 4) { out.push(...g); continue; }
    // The day's three are one whole run of three inside the group's own order, so the served page is always a contiguous
    // run of the ranking (protein grams still descend inside it) and the run moves one place every day. When the runs of
    // the window are used up, the window itself slides one place, so a small group does not fall back to two alternating
    // pages (the defect the old 6-of-12 window had) and no dish of the group stays buried.
    const runs = Math.max(1, Math.floor(size / 3));
    const run = ((day % runs) + runs) % runs;
    const cycle = Math.floor(day / runs);
    const slide = ((cycle % Math.max(1, size - 2)) + Math.max(1, size - 2)) % Math.max(1, size - 2);
    const start = (slide + run * 3) % Math.max(1, size - 2); // every start keeps a whole run of three inside the group
    const page = g.slice(start, start + 3);
    const taken = new Set(page);
    out.push(...page, ...g.filter((e) => !taken.has(e)));
  }
  return out;
}
/** One dish per pick wins over a second dish of the same pick (main decision 2026-12-05, QA): the first dish stays first;
 *  for every pick it does not already answer, the best READY dish of that pick moves up. Ready only, so a near miss never
 *  displaces a dish the cook can cook now, and the zone order still decides which dish is best. Shared by the server and by
 *  the phone's offline path, so both serve the same page (Ibrahim 11 Dec 2026: parity). */
export function spreadReady<T extends LibraryIndexEntry>(list: T[], readyIds: ReadonlySet<string>, picks: ReadonlySet<string>): T[] {
  if (picks.size < 2 || list.length < 2) return list;
  const idsOf = (e: T) => e.allIds ?? e.coreIds;
  const out: T[] = [list[0]!];
  const used = new Set<string>([list[0]!.id]);
  const covered = new Set(idsOf(list[0]!).filter((id) => picks.has(id)));
  for (const p of [...picks]) {
    if (covered.has(p)) continue;
    const readyOne = list.find((e) => !used.has(e.id) && readyIds.has(e.id) && idsOf(e).includes(p));
    const next = readyOne ?? list.find((e) => !used.has(e.id) && idsOf(e).includes(p));
    if (next) { out.push(next); used.add(next.id); for (const id of idsOf(next)) if (picks.has(id)) covered.add(id); }
  }
  return out.concat(list.filter((e) => !used.has(e.id)));
}
/** One stable sort on the FINISHED list (main 2026-12-06, the user's own spec): grouping first (missing ascending), then
 *  meal fit, then protein grams descending, then picks used descending, then minutes ascending. Equal keys keep the
 *  spread's order (Array#sort is stable), so the spread can never leave the bands interleaved. Shared with the phone. */
export function settle<T extends LibraryIndexEntry>(list: T[], have: ReadonlySet<string>, picks: ReadonlySet<string>, mealType: Context['mealType']): T[] {
  const key = (e: T) => {
    // the score already carries the 10/20 discount for a dish missing a non-defining ingredient (scoring.scoreDish)
    return { mr: mealRankOf(e, mealType), sc: scoreDish(e, have, picks).score };
  };
  const ks = new Map(list.map((e) => [e, key(e)]));
  // Ibrahim 2026-12-11 (via main): two keys and nothing else - meal fit, then the score after the discount. Protein grams,
  // picks used and minutes are out of the order. The id is the fixed tiebreak, so the same fridge on the same step gives
  // the same page character for character, whatever order the pool arrived in.
  return [...list].sort((a, b) => {
    const x = ks.get(a)!, y = ks.get(b)!;
    return x.mr - y.mr || y.sc - x.sc || a.id.localeCompare(b.id);
  });
}
/** Greedy diversity: take the best-ranked dish of each not-yet-used dish family first; only when families run out repeat one. */
export function diversify(ranked: Cand[], limit: number, avoidTypes: Set<string> = new Set()): LibraryIndexEntry[] {
  const out: LibraryIndexEntry[] = []; const used = new Set(avoidTypes);
  for (const c of ranked) { if (out.length >= limit) break; if (!used.has(typeOf(c.e))) { out.push(c.e); used.add(typeOf(c.e)); } }
  for (const c of ranked) { if (out.length >= limit) break; if (!out.includes(c.e)) out.push(c.e); }
  return out;
}

/** The candidate pool for a pick. Meal fit comes first: any dish of the meal that uses a pick keeps the strict pool, so
 *  results still match the meal the cook chose. The filter widens to the whole library only when it would otherwise
 *  answer «مفيش أكلة» - either the meal pool is empty, or no dish of that meal uses any of the picks (shrimp has five
 *  dishes and none of them is tagged dinner). The ranking still prefers dishes that fit the meal. */
const MIN_POOL = 1;
const pool = (ctx: Context, index: LibraryIndexEntry[], serveUnreviewed: boolean, hearty = false, includeHidden = false): LibraryIndexEntry[] => {
  const excluded = new Set(ctx.excluded.map(exclusionKey));
  const sel = expandPicks(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  // A sweet is never offered for غدا or عشا, not even when the pool widens to other meals: «دقيق» for lunch used to come
  // back with شباكية. A pick that NAMES the sweet is an explicit ask and is honoured (the cook typed كنافة).
  const sweetOk = sweetMealAllowed(ctx.mealType);
  // A pick NAMES the sweet only when it is the dish's own head word (كنافة -> «كنافة بالكريمة»). A pantry word that merely
  // appears inside the name («دقيق» in «عصيدة دقيق باللبن») is not an ask for a dessert: that is how dinner دقيق+لبن+شوفان
  // came back with عصيدة for a main meal (QA 4 2026-12-05).
  // Ibrahim 2026-12-06: desserts are found by the dish-name search ONLY. A pick that carries a dessert's head word no longer
  // brings it into a meal pool or the fridge flow (namesSweet/typed stay for reference, they decide nothing now).
  const namedSweet = (_e: LibraryIndexEntry): boolean => false;
  const have = haveSet(ctx);
  // a dish hidden for this cook (a defining ingredient missing, no swap) never counts when deciding whether the meal pool is empty
  // includeHidden: only the AI-down fallback asks for it - a dish whose defining part is missing is labelled there, not dropped
  const base = index.filter((e) => serveable(e) && allowed(e, serveUnreviewed) && (includeHidden || !hiddenFor(e, have)) && !excluded.has(exclusionKey(e.name)) && (!sweetLike(e) || sweetOk || namedSweet(e)));
  // a named sweet also overrides the meal tag: كنافة typed at lunch is the cook's ask, not a lunch idea
  const strict = base.filter((e) => mealOk(e, ctx.mealType) || namedSweet(e));
  if (!ctx.mealType || ctx.mealType === 'any') return strict;
  // Main ruling 2026-12-05 (owner's morning authority): the widened pool still answers, but never with a dessert for a main
  // meal, and a dish of the nearest meal comes first. A dessert the cook named is still honoured (namedSweet above).
  const meal: NonNullable<Context['mealType']> = ctx.mealType;
  const mealRank = (e: LibraryIndexEntry): number => mealRankOf(e, meal);
  // A widened pool never answers a main meal with a dessert (QA 4 2026-12-05: dinner دقيق+لبن+شوفان came back with عصيدة),
  // and the dish of the meal the cook chose leads, then the nearest meal. Narrowing away the other meals happens where the
  // served list is assembled (narrowToMeal), after the pick filters: doing it here dropped the only labneh dish at dinner.
  const widened = (list: LibraryIndexEntry[]): LibraryIndexEntry[] =>
    list.filter((e) => !sweetLike(e) || namedSweet(e)).slice().sort((a, b) => mealRank(a) - mealRank(b));
  // «سفرة» (QA 4 2026-12-05): the strict pool for dinner held only soups, so a hearty request fell out of the pool and
  // came back as soup-with-a-note while nine ready rice and legume dishes sat one press away. A spread is a hearty
  // family, so widening happens INSIDE the hearty families: this meal's hearty dishes first, then the nearest meal's.
  if (false && hearty) { // main 2026-12-06: no hearty-only pool any more; meal fit ranks, it never removes
    // The same tests the caller applies (it uses a pick, it uses every protein the cook picked, it is not hidden for a
    // defining missing ingredient): judging "this meal already has a hearty dish" on a looser set returned two dishes that
    // the caller then dropped, and the request fell back to the light pool with the «مفيش سفرة» note.
    const fits = (e: LibraryIndexEntry): boolean =>
      spreadAnchorOk(e, ctx.mealType) && (e.allIds ?? e.coreIds).some((id) => sel.has(id)) && !hiddenFor(e, have);
    const own = strict.filter(fits);
    if (own.length) return own;
    return widened(base.filter((e) => spreadAnchorOk(e, ctx.mealType)));
  }
  // the pick itself decides: widen for every pick this meal does not cover. Judged per pick, not for the whole set -
  // «جمبري + رز» at dinner used to widen on nothing, because the rice dishes satisfied "some strict dish uses a pick",
  // and the shrimp (five dishes, all lunch-tagged) was silently dropped: the cook got a rice dish with no shrimp in it.
  if (sel.size) {
    const ids = (e: LibraryIndexEntry) => e.allIds ?? e.coreIds;
    // A protein the cook picked is never stranded by the meal gate: the dishes of another meal that use it join the
    // pool (after the meal's own dishes, so meal fit still ranks first). Vegetables and carbs keep the old behaviour.
    // A dish "covers" a protein pick only when it is really about it: the protein is in its core AND the dish is centred
    // on it - the name says so, or (for eggs) the dish is an egg dish. دورو وات lists eggs in its core but is a chicken
    // stew, and it used to be the lunch answer for «بيض» (main: a protein pick must return dishes of it).
    const EGG_DISH = new Set(['eggs']);
    const centred = (e: LibraryIndexEntry, id: string): boolean => e.coreIds.includes(id) && (EGG_DISH.has(id) ? e.dishType === 'eggs' : inTitle(e.name, id)); // «بيضاء» contains «بيض», so eggs never go by title
    const centredOn = new Set([...sel].filter((id) => strict.some((e) => centred(e, id))));
    const proteinUncovered = [...sel].filter((id) => !centredOn.has(id) && getById(id)?.category === 'protein');
    if (proteinUncovered.length) {
      const extra = widened(base.filter((e) => !strict.includes(e) && ids(e).some((id) => proteinUncovered.includes(id))));
      if (extra.length) return strict.concat(extra);
    }
    // the pick itself decides: widen when NO dish of this meal uses any of the picks (shrimp has five dishes and not one
    // of them is tagged dinner, so a dinner pick used to come back empty even though the library had dishes for it)
    if (!strict.some((e) => ids(e).some((id) => sel.has(id)))) return widened(base);
  }
  // Main decision 2026-12-05 (QA 4): when the chosen meal has nothing READY for these picks but the nearest meal has,
  // the answer steps down to the nearest meal instead of offering only dishes the cook cannot cook now (dinner
  // عدس+رز+بصل had only dinner-tagged soups). A dish whose NAME carries one of the picks keeps precedence: سلطة طماطم
  // وخيار stays the answer for tomato + cucumber even though its yogurt is missing.
  if (sel.size && strict.length && !strict.some((e) => e.coreIds.every((id) => have.has(id))) && !strict.some((e) => (e.allIds ?? e.coreIds).some((id) => sel.has(id) && inTitle(e.name, id)))) {
    const nearReady = base.filter((e) => mealRank(e) === 1 && e.coreIds.every((id) => have.has(id)) && (e.allIds ?? e.coreIds).some((id) => sel.has(id)));
    if (nearReady.length) return [...strict, ...nearReady];
  }
  if (strict.length >= MIN_POOL) return strict;
  return widened(base);
};

/** Strong core match (owner rule): every core ingredient of the dish is available (selected or pantry); secondary differences tolerated.
 *  Fits the requested meal, avoids dish families already shown this round (excluded names) and dishes served recently, reviewed first.
 *  Excluded names are honoured. Deterministic. */
/** The served page (Ibrahim 2026-12-12, via main; the numbers he confirmed):
 *   - three cards a page, fifteen results at most, five pages;
 *   - the first five dishes of the ranked list are FIXED: they never move and they stay on the first three pages;
 *   - each step the last five of the fifteen leave and five new dishes enter;
 *   - the rotation pool is min(40, ranked dishes), so a big library never rotates over more than forty;
 *   - page one = the two best overall + the best of the new five; the other four new sit on pages two, three and four;
 *   - a dish of another meal is never removed: the order puts it at the end;
 *   - the tier never bends: a new dish is only hoisted over a fixed one inside the same band.
 *  The order inside the page stays a single function so the fit-score definition can change underneath it.
 *  Same meal + same step gives the same page in the same order; freshness only decides WHICH ten rotate in. */
export const SERVE_LIMIT = 15;
export const FIXED_COUNT = 3; // main 2026-12-12: three fixed, not five
export const POOL_LIMIT = 40;
export const STEP_CHURN = 5;

/** Ibrahim via main 2026-12-14 (point 6): two dishes built on the same protein AND the same starch are the same answer twice -
 *  كبسة فراخ and كبسة لحم on one page read as one dish. They are spread one per page (three to a page, as the stove shows
 *  them); whatever cannot find a page of its own goes to the end rather than sitting beside its twin. Nothing is dropped. */
export function spreadSimilar<T extends LibraryIndexEntry>(list: T[]): T[] {
  const keyOf = similarKey();
  const out: T[] = [];
  const rest = [...list];
  while (rest.length) {
    const used = new Set<string>();
    for (let i = out.length - (out.length % 3); i < out.length; i++) { const k = keyOf(out[i]!); if (k) used.add(k); }
    let pick = rest.findIndex((e) => { const k = keyOf(e); return !k || !used.has(k); });
    if (pick < 0) pick = 0; // every dish left is a twin of one already on this page: the rest keeps its own order
    out.push(rest.splice(pick, 1)[0]!);
  }
  return out;
}

/** The twin key: the dish's protein (the family a cook names) and its starch, both by id. Empty means «no twin». */
const similarKey = (): (<T extends LibraryIndexEntry>(e: T) => string) => (e) => {
  const ids = e.allIds?.length ? e.allIds : e.coreIds;
  const protein = ids.filter(isPickProtein).sort();
  if (!protein.length) return ''; // a dish with no protein of its own has no twin to spread
  const starch = ids.filter((id) => STARCH_IDS.has(id)).sort();
  return `${protein.join('+')}|${starch.join('+')}`;
};
/** Ibrahim via main 2026-12-14 (point 6, the membership half): no one protein+starch key takes more than `cap` of the
 *  fifteen while other dishes are still on the table. A breakfast fridge measured 8 فول dishes out of 15 with 23 other
 *  candidates waiting - spreading the order cannot fix that, the choice has to. The reserved best dishes are never touched:
 *  the swap walks the list from the END and skips anything in `reserved`, so the quota can only change the tail. When no
 *  spare with room is left the twin stays (a genuinely scarce library) rather than leaving a hole. */
export function capSimilar<T extends LibraryIndexEntry>(chosen: T[], spare: T[], cap: number, reserved: ReadonlySet<string> = new Set(), have?: ReadonlySet<string>, maxSwaps = Infinity, sameClass?: (e: T, c: T) => boolean): T[] {
  const twinOf = similarKey();
  // the cap counts the TYPE a cook names («فول», «سمك»), not the exact twin: two فول dishes on different starches still read
  // as the same answer twice. The page spread keeps using protein+starch; only the membership quota is by protein.
  // the type key includes the legumes: فول and عدس are proteins to a cook, even though a pick never treats them as one
  const keyOf = (e: T): string => {
    const ids = e.allIds?.length ? e.allIds : e.coreIds;
    return ids.filter((id) => getById(id)?.category === 'protein').sort().join('+');
  };
  const out = [...chosen];
  const count = new Map<string, number>();
  for (const e of out) { const k = keyOf(e); if (k) count.set(k, (count.get(k) ?? 0) + 1); }
  let swaps = 0;
  for (let i = out.length - 1; i >= 0; i--) {
    if (swaps >= maxSwaps) break; // the carry floor: every swap costs one dish of the page that came before
    const e = out[i]!;
    if (reserved.has(e.id)) continue;
    const k = keyOf(e);
    if (!k || (count.get(k) ?? 0) <= cap) continue;
    // a spare that is under the cap AND does not repeat a protein+starch already on the page first; only if there is none
    // does a merely under-cap spare do (so capping never creates a twin the spread would have to undo)
    // the swap never crosses a band: a ready dish is not replaced by a near miss (the owner's tier rule, 2026-12-04)
    const band = have ? (x: T): number => zoneOf(missingIds(x, have).length) : (): number => 0;
    // main 2026-12-14 (Ibrahim's catch on bfd0c69): the quota drew its replacements from the whole candidate list, and that
    // list carries other meals on purpose (they rank last as the fallback). A swap may never change the dish's class: a
    // breakfast page stays a breakfast page, so sameClass compares the meal fit of the dish leaving with the one arriving.
    const under = (c: T): boolean => { const kk = keyOf(c); return (!kk || (count.get(kk) ?? 0) < cap) && !out.includes(c) && band(c) === band(e) && (!sameClass || sameClass(e, c)); };
    const pageKeys = new Set(out.filter((x) => x !== e).map(twinOf).filter(Boolean));
    const preferred = spare.findIndex((c) => under(c) && (!twinOf(c) || !pageKeys.has(twinOf(c))));
    const j = preferred >= 0 ? preferred : spare.findIndex(under);
    if (j < 0) continue;
    count.set(k, (count.get(k) ?? 1) - 1);
    swaps++;
    const next = spare[j]!;
    out[i] = next;
    const nk = keyOf(next);
    if (nk) count.set(nk, (count.get(nk) ?? 0) + 1);
  }
  return out;
}

export function servePage<T extends LibraryIndexEntry>(list: T[], ctx: Context): T[] {
  const step = Math.max(0, ctx.rotation ?? 0);
  const held = new Set((ctx.held ?? []).map(normalizeText));
  const pool = list.filter((e) => !held.has(normalizeText(e.name))).slice(0, POOL_LIMIT);
  if (pool.length <= SERVE_LIMIT) return pool; // a short library serves everything it has, in its own order
  const fixed = pool.slice(0, FIXED_COUNT);
  const rotating = pool.slice(FIXED_COUNT);
  const span = Math.min(SERVE_LIMIT - FIXED_COUNT, rotating.length); // ten when the pool is deep enough
  const at = rotating.length ? (step * STEP_CHURN) % rotating.length : 0;
  const ring = <T2,>(arr: T2[], from: number, n: number): T2[] => {
    if (!arr.length) return [];
    const out: T2[] = [];
    for (let i = 0; i < Math.min(n, arr.length); i++) out.push(arr[(from + i) % arr.length]!);
    return out;
  };
  const window = ring(rotating, at, span);
  // the five that entered with this step: the last five of the window (for step 0, the five at its tail)
  // the five that entered with this step, in ranked order: page one shows the best of them
  const entered = window.slice(Math.max(0, window.length - STEP_CHURN));
  const rest = window.filter((e) => !entered.includes(e));
  // the page is composed in the order he specified; a missing dish may sit above a ready one, because the order is the
  // score after the discount now and nothing else (Ibrahim 2026-12-12, point 4)
  // Ibrahim via main 2026-12-14 (point 7), the layout he specified: the best five dishes sit across pages one to four with
  // the single best fixed in the first slot of page one, and the five that entered with this step are spread across the
  // pages instead of piling up at the end. Everything else fills the slots left over, in its own ranked order.
  const best = [...fixed, ...rest].filter((e): e is T => !!e);
  const layout = new Map<number, T>();
  const put = (slot: number, e: T | undefined) => { if (e && !layout.has(slot)) layout.set(slot, e); };
  put(0, best[0]); put(1, best[4]); put(2, entered[0]);
  put(3, best[1]); put(4, entered[1]);
  put(6, best[2]); put(7, entered[2]);
  put(9, best[3]); put(10, entered[3]);
  put(12, entered[4]);
  const placed = new Set([...layout.values()]);
  for (const e of [...best, ...rest, ...window, ...pool]) {
    if (placed.has(e)) continue;
    let slot = 0;
    while (layout.has(slot)) slot++;
    if (slot >= SERVE_LIMIT) break;
    layout.set(slot, e); placed.add(e);
  }
  const out: T[] = [];
  for (let i = 0; i < SERVE_LIMIT; i++) { const e = layout.get(i); if (e) out.push(e); }
  // point 6: the same protein on the same starch never shares a page, and no key takes more than a page's worth of the
  // fifteen while other dishes are still on the table. The best five keep their slots; the quota only reaches the tail.
  const fifteen = out.slice(0, SERVE_LIMIT);
  // Ibrahim via main 2026-12-14 (his call): diversity wins, with a carry floor of seven of fifteen. The ring carries ten, so
  // at most three swaps are allowed before the floor breaks; the quota then widens rather than the carry dropping below seven.
  const reserved = new Set(best.slice(0, 5).map((e) => e.id));
  const spare = [...window, ...rest, ...pool].filter((e) => !fifteen.includes(e));
  // the quota may only swap a dish for one of the same meal class: the candidate list carries other meals as a last-resort
  // fallback, and letting the quota reach them put «صينية فراخ» on a breakfast page (Ibrahim via main 2026-12-14).
  // the class is the dish's own meal tag (mealOk), not the spread family: «مكرونة بالصلصة» sits in the breakfast family but it
  // does not list فطار, and the owner counts it as a lunch dish on a breakfast page.
  const sameMeal = (e: T, c: T): boolean => mealOk(e, ctx.mealType) === mealOk(c, ctx.mealType);
  const capped = capSimilar(fifteen, spare, 3, reserved, haveSet(ctx), SERVE_LIMIT - 7 - STEP_CHURN, sameMeal);
  // Ibrahim via main 2026-12-14 (his correction): a dish outside the requested meal is allowed to answer, but it belongs at
  // the END of the page, never between the meal's own dishes. The layout above interleaves by rotation and the ranking puts
  // a famous dish first, so «فراخ بالأرز المعمر» used to sit third on a breakfast page. Order only: nothing is dropped, and
  // each group keeps its own spread so the page still has no twin.
  const inMeal = (e: T): boolean => !ctx.mealType || ctx.mealType === 'any' || mealOk(e, ctx.mealType);
  return [...spreadSimilar(capped.filter(inMeal)), ...spreadSimilar(capped.filter((e) => !inMeal(e)))];
}

/** Ibrahim via main 2026-12-14 (point 1): when the library has nothing more to show, the line names what to add instead of
 *  saying «مفيش غير دول». An ingredient qualifies when it is the LAST thing a dish of this meal is missing - adding it makes
 *  that dish cookable - and only when it opens more than one dish. At most three, most dishes first, so the line stays short. */
export function unlockHint(ctx: Context, index: LibraryIndexEntry[], limit = 3): { id: string; name: string; dishes: number }[] {
  const have = haveSet(ctx);
  const sel = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const tally = new Map<string, number>();
  for (const e of index) {
    if (e.dishType === 'dessert' || (e.mealTypes ?? []).includes('pickles' as never)) continue;
    if (ctx.mealType && mealRankOf(e, ctx.mealType) > 1) continue; // only this meal and its nearest one
    if (usesPick(e, sel)) continue; // a dish this fridge already answers is not a reason to add anything
    const miss = missingIds(e, have);
    if (miss.length !== 1) continue; // one ingredient away: adding it makes the dish cookable now
    const id = miss[0]!;
    if (id === ANY_OF_ID) continue; // a group is not one thing to buy
    tally.set(id, (tally.get(id) ?? 0) + 1);
  }
  return [...tally.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id, dishes]) => ({ id, name: nameOfId(id), dishes }))
    .filter((h) => !!h.name);
}

export function matchLibrary(ctx: Context, index: LibraryIndexEntry[], serveUnreviewed: boolean): LibraryIndexEntry | undefined {
  const have = haveSet(ctx);
  const sel = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key)); // a pantry item alone never makes a match
  const proteins = pickedProteins(sel);
  const strong: Cand[] = pool(ctx, index, serveUnreviewed)
    .filter((e) => missingIds(e, have).length === 0 && (e.coreIds.some((id) => sel.has(id)) || anyOfOf(e).some((id) => sel.has(id))) && sensibleOutside(e, ctx, sel))
    .map((e) => ({ e, missing: 0, used: (e.allIds ?? e.coreIds).filter((id) => sel.has(id)).length, coverage: coverageOf(e, have) }));
  // families already shown this round: look up the excluded names in the index
  const shown = new Set(index.filter((e) => ctx.excluded.some((n) => normalizeText(n) === normalizeText(e.name))).map(typeOf));
  // Owner 2026-12-05 (via main): a picked protein is a PRIORITY, not a requirement - a dish that ignores it is never
  // excluded, it just ranks after every dish that uses one.
  const ranked = rank(strong, ctx);
  const proteinFirst = [...ranked.filter((c) => usesPickedProtein(c.e, proteins)), ...ranked.filter((c) => !usesPickedProtein(c.e, proteins))];
  return diversify(proteinFirst, 1, shown)[0];
}

/** Closest-options fallback (owner 2026-12-02: library is the stable core, AI a bonus): dishes missing at most
 *  2 core ingredients, ranked as above, and chosen so the three differ in dish family. */
/** Owner ruling 2026-12-04 («شلت منطقة ٣+») made literal: no library answer ever carries a dish missing three or more core
 *  ingredients, on any path (first page, «غيّرهم» page, challenge fallback, closest fallback). */
export const MAX_MISSING = 2;

export function closestLibrary(ctx: Context, index: LibraryIndexEntry[], serveUnreviewed: boolean, limit = 3, _legacyMinorOnly?: boolean, prefs?: PrefFlags): LibraryIndexEntry[] {
  void _legacyMinorOnly; // kept so older callers compile: the hiding rule is now hiddenFor() only
  const have = haveSet(ctx);
  const literal = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const sel = expandPicks([...literal]); // real overlap = a selected non-pantry ingredient (main ruling 10:44)
  const proteins = pickedProteins(sel);
  const cands: Cand[] = pool(ctx, index, serveUnreviewed, false, true)
    .map((e) => { return { e, missing: missingIds(e, have).length, used: (e.allIds ?? e.coreIds).filter((id) => sel.has(id)).length + Number(anyOfOf(e).some((id) => sel.has(id))), coverage: coverageOf(e, have) }; })
    // The pick itself must be in the dish's core: a same-family cousin (a yogurt bowl for a labneh pick) is a stand-in
    // for a missing id, never the reason to serve the dish (QA 3: «لبنة لوحدها» must not come back as an oats bowl).
    // This is the AI-down fallback: its job is to answer with the closest dishes and an honest «ناقصك» line instead of a 503,
    // so a missing defining ingredient is labelled, not hidden (Ibrahim 11 Dec 2026, via main: the rule hides it from the
    // main list; the fallback still has to serve something when the chain is down).
    .filter(({ e, missing, used }) => missing > 0 && missing <= MAX_MISSING && used > 0 && usesPick(e, sel) && (e.coreIds.some((id) => literal.has(id)) || anyOfOf(e).some((id) => literal.has(id))) && sensibleOutside(e, ctx, sel))
    // «سفرة» holds on the fallback list too (QA 3 2026-12-05: the fallback ignored it and served a light dish for a full spread)
    .filter(({ e }) => !prefs || fitsPrefs(e, prefs)); // a chip is a filter here too (2026-12-05); «سفرة» only ranks now
  // The cook's picks count for more when the dish actually builds on them: a dish that has both picks in its CORE
  // comes before one that only lists them as secondary, then the closest (fewest missing) wins (QA round 5).
  const coreHits = (e: LibraryIndexEntry) => e.coreIds.filter((id) => sel.has(id)).length;
  const missingOf = (e: LibraryIndexEntry) => missingIds(e, have).length;
  // Between two equally close dishes the one that uses the pick that MAKES the meal wins: a dinner of جمبري+رز must
  // answer with a shrimp dish, never with a rice dish that only matched the carb (QA round 9, dinner protein sweep).
  const proteinHits = (e: LibraryIndexEntry) => e.coreIds.filter((id) => sel.has(id) && getById(id)?.category === 'protein').length;
  const byProtein = proteins.length > 0;
  // R10: the same starter rule as rank(), applied here too - this final sort overrides the ranked order, so a salad
  // was free to lead again (سيفيتشي came back first for سمك at dinner).
  const starterRank = (e: LibraryIndexEntry): number => Number(byProtein && (e.dishType === 'salad' || e.dishType === 'dip'));
  return diversify(rank(cands, ctx), limit).sort((a, b) =>
    zoneOf(missingOf(a)) - zoneOf(missingOf(b)) || starterRank(a) - starterRank(b) || (byProtein ? proteinHits(b) - proteinHits(a) : 0) || coreHits(b) - coreHits(a) || proteinHits(b) - proteinHits(a) || missingOf(a) - missingOf(b));
}

/** Levenshtein distance capped: true when `a` and `b` are at most `cap` edits apart. */
const withinEdits = (a: string, b: string, cap: number): boolean => {
  if (Math.abs(a.length - b.length) > cap) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur[j] = v; if (v < best) best = v;
    }
    if (best > cap) return false;
    prev = cur;
  }
  return prev[b.length]! <= cap;
};

/** How much a typed pick looks like a dish NAME rather than an ingredient (QA round 9): «سمبوسه» -> سمبوسة بالجبنة,
 *  «سمبوسك» one letter off, «محشى» -> محشي كرنب. 0 means "not this dish". */
const dishNameScore = (pick: string, dishName: string): number => {
  const p = stripArticle(normalizeText(pick));
  const d = normalizeText(dishName);
  if (p.length < 3 || !d) return 0;
  if (p === d) return 100;
  const words = d.split(' ').map((w) => stripArticle(w));
  if (words[0] === p) return 90; // «محشي كرنب» for «محشي»
  if (words.includes(p)) return 70; // the pick is one of the dish's own words
  if (p.length >= 5 && withinEdits(p, words[0]!, 1)) return 60; // one typo on the dish's head word («سمبوسك»)
  if (p.length >= 8 && withinEdits(p, d, 2)) return 40;
  return 0;
};

/** A typed pick that IS a dish name (كشري, سمبوسك) must reach dishNameLibrary, never the typo matcher:
 *  كشري is one letter from كاري, so fuzzyMatchCatalog turned a koshari request into a curry (2026-12-04 audit:
 *  a POST with كشري answered 403 CHALLENGE instead of the كشري dish). Exact name or head word only - a fuzzy
 *  hit here would swallow real ingredient typos. */
export function looksLikeDishName(name: string, index: LibraryIndexEntry[]): boolean {
  const p = stripArticle(normalizeText(name));
  if (p.length < 3) return false;
  return index.some((e) => {
    const d = normalizeText(e.name);
    if (!d) return false;
    return p === d || stripArticle(d.split(' ')[0] ?? '') === p;
  });
}

/** Dishes whose NAME the cook just typed. Runs only when nothing matched on ingredients, so it never overrides a real
 *  core match, and it only ever returns reviewed library dishes - never an invention (QA round 9: a typo variant used
 *  to fall through to the AI chain and come back as a fabricated mock dish). */
export function dishNameLibrary(ctx: Context, index: LibraryIndexEntry[], serveUnreviewed: boolean, limit = 6): LibraryIndexEntry[] {
  // Only names the catalog does NOT know: a real ingredient («فراخ») keeps the core-match path, so this can never
  // turn a normal pick into a name coincidence.
  const picks = ctx.selected.filter((s) => s.role !== 'pantry' && s.key.startsWith('custom:')).map((s) => s.nameAr);
  if (!picks.length || picks.length > 2) return [];
  const excluded = new Set(ctx.excluded.map(exclusionKey));
  const empty = new Set<string>();
  return index
    .filter((e) => serveable(e) && allowed(e, serveUnreviewed) && !excluded.has(exclusionKey(e.name)) && sensibleOutside(e, ctx, empty))
    .map((e) => ({ e, s: Math.max(...picks.map((p) => dishNameScore(p, e.name))) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || Number(!mealOk(a.e, ctx.mealType)) - Number(!mealOk(b.e, ctx.mealType)) || a.e.id.localeCompare(b.e.id))
    .slice(0, limit)
    .map((x) => x.e);
}

/** A thin pick - one or two items, a protein on its own - still gets dishes (Ibrahim's rule): every dish whose CORE is
 *  one of the picks is offered, closest first, even when it needs more than the two tolerated items. This never claims a
 *  match: the caller labels these as suggestions, and nothing is invented. */
export function thinLibrary(ctx: Context, index: LibraryIndexEntry[], serveUnreviewed: boolean, limit = 3, prefs?: PrefFlags): LibraryIndexEntry[] {
  const have = haveSet(ctx);
  const literal = new Set(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const sel = expandPicks([...literal]);
  if (!sel.size || sel.size > 2) return [];
  const proteins = pickedProteins(sel);
  const cands: Cand[] = pool(ctx, index, serveUnreviewed, false, true)
    // Ibrahim 2026-12-12 (via main): a thin pick is never answered with a dish that ignores it. The family expansion above is
    // for SCORING a dish that does use the pick; the dish itself has to name one of the picks the cook actually made, so a
    // labneh-only fridge is never handed an oats-and-yogurt bowl.
    .filter((e) => (e.coreIds.some((id) => literal.has(id)) || anyOfOf(e).some((id) => literal.has(id))) && !hiddenFor(e, have) && sensibleOutside(e, ctx, sel))
    .map((e) => { return { e, missing: missingIds(e, have).length, used: (e.allIds ?? e.coreIds).filter((id) => sel.has(id)).length + Number(anyOfOf(e).some((id) => sel.has(id))), coverage: coverageOf(e, have) }; })
    .filter((c) => c.missing <= MAX_MISSING) // same cap as every other path (owner: no 3+ tier)
    .filter(({ e }) => !prefs || fitsPrefs(e, prefs)); // a chip is a filter here too (2026-12-05); «سفرة» only ranks now
  if (!cands.length) return [];
  // Same owner rule as every other pool: a protein the cook picked is never answered with a dish that ignores it
  // (audit 2026-12-04: a chicken+rice snack led with رز بلبن, which has no chicken in it).
  const proteinHits = (e: LibraryIndexEntry) => e.coreIds.filter((id) => sel.has(id) && getById(id)?.category === 'protein').length;
  const ranked = rankForDay(cands, ctx);
  return diversify(proteins.length ? [...ranked].sort((a, b) => proteinHits(b.e) - proteinHits(a.e)) : ranked, limit);
}

/** R3: one served set never holds two dishes of the same family built from almost the same ingredients (مجدرة / مجدرة مصرية,
 *  كوسة مقلية بالزبادي twice). Same dishType and >= 70% of the combined core ids shared (Jaccard) = a repeat; the first (best ranked) stays. */
export const OVERLAP_DUP = 0.7;
export function sameDish(a: LibraryIndexEntry, b: LibraryIndexEntry): boolean {
  if (!a.dishType || a.dishType !== b.dishType) return false;
  const x = new Set(a.coreIds); const y = new Set(b.coreIds);
  const union = new Set([...x, ...y]).size;
  if (!union) return false;
  let both = 0;
  for (const id of x) if (y.has(id)) both++;
  return both / union >= OVERLAP_DUP;
}
export function dedupeSimilar<T>(items: T[], entry: (t: T) => LibraryIndexEntry, kept: LibraryIndexEntry[] = [], better?: (cand: T, held: T) => boolean): T[] {
  const out: T[] = [];
  for (const it of items) {
    const e = entry(it);
    const k = kept.findIndex((x) => x.id === e.id || sameDish(x, e));
    if (k < 0) { kept.push(e); out.push(it); continue; }
    // a near-duplicate: the better-matching dish takes the held one's place (it keeps the position)
    const at = out.findIndex((o) => entry(o).id === kept[k]!.id);
    if (better && at >= 0 && kept[k]!.id !== e.id && better(it, out[at]!)) { out[at] = it; kept[k] = e; }
  }
  return out;
}
/** Same name root = the first word of the dish name (شكشوكة مصرية / شكشوكة بالطماطم والفلفل). */
const nameRoot = (name: string): string => stripArticle(normalizeText(name).split(' ')[0] ?? '');
/** Which of two near-duplicate dishes takes the place (true = `a` replaces the held `b`). Fewer missing first. Then, when the names have
 *  different roots, the dish whose NAME says more of the cook's picks; inside one name root the reviewed Egyptian classic wins
 *  (main 2026-12-04: eg-057 شكشوكة مصرية over gl-004). A tie keeps the better-ranked held dish. */
/** A home-style version of the same dish (main 2026-12-12): «مكرونة بالبشاميل البيتي» beats «مكرونة بشاميل» whatever the id
 *  order says. This is its own rule, not a consequence of the ranking, so the pair resolves the same way every day. */
const isHomeStyle = (e: LibraryIndexEntry): boolean => /بيتي|منزلي/.test(e.name);
export function prefersNearDuplicate(a: LibraryIndexEntry, b: LibraryIndexEntry, missA: number, missB: number, sel: ReadonlySet<string>): boolean {
  if (missA !== missB) return missA < missB;
  if (isHomeStyle(a) !== isHomeStyle(b)) return isHomeStyle(a);
  if (nameRoot(a.name) !== nameRoot(b.name)) {
    const na = namedPicks(a.name, sel), nb = namedPicks(b.name, sel);
    if (na !== nb) return na > nb;
  } else {
    const classic = (e: LibraryIndexEntry): boolean => e.reviewed && (e.cuisine === 'مصري' || e.cuisine === 'egyptian');
    if (classic(a) !== classic(b)) return classic(a);
    return false;
  }
  return a.reviewed && !b.reviewed;
}
/** How many of the cook's picks the dish NAMES («مجدرة بالعدس والبصل» for lentils + onion). */
const namedPicks = (name: string, sel: ReadonlySet<string>): number => {
  const t = normalizeText(name);
  return [...sel].filter((id) => { const c = CATALOG.find((x) => x.id === id); return !!c && [c.nameAr, ...c.aliases].some((w) => { const n = normalizeText(w); const s = n.startsWith('ال') ? n.slice(2) : n; return s.length >= 3 && t.includes(s); }); }).length;
};

/** LIBRARY_MULTI=1 (default off): every strong match (diversified, best first) followed by the near misses (1-2 core items missing,
 *  fewest missing first). Same pool, ranking and meal fit as matchLibrary/closestLibrary. */
export function multiLibrary(ctx: Context, index: LibraryIndexEntry[], serveUnreviewed: boolean, strongLimit = 8, nearLimit = 6, prefs?: PrefFlags): { strong: LibraryIndexEntry[]; near: LibraryIndexEntry[]; dropped: string[] } {
  const have = haveSet(ctx);
  const sel = expandPicks(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const makeCands = (hearty: boolean): Cand[] => pool(ctx, index, serveUnreviewed, hearty)
    .map((e) => { return { e, missing: missingIds(e, have).length, used: (e.allIds ?? e.coreIds).filter((id) => sel.has(id)).length + Number(anyOfOf(e).some((id) => sel.has(id))), coverage: coverageOf(e, have) }; })
    // main 2026-12-14: a dish that uses none of the picks is not offered at all. The «two core ids or fewer» escape that
    // used to sit here was mine, not Ibrahim's, and it served «كباب مشوي» to a fridge that held nothing (point 1: show
    // what exists, then say what to add - never pad the page with a dish the cook cannot make).
    .filter(({ e }) => usesPick(e, sel) && !hiddenFor(e, have))
    // «سفرة» (UX2): strong, filling families only, never a breakfast/snack dish; applied before ranking so the list still fills up
    ; // main 2026-12-06: «سفرة» ranks, never filters - a dish outside the meal's families still shows, below
  let cands = makeCands(!!prefs?.hearty);
  // Owner-approved 2026-12-05: «سفرة» holds on every list, but when nothing fits it is dropped out loud (the screen says
  // «مفيش سفرة بالمكونات دي، دي أقرب حاجة») instead of answering with an empty screen.
  // main 2026-12-06: the heartyDropped fallback is gone with the filter that needed it.
  // Ibrahim 2026-12-12 (via main): the first five dishes never move, so the ranking itself no longer turns with the step or
  // the day - the rotation is the window slide in servePage, and nothing else. A fixed seed keeps the ranked order stable.
  const seed = 0;
  // R10 also holds for the fully covered list: a starter never leads a protein pick (it showed up first once onion/tomato left coreIds; stable sort keeps the day rotation)
  const starterFirst = (e: LibraryIndexEntry): number => Number(pickedProteins(sel).length > 0 && (e.dishType === 'salad' || e.dishType === 'dip'));
  // main 2026-12-06: the block is about the protein the cook NAMED. `sel` also carries the swap family (minced_beef brings
  // beef and lamb with it), so a block keyed on it counted every beef dish as «his protein» and never separated them - a
  // كباب مشوي led a minced-beef pick. The named picks are the honest key; the family stays available for the swaps.
  // 2026-12-14: the named-protein block is gone with proteinBlock - a picked protein is a tie-break inside zoneSort.
  // Ibrahim via main 2026-12-14: the meal fit decides the order. The «how many of your picks does it use» sort used to
  // re-sort the whole list AFTER rankForDay, so a chicken dinner dish (fit 20) outranked a ready breakfast dish (fit 100).
  // Picks stay a tie-break inside zoneSort, never the primary key.
  let strong = rankForDay(cands.filter((c) => c.missing === 0), ctx, seed).sort((a, b) => starterFirst(a.e) - starterFirst(b.e));
  // Near misses: fewest missing first, then the dish that actually uses this cook's picks (scoreDish), so a
  // big pick is never answered with a dish that ignores it just because that dish is long (main 2026-12-03).
  const scoreOf = (e: LibraryIndexEntry) => scoreDish(e, have, sel).score;
  // A protein the cook picked is never answered with a dish that ignores it: the dish using that protein comes first
  // among equally good near misses (QA round 9).
  const proteinOf = (e: LibraryIndexEntry) => e.coreIds.filter((id) => sel.has(id) && getById(id)?.category === 'protein').length;
  // R10: this final sort overrides the ranked order, so the starter rule has to hold here as well.
  const starterNear = (e: LibraryIndexEntry): number => Number(pickedProteins(sel).length > 0 && (e.dishType === 'salad' || e.dishType === 'dip'));
  // owner 2026-12-05, via main: the ladder stays exactly as it is - ready, then one missing, then two - and meal fit is
  // only the tiebreaker inside each step: the famous dish of this meal first, then the course order, then the coverage
  // score the screen already showed. A famous dish never jumps a step, and the AI suggestions are untouched.
  const byZone = (a: Cand, b: Cand): number => zoneOf(a.missing) - zoneOf(b.missing) || Number(!spreadFit(a.e, ctx.mealType)) - Number(!spreadFit(b.e, ctx.mealType)) || iconRank(b.e.id) - iconRank(a.e.id) || courseRank(ctx.mealType ?? 'any', a.e.dishType) - courseRank(ctx.mealType ?? 'any', b.e.dishType) || b.coverage - a.coverage || (sel.size >= 2 ? b.used - a.used : 0) || (zoneOf(a.missing) === 2 ? a.missing - b.missing : 0);
  // missing 1-2 only: a dish missing 3+ is never served from the library (owner ruling 2026-12-04: «شلت منطقة ٣+»)
  let near = rankForDay(cands.filter((c) => c.missing > 0 && c.missing <= 2), ctx, seed)
    .sort((a, b) => starterNear(a.e) - starterNear(b.e) || scoreOf(b.e) - scoreOf(a.e) || proteinOf(b.e) - proteinOf(a.e) || a.missing - b.missing)
    .sort(byZone); // zones first (stable): 1 missing, then 2; the order above holds inside each zone
  strong = narrowToMeal(strong, ctx.mealType);
  near = narrowToMeal(near, ctx.mealType);
  // Main decision 2026-12-05: every pick gets an answer, one pick at a time. In a multi-pick the meal gate kept only the
  // dish of one pick (dinner ملوخية+سجق+بامية answered with سجق بالصلصة alone, though ملوخية and بامية each have ready
  // dishes one meal over). A pick with no dish left steps to the nearest meal, ready first, and a dish whose NAME carries
  // the pick leads inside its own pick. Nothing is invented: same index, same ready test, same sweet and exclusion rules.
  {
    const ids = (e: LibraryIndexEntry) => e.allIds ?? e.coreIds;
    const covered = new Set<string>();
    for (const e of [...strong.map((c) => c.e), ...near.map((c) => c.e)]) for (const id of ids(e)) if (sel.has(id)) covered.add(id);
    const stranded = [...sel].filter((id) => !covered.has(id));
    if (stranded.length) {
      const excludedNames = new Set(ctx.excluded.map(exclusionKey));
      const extraReady = index.filter((e) => serveable(e) && allowed(e, serveUnreviewed) && !hiddenFor(e, have)
        && !excludedNames.has(exclusionKey(e.name)) && !sweetLike(e)
        && e.coreIds.every((id) => have.has(id)) && ids(e).some((id) => stranded.includes(id))
        && !strong.some((x) => x.e.id === e.id) && !near.some((x) => x.e.id === e.id));
      const named = (e: LibraryIndexEntry) => Number(ids(e).some((id) => stranded.includes(id) && inTitle(e.name, id)));
      const ordered = extraReady.slice().sort((a, b) => named(b) - named(a) || mealRankOf(a, ctx.mealType) - mealRankOf(b, ctx.mealType));
      const extras: Cand[] = ordered.map((e) => ({ e, missing: 0, used: ids(e).filter((id) => sel.has(id)).length, coverage: coverageOf(e, have) }));
      if (extras.length) strong = strong.concat(extras);
    }
  }
  // Main decision 2026-12-05 (QA): a multi-pick is spread across the picks, not filled from one of them. One best dish per
  // pick first - ready, dinner-tagged before widened, a dish whose name carries the pick first - then the leftovers. Three
  // pots of okra while سجق (dinner-tagged, ready) waited was the failure this fixes.
  if (sel.size >= 2 && strong.length > 1) {
    // Ibrahim via main 2026-12-14: the spread runs AFTER the dishes of the meal the cook chose, never before them. Walking
    // the picks first is what put a chicken dinner dish between two فول breakfast dishes: the pick walk reordered the whole
    // list, meal fit included. Now the meal's own dishes keep their ranked places and the per-pick walk only orders the rest.
    const mealOfChoice = (c: Cand) => mealOk(c.e, ctx.mealType);
    const mealFirst = strong.filter(mealOfChoice);
    const others = strong.filter((c) => !mealOfChoice(c));
    const idsOf = (e: LibraryIndexEntry) => e.allIds ?? e.coreIds;
    const pickOrder = [...sel];
    const bestFor = (id: string, taken: Set<LibraryIndexEntry>): Cand | undefined => others
      .filter((c) => !taken.has(c.e) && idsOf(c.e).some((x) => x === id))
      .sort((a, b) => Number(idsOf(b.e).some((x) => x === id && inTitle(b.e.name, id))) - Number(idsOf(a.e).some((x) => x === id && inTitle(a.e.name, id))))[0];
    const taken = new Set<LibraryIndexEntry>();
    const ordered: Cand[] = [];
    for (let guard = 0; guard < others.length; guard++) {
      let added = false;
      for (const id of pickOrder) {
        const next = bestFor(id, taken);
        if (next) { ordered.push(next); taken.add(next.e); added = true; }
      }
      if (!added) break;
    }
    strong = [...mealFirst, ...ordered, ...others.filter((c) => !taken.has(c.e))];
    // main 2026-12-06: the per-pick spread reorders the list (one best dish per pick first), so the meal's own families have
    // to be re-asserted here as a stable block - otherwise a soup that happens to be the only dish for one pick leads a
    // dinner spread again. Inside each block the per-pick order is kept.
    strong = [...strong].sort((a, b) => Number(!spreadFit(a.e, ctx.mealType)) - Number(!spreadFit(b.e, ctx.mealType)));
  }
  // main 2026-12-06 (tags wiring note §4): the static tag answers «is this dish cheap on its own». The cook's fridge changes
  // that - a protein he already owns costs him nothing more - so the expensive grams he has are cancelled here, and an
  // expensive non-essential (nuts, قشطة, imported cheese) only counts when he does not have it.
  const economyFor = (e: LibraryIndexEntry): boolean => economyOk(e, have);
  let dropped: string[] = [];
  // chips on this request, in a fixed order (healthy, quick, economy)
  const chipsOn = PREF_KEYS.filter((k) => prefs?.[k]);
  if (chipsOn.length) {
    // preferences filter the whole candidate pool (strong first) and are never dropped on their own: a dish that fails a
    // chip the cook pressed is not a candidate at all.
    const strongAll = strong, nearAll = near;
    const keep = (keys: readonly PrefKey[]) => {
      const p: PrefFlags = {}; for (const k of keys) p[k] = true;
      const w = widenByPrefs([...strongAll, ...nearAll].map((c) => ({ c, healthy: c.e.healthy, quick: c.e.quick, economy: economyFor(c.e) })), p);
      const fit = new Set(w.items.map((x) => x.c));
      return { strong: strongAll.filter((c) => fit.has(c)), near: nearAll.filter((c) => fit.has(c)) };
    };
    let kept = keep(chipsOn);
    let unavailable: PrefKey[] = [];
    // Owner 2026-12-05 (Ibrahim via main, QA): no chip is dropped in silence. When the three chips have no dish in common but
    // two of them do, the two-chip dishes are served and the screen names the third as unavailable. The largest subset wins
    // (keeping more of what the cook pressed beats more dishes); inside one size, the subset that answers with the most dishes.
    // No subset answering at all stays empty: that is the honest empty screen, never a dish that fails a chip.
    // Only the three-chip case steps down, and only to a PAIR: a two-chip request with no dish in common stays empty (owner
    // 2026-12-05: «كبدة مع (صحي+سريع) — لازم يرجّعوا فاضي»). A single chip is never dropped to find something to show.
    if (!kept.strong.length && !kept.near.length && chipsOn.length === 3) {
      outer: for (let size = 2; size >= 2; size--) {
        let bestOfSize: { keys: PrefKey[]; strong: Cand[]; near: Cand[]; n: number } | null = null;
        for (let mask = 1; mask < 1 << chipsOn.length; mask++) {
          const keys = chipsOn.filter((_, i) => mask & (1 << i));
          if (keys.length !== size) continue;
          const k = keep(keys);
          const n = k.strong.length + k.near.length;
          if (n && (!bestOfSize || n > bestOfSize.n)) bestOfSize = { keys, strong: k.strong, near: k.near, n };
        }
        if (bestOfSize) {
          kept = { strong: bestOfSize.strong, near: bestOfSize.near };
          unavailable = chipsOn.filter((k) => !bestOfSize!.keys.includes(k));
          break outer;
        }
      }
    }
    strong = kept.strong; near = kept.near;
    dropped = [...unavailable]; // main 2026-12-06: no hearty drop any more, so the line can only name the chips
  }
  // a swap page (names already shown are excluded): the dishes shown before count as held, so a near-duplicate sibling of a shown dish stays
  // suppressed instead of coming back later (it used to return as a «ready» dish after near ones, breaking ready -> 1-2 -> 3+ order)
  const shownKeys = new Set(ctx.excluded.map(exclusionKey));
  const shownBefore = shownKeys.size ? index.filter((e) => shownKeys.has(exclusionKey(e.name))) : [];
  const seen: LibraryIndexEntry[] = [...shownBefore];
  // between near-duplicates the dish with fewer missing wins, then the one whose NAME says more of the cook's picks, then the better ranked
  const better = (a: Cand, b: Cand): boolean => prefersNearDuplicate(a.e, b.e, a.missing, b.missing, sel);
  // first page: one of each near-duplicate group. Later pages: a dish that duplicates one ALREADY SHOWN stays suppressed, but dishes that only
  // resemble each other are all served in zone order, so a sibling can never return one per page (a «ready» dish after near ones).
  const paged = shownBefore.length > 0;
  const notShown = (c: Cand): boolean => !shownBefore.some((x) => x.id === c.e.id || sameDish(x, c.e));
  // the protein block is applied last, and again after diversify: diversify spreads dish families, which would otherwise put
  // a beef kفتة below a soup just because the beef family was already represented (owner: never interleaved).
  // 2026-12-14: a picked protein is a tie-break (zoneSort step 1), not a block over the whole list.
  const strongOut = (paged ? diversify(strong.filter(notShown), strongLimit) : diversify(dedupeSimilar(strong, (c) => c.e, seen, better), strongLimit));
  seen.length = 0; shownBefore.forEach((e) => seen.push(e)); strongOut.forEach((e) => seen.push(e));
  const nearOut = (paged ? near.filter(notShown).slice(0, nearLimit).map((c) => c.e) : dedupeSimilar(near, (c) => c.e, seen, better).slice(0, nearLimit).map((c) => c.e));
  return { strong: strongOut, near: nearOut, dropped };
}

/** Load and validate a stored dish; returns a serveable Recipe or null (bad/missing data -> caller falls through to the AI chain).
 *  Live tier (KV) wins over the static asset; the hook is a test double. */
/** per-isolate cache of intake batches: a serve of two dishes from one generation reads the batch key once */
const batchMem = new Map<string, Record<string, unknown>>();
async function readBatch(kv: KV | undefined, batch: string): Promise<Record<string, unknown> | null> {
  const hit = batchMem.get(batch);
  if (hit) return hit;
  if (!kv) return null;
  try {
    const raw = await kv.get(libraryBatchKey(batch));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (batchMem.size > 200) batchMem.clear();
    batchMem.set(batch, parsed);
    return parsed;
  } catch { return null; }
}

export async function loadLibraryDish(env: Env, id: string, hook?: Record<string, unknown>, meta?: LibraryIndexEntry): Promise<Recipe | null> {
  try {
    let raw: string | null | undefined;
    if (hook && id in hook) raw = JSON.stringify(hook[id]);
    else {
      if (meta?.batch) { const b = await readBatch(env.QUOTA_KV, meta.batch); if (b && id in b) raw = JSON.stringify(b[id]); }
      if (!raw) raw = await env.QUOTA_KV?.get(libraryKvKey(id));
      if (!raw && env.ASSETS) {
        const res = await env.ASSETS.fetch(new Request(`https://assets.library/library/dish/${encodeURIComponent(id)}.json`));
        if (res.ok) raw = await res.text();
      }
    }
    if (!raw) return null;
    const parsed = libraryDishSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const d = parsed.data;
    // Runtime halal gate (cheap, on every serve): CI walks the static library, but a dish can also arrive from KV or
    // from an older asset build. A hit withholds the dish instead of showing it.
    // The gate covers the recipe AND the dish's own name: the served title comes from the dish record / index entry,
    // so a clean recipe stored under «كاربونارا بالجامبون» must be withheld too (found by the pork test).
    const dishName = [d.name, meta?.name].filter((x): x is string => typeof x === 'string' && x.length > 0).join(' ');
    if (haramHit(haramText(d.recipe)) || (dishName && haramHit(dishName))) {
      console.error(`library dish withheld: haram term in ${id}`);
      return null;
    }
    // the pipeline stored every static dish as generic/any: the index carries the real family and meal
    // the dish carries its own classification; the index entry only backs dishes stored before the consolidation
    const dishType = d.dishType ?? meta?.dishType ?? d.recipe.dishType;
    // «pickles» is a library tag, never a meal a cook requests: a jar of torshi is served as any-time food
    const tag = d.mealTypes?.[0] ?? meta?.mealTypes?.[0];
    const mealType = d.recipe.mealType !== 'any' ? d.recipe.mealType : tag && tag !== 'pickles' && tag !== 'dessert' ? tag : d.recipe.mealType;
    // the reviewed condition travels with the dish: it is what the card and the dish page show, and it comes from
    // tags.json through the index entry (main 2026-12-06: one source, no second copy in the app)
    const healthyCondition = meta?.healthyCondition;
    const safetyNote = meta?.safetyNote;
    return { ...d.recipe, dishType, mealType, id: d.recipe.id ?? d.id, matchStatus: 'unknown', ...(healthyCondition ? { healthyCondition } : {}), ...(safetyNote ? { safetyNote } : {}) };
  } catch {
    return null;
  }
}

/** Arabic names for the core ids a dish is missing, honest about what it does not know (QA round 9):
 *  an id the taxonomy has no name for is dropped instead of printed raw («ناقصك dried_lime»), and a name already
 *  inside the dish name is dropped too («ملوخية ناقصك ملوخية»). Custom ids carry the cook's own words, so they stay. */
export const missingCoreNames = (ids: string[], dishName: string): string[] => {
  const dish = normalizeText(dishName);
  const out: string[] = [];
  for (const id of ids) {
    const name = id.startsWith('custom:') ? id.slice(7) : getById(id)?.nameAr;
    if (!name) continue;
    const n = normalizeText(name);
    if (!n || dish.includes(n) || out.includes(name)) continue;
    out.push(name);
  }
  return out;
};

/** Closest dishes carry an honest partial status; the missing core names go into optionalAdditions so the
 *  existing "تحتاج إضافة بسيطة" badge lists them. */
export async function loadClosestDishes(env: Env, entries: LibraryIndexEntry[], ctx: Context, hook?: Record<string, unknown>): Promise<Recipe[]> {
  const have = haveSet(ctx);
  const out: Recipe[] = [];
  for (const e of entries) {
    const r = await loadLibraryDish(env, e.id, hook, e);
    if (r) {
      out.push({
        ...r,
        matchStatus: 'needs_small_addition',
        matchedIngredients: e.coreIds.filter((id) => have.has(id)),
        optionalAdditions: missingLabels(e, have),
      });
    }
  }
  return out;
}

/** Store validated AI generations so the library grows (owner rule). Only new names are added; entries start
 *  unreviewed. ONE batch key holds every dish of a generation plus ONE index write, so the cost is 2 writes per
 *  generation no matter how many dishes it stores (was 1 + 1 per dish; free-tier budget, main 2026-12-04).
 *  The index read-modify-write can lose a concurrent append (KV last-writer-wins): the batch still exists, only
 *  discoverability is delayed - accepted. */
/** Units and quantities that sit next to a food word in an AI-written ingredient line. */
const UNIT_WORDS = new Set(['كوب', 'كوبان', 'كوبين', 'ملعقه', 'معلقه', 'حبه', 'كيلو', 'كيلوجرام', 'جرام', 'جرامات', 'فص', 'فصوص', 'راس', 'مقدار', 'علبه', 'شريحه', 'شرائح', 'نصف', 'ربع', 'ثلث', 'ملعقة', 'ملعقتين', 'كاس', 'كاسه']);
/** True when an AI core ingredient line names a real catalog food somewhere in it. */
const coreLooksReal = (name: string): boolean =>
  normalizeText(name).split(' ').some((w) => w.length >= 2 && !UNIT_WORDS.has(w) && Boolean(matchCatalog(w)));

export async function intakeLibrary(kv: KV | undefined, index: LibraryIndexEntry[], recipes: Recipe[], now: number): Promise<number> {
  if (!kv) return 0;
  const known = new Set(index.map((e) => normalizeText(e.name)));
  let added = 0;
  const pending: LibraryIndexEntry[] = [];
  // free-tier KV budget (main 2026-12-04): one batch key per generation instead of one key per dish, so a 3-dish
  // generation costs 2 writes (batch + index) and the 137/day cap still fits the 1,000-writes/day plan.
  const batchId = String(now);
  const batch: Record<string, unknown> = {};
  for (const r of recipes) {
    const norm = normalizeText(r.name);
    if (!norm || known.has(norm)) continue;
    const id = `live:${norm}`.slice(0, 60);
    // Core = the ingredients the AI tagged core:true (owner 6:30 AM), resolved to the Context.selected id space.
    const coreIds = [...new Set(r.ingredients.filter((i) => i.core === true).map((i) => matchCatalog(i.name)?.id ?? customId(i.name)))].slice(0, 12);
    if (coreIds.length === 0) continue;
    // M2: a dish whose core is only junk text («حاجة غريبة») is not a dish and is never stored. A core id alone is not
    // enough: real AI names carry units and quantities («كوب أرز» resolves to a custom id), so the check looks for a
    // real food WORD inside the core names. Junk has none.
    // the stored dish is an AiRecipe; match status is computed at serve time
    const aiRecipe: Omit<Recipe, 'matchStatus'> = { ...r };
    delete (aiRecipe as { matchStatus?: string }).matchStatus;
    const realCore = r.ingredients.some((i) => i.core === true && coreLooksReal(i.name)) || coreIds.some((cid) => !cid.startsWith('custom:'));
    if (!realCore) continue;
    const dish = { id, name: r.name, coreIds, dishType: r.dishType, ...(r.mealType !== 'any' ? { mealTypes: [r.mealType] } : {}), recipe: aiRecipe, reviewed: false, source: 'live' as const, addedAt: new Date(now).toISOString() };
    if (!libraryDishSchema.safeParse(dish).success) continue;
    // Content gate before storage (main 2026-12-04): a dish that fails is not written and its reason codes are logged.
    if (!admitDraft(r, known).ok) continue;
    batch[id] = dish;
    pending.push({ id, name: r.name, coreIds, reviewed: false, dishType: r.dishType, batch: batchId, ...(r.mealType !== 'any' ? { mealTypes: [r.mealType] } : {}) });
    known.add(norm);
    added++;
  }
  // ONE batch write + ONE index write for the whole request (was one key per dish plus the index; docs/KV-BUDGET.md).
  if (pending.length) {
    try { await kv.put(libraryBatchKey(batchId), JSON.stringify(batch)); } catch { return 0; }
    try {
      const raw = await kv.get(LIBRARY_KV_INDEX_KEY);
      const current = raw ? libraryIndexSchema.safeParse(JSON.parse(raw)) : null;
      const list = current?.success ? current.data : [];
      const fresh = pending.filter((e) => !list.some((x) => x.id === e.id));
      if (fresh.length && list.length + fresh.length <= 5000) await kv.put(LIBRARY_KV_INDEX_KEY, JSON.stringify([...list, ...fresh]));
    } catch { /* dish keys exist; discoverability is delayed, accepted */ }
  }
  return added;
}

/** Does the library still hold a dish this cook has not seen? Mirrors the serve order exactly (ready, missing 1-2, a typed
 *  dish name) with everything already shown excluded, so the stove can relabel «غيّرهم» before the press instead of
 *  promising a library page it cannot deliver (main 2026-12-04: the label must never lie). The 3+ closest/thin tier is
 *  cancelled (owner ruling 2026-12-04), so it no longer counts as «more». Pure index work: no KV reads, no dish loads. */
export function libraryHasMore(ctx: Context, index: LibraryIndexEntry[], serveUnreviewed: boolean, alsoSeen: string[], _multi: boolean, prefs?: PrefFlags): boolean {
  if (!index.length) return false;
  const seen = alsoSeen.filter((n) => !!n && !!n.trim());
  const c2: Context = { ...ctx, excluded: [...ctx.excluded, ...seen] };
  try {
    const m = multiLibrary(c2, index, serveUnreviewed, 8, 6, prefs);
    if (m.strong.length || m.near.length) return true;
    if (dishNameLibrary(c2, index, serveUnreviewed, 1).length) return true;
    // closest/thin dishes (3+ missing) no longer count as «more»: past ready and missing 1-2 the next press is a
    // Sundus generation, not a shopping page (owner ruling 2026-12-04). serveClosest still exists for the
    // AI-cannot-serve fallback; it is just never the answer to «غيّرهم».
  } catch {
    return true; // an unreadable library never claims «nothing left»
  }
  return false;
}
