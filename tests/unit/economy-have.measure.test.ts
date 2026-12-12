import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { haveSet, multiLibrary } from '../../functions/_lib/library';
import { buildContext, resolveName } from '@/lib/recipe-engine/validate';
import { libraryIndexSchema } from '@/contract/library';
import { getById } from '@/lib/ingredients/taxonomy';
import { gramsOf, groupFor } from '../../scripts/dish-cost.mjs';

/** Owner 2026-12-05 (Ibrahim, via main): «اقتصادي» is not the dish's price. It is the expensive thing the cook does NOT
 *  already have and will still have to pay for. In the ingredient screen the expensive lines the cook picked are out of
 *  the ceiling (they are at home); only the missing expensive lines count. With no picks (the library) every expensive
 *  line counts, so the library number does not move. MEASUREMENT ONLY - reads tags.json, never writes it. */
const MEAT = new Set(['لحمة بقري', 'لحمة مفرومة', 'لحمة ضاني', 'لحمة بتلو/جملي', 'كبدة', 'سجق', 'بسطرمة', 'كوارع/ممبار']);
const POULTRY = new Set(['فراخ', 'بط/حمام/رومي']);
const FISH = new Set(['سمك', 'جمبري/سي فود']);
const NUTS = new Set(['مكسرات']);
const CHEESE = new Set(['جبنه رومي', 'جبنه موزاريلا/شيدر']);
const CHEAP_CHEESE_GROUP = 'جبنه بيضاء/قريش';
const FAT_GROUPS = new Set(['قشطه/كريمه']);
const CREAM = /كريم|قشط|كريمه|قشطه/;
type Fam = 'meat' | 'poultry' | 'fish' | 'nuts' | 'cheese' | 'fat';

function familyOf(name: string): Fam | null {
  const f = groupFor(name)?.group;
  if (!f) return null;
  if (MEAT.has(f)) return 'meat';
  if (POULTRY.has(f)) return 'poultry';
  if (FISH.has(f)) return 'fish';
  if (NUTS.has(f)) return 'nuts';
  if (CHEESE.has(f)) return 'cheese';
  if (f === CHEAP_CHEESE_GROUP && /كريم/.test(name)) return 'cheese'; // جبنة كريمي = مستوردة
  if (FAT_GROUPS.has(f) && CREAM.test(name)) return 'fat';
  return null;
}

type Line = { name: string; family: Fam; grams: number; key: string };
const dishCache = new Map<string, { id: string; name: string; servings: number; lines: Line[] }>();
for (const f of readdirSync('public/library/dish/')) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8'));
  const r = d.recipe ?? d;
  const lines: Line[] = [];
  for (const i of r.ingredients ?? []) {
    const fam = familyOf(i.name);
    if (!fam) continue;
    const g = gramsOf(i);
    if (!g) continue;
    lines.push({ name: i.name, family: fam, grams: g, key: resolveName(i.name).key });
  }
  dishCache.set(r.id ?? d.id, { id: r.id ?? d.id, name: r.name, servings: Number(r.servings ?? 0) || 4, lines });
}
const tags = JSON.parse(readFileSync('public/library/tags.json', 'utf8')) as { id: string; economy: boolean }[];
const tagged = new Set(tags.filter((t) => t.economy).map((t) => t.id));
const index = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));

/** Missing expensive grams per portion for a dish when the cook already has `have` (catalog ids). */
function missing(id: string, have: Set<string>) {
  const d = dishCache.get(id)!;
  const s = { meat: 0, poultry: 0, fish: 0, nuts: 0, cheese: 0, fat: 0 };
  for (const l of d.lines) if (!have.has(l.key)) s[l.family] += l.grams / d.servings;
  return s;
}
/** Same, but "has it" is decided by the price group (the identity of the expensive thing), not the catalog id: a cook who
 *  picked لحمة مفرومة already has the dish's «لحمة بقري مفرومة». */
function missingByGroup(id: string, haveGroups: Set<string>) {
  const d = dishCache.get(id)!;
  const s = { meat: 0, poultry: 0, fish: 0, nuts: 0, cheese: 0, fat: 0 };
  for (const l of d.lines) { const g = groupFor(l.name)?.group; if (g && haveGroups.has(g)) continue; s[l.family] += l.grams / d.servings; }
  return s;
}
function groupsOf(picks: string[]): Set<string> {
  const out = new Set<string>();
  for (const p of picks) { const g = groupFor(p)?.group; if (g) out.add(g); }
  return out;
}

const passes = (p: ReturnType<typeof missing>, cap: number) =>
  p.meat <= cap && p.poultry <= cap && p.fish <= cap && p.nuts <= 15 && p.cheese <= 30 && p.fat <= 15;

function shownFor(picks: string[]): string[] {
  const req = {
    ingredients: picks.map((name) => ({ name })), pantryIngredients: [], mealType: 'lunch' as const, servings: 4,
    preferences: { healthy: false, quick: false }, excludedRecipeNames: [] as string[], count: 3 as const,
  };
  const ctx = buildContext(req as never);
  const m = multiLibrary(ctx, index, false, 8, 6);
  return [...new Set([...m.strong, ...m.near].map((e) => e.id))];
}
function haveOf(picks: string[]): Set<string> {
  const req = {
    ingredients: picks.map((name) => ({ name })), pantryIngredients: [], mealType: 'lunch' as const, servings: 4,
    preferences: { healthy: false, quick: false }, excludedRecipeNames: [] as string[], count: 3 as const,
  };
  const ctx = buildContext(req as never);
  return haveSet(ctx); // the cook's picks plus the pantry the app already assumes (garlic, oil, salt, spices)
}

const SETS: string[][] = [
  ['بصل', 'طماطم', 'توم', 'رز', 'فراخ'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'لحمة مفرومة'],
  ['بصل', 'طماطم', 'بطاطس', 'بيض'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'جبنة بيضاء'],
  ['بصل', 'طماطم', 'رز', 'فراخ', 'بطاطس'],
  ['بصل', 'طماطم', 'توم', 'رز', 'لحمة مفرومة', 'بيض'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'فراخ', 'جبنة بيضاء'],
  ['بصل', 'طماطم', 'توم', 'رز', 'مكرونة', 'بطاطس'],
  ['بصل', 'طماطم', 'توم', 'بطاطس', 'بيض', 'جبنة بيضاء'],
  ['بصل', 'طماطم', 'توم', 'رز', 'فراخ', 'لحمة مفرومة'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'بطاطس', 'جبنة بيضاء'],
  ['بصل', 'طماطم', 'توم', 'رز', 'بيض'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'لحمة مفرومة', 'جبنة بيضاء'],
  ['بصل', 'طماطم', 'توم', 'رز', 'فراخ', 'بيض', 'بطاطس'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'فراخ', 'بطاطس', 'جبنة بيضاء'],
  ['بصل', 'طماطم', 'توم', 'رز', 'لحمة مفرومة', 'بطاطس', 'بيض'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'بيض', 'جبنة بيضاء', 'بطاطس'],
  ['بصل', 'طماطم', 'توم', 'رز', 'فراخ', 'جبنة بيضاء'],
  ['بصل', 'طماطم', 'توم', 'مكرونة', 'لحمة مفرومة', 'بطاطس', 'فراخ'],
  ['بصل', 'طماطم', 'توم', 'رز', 'مكرونة', 'بيض', 'جبنة بيضاء', 'بطاطس'],
];

describe('economy by what the cook still has to pay for (measurement)', () => {
  it('library with no picks: every expensive line counts, the number does not move', () => {
    const none = new Set<string>();
    for (const cap of [60, 70, 80, 100]) {
      const ok = [...dishCache.keys()].filter((id) => passes(missing(id, none), cap));
      console.log(`LIB cap ${cap}: ${ok.length} dishes`);
    }
    const at100 = new Set([...dishCache.keys()].filter((id) => passes(missing(id, none), 100)));
    // 2026-12-12: 384 after the three foreign dishes left the library (recounted, not lowered by hand).
    expect(at100.size).toBe(384); // 2026-12-06 03:30: 385, up from 377. Every one of the eight is a servings correction, not a
    // price change: ar-006, ar-022, ar-026, eg-080, eg-540, wd-018, wd-049, wd-060 each divide the same grams over more
    // portions (ar-006 200 -> 61.5 g meat, wd-060 50 -> 8.3 g), and no ingredient gram moved in any of them. Before that:
    // 2026-12-05 evening 377 (eg-012 left, its missing quantity line now counts as an expensive line); 378 before;
    // 2026-12-05 368 before the broth and «بصلات مفرومين» price fixes; +3 with the ten healthy mains later that day.
  });

  it('20 realistic ingredient sets: economy under the old tag vs under "what is missing"', () => {
    let sumShown = 0, sumOld = 0, sumNew = 0;
    const seen = new Set<string>(), newIds = new Set<string>();
    for (const [n, picks] of SETS.entries()) {
      const shown = shownFor(picks);
      const have = haveOf(picks);
      const old = shown.filter((id) => tagged.has(id));
      const neu = shown.filter((id) => passes(missing(id, have), 100));
      sumShown += shown.length; sumOld += old.length; sumNew += neu.length;
      shown.forEach((id) => seen.add(id)); neu.forEach((id) => newIds.add(id));
      console.log(`SET ${n + 1} (${picks.join('+')}): shown ${shown.length} | old ${old.length} | new ${neu.length}`);
    }
    console.log(`TOTAL shown ${sumShown} | old ${sumOld} | new ${sumNew} | distinct dishes ${seen.size}, economy-new distinct ${newIds.size}`);
    expect(sumShown).toBeGreaterThan(0);
  });

  it('the same 20 sets, coverage by price group instead of catalog id', () => {
    let sumShown = 0, sumOld = 0, sumNew = 0;
    const ids = new Set<string>();
    for (const picks of SETS) {
      const shown = shownFor(picks); const haveG = groupsOf(picks);
      const neu = shown.filter((id) => passes(missingByGroup(id, haveG), 100));
      sumShown += shown.length; sumOld += shown.filter((id) => tagged.has(id)).length; sumNew += neu.length;
      neu.forEach((id) => ids.add(id));
    }
    console.log(`GROUP-LEVEL TOTAL shown ${sumShown} | old ${sumOld} | new ${sumNew} | distinct economy ${ids.size}`);
    for (const cap of [60, 70, 80, 100]) {
      let sum = 0; const d = new Set<string>();
      for (const picks of SETS) {
        const shown = shownFor(picks); const haveG = groupsOf(picks);
        for (const id of shown) if (passes(missingByGroup(id, haveG), cap)) { sum += 1; d.add(id); }
      }
      console.log(`GROUP-LEVEL CAPS ${cap}: entries ${sum}, distinct ${d.size}`);
    }
    const picks = ['بصل', 'طماطم', 'توم', 'مكرونة'];
    const haveG = groupsOf(picks);
    const haveG2 = groupsOf([...picks, 'لحمة مفرومة']);
    for (const id of shownFor([...picks, 'لحمة مفرومة'])) {
      const a = passes(missingByGroup(id, haveG2), 100), b = passes(missingByGroup(id, haveG), 100);
      if (a && !b) {
        const d = dishCache.get(id)!;
        const mm = missingByGroup(id, haveG);
        console.log(`GROUP-FLIP ${id} ${d.name}: من غير لحمة مفرومة → لحوم ${mm.meat.toFixed(0)} جم ناقصة → مش اقتصادي | مع لحمة مفرومة عند الكوك → اقتصادي ${a}`);
        break;
      }
    }
    expect(sumShown).toBeGreaterThan(0);
  });

  it('economy = cheap missing AND few missing: limits 2/3/4/5', () => {
    // Owner 2026-12-05 (via main): the chip needs a second condition - how many things are missing at all. Missing count is
    // the one the screen already shows (the dish's core ingredients the cook does not have). Price-group coverage, cap 100.
    const rows: { id: string; name: string; set: number; miss: string[]; cheap: boolean }[] = [];
    for (const [n, picks] of SETS.entries()) {
      const shown = shownFor(picks); const haveG = groupsOf(picks); const have = haveOf(picks);
      for (const id of shown) {
        const e = index.find((x) => x.id === id)!;
        const miss = (e.coreIds ?? []).filter((c) => !have.has(c));
        rows.push({ id, name: dishCache.get(id)?.name ?? e.name, set: n, miss, cheap: passes(missingByGroup(id, haveG), 100) });
      }
    }
    const cheap = rows.filter((r) => r.cheap);
    console.log(`base: shown ${rows.length} | cheap-missing ${cheap.length}`);
    for (const lim of [0, 1, 2, 3, 4, 5]) {
      const keep = cheap.filter((r) => r.miss.length <= lim);
      const perScreen = new Map<number, number>();
      for (const r of keep) perScreen.set(r.set, (perScreen.get(r.set) ?? 0) + 1);
      const avg = (keep.length / 20).toFixed(1);
      console.log(`LIMIT ${lim}: economy ${keep.length} of ${rows.length} | distinct ${new Set(keep.map((r) => r.id)).size} | avg per screen ${avg} | screens with 0: ${[...Array(20).keys()].filter((i) => !perScreen.get(i)).length}`);
    }
    const dropped = cheap.filter((r) => r.miss.length > 1).sort((a, b) => b.miss.length - a.miss.length);
    console.log(`dropped at <=1: ${dropped.length}`);
    const seen = new Set<string>();
    for (const r of dropped) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      if (seen.size > 10) break;
      console.log(`  ${r.id} ${r.name}: ناقص ${r.miss.length} — ${r.miss.map((c) => getById(c)?.nameAr ?? c).join('، ')}`);
    }
    expect(cheap.length).toBeGreaterThan(0);
  });

  it('caps 60/70/80/100 across the same 20 sets', () => {
    for (const cap of [60, 70, 80, 100]) {
      let sum = 0; const ids = new Set<string>();
      for (const picks of SETS) {
        const shown = shownFor(picks); const have = haveOf(picks);
        for (const id of shown) if (passes(missing(id, have), cap)) { sum += 1; ids.add(id); }
      }
      console.log(`CAPS ${cap}: economy entries ${sum}, distinct ${ids.size}`);
    }
    expect(true).toBe(true);
  });

  it('the same dish flips on whether the cook has the expensive thing', () => {
    // Walk the real screen lists: a dish whose missing expensive line is over the ceiling becomes economy the moment
    // that line is one of the cook's picks. Meat/fish first; nuts/cheese/fat examples listed after.
    const cands: { id: string; name: string; fam: Fam; grams: number; line: string; key: string; picks: string[]; old: boolean }[] = [];
    for (const picks of SETS) {
      const shown = shownFor(picks);
      for (const id of shown) {
        const d = dishCache.get(id)!;
        const have = haveOf(picks);
        const m = missing(id, have);
        for (const [fam, g] of Object.entries(m) as [Fam, number][]) {
          const over = fam === 'nuts' ? g > 15 : fam === 'cheese' ? g > 30 : fam === 'fat' ? g > 15 : g > 100;
          if (!over) continue;
          const line = d.lines.find((l) => l.family === fam && !have.has(l.key))!;
          cands.push({ id, name: d.name, fam, grams: g, line: line.name, key: line.key, picks, old: tagged.has(id) });
        }
      }
    }
    const order: Fam[] = ['meat', 'poultry', 'fish', 'cheese', 'fat', 'nuts'];
    cands.sort((a, b) => order.indexOf(a.fam) - order.indexOf(b.fam));
    console.log(`OVER-CEILING cases on the 20 screens: ${cands.length}`);
    for (const c of cands.slice(0, 8)) console.log(`  ${c.id} ${c.name}: ${c.fam} ${c.grams.toFixed(0)} جم ناقصة من «${c.line}» (old tag ${c.old})`);
    const pick = cands[0]!;
    const withPick = [...pick.picks, getById(pick.key)?.nameAr ?? pick.line];
    const after = passes(missing(pick.id, haveOf(withPick)), 100);
    console.log(`FLIP ${pick.id} ${pick.name} [old tag ${pick.old}]: «${pick.line}» ${pick.grams.toFixed(0)} جم للفرد ناقصة → مش اقتصادي | مع «${withPick[withPick.length - 1]}» عند الكوك → اقتصادي ${after}`);
    console.log(`  set: ${pick.picks.join('+')} → ${withPick.join('+')}`);
    expect(after).toBe(true);
  });
});
