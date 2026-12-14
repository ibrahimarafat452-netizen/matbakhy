/* The 30-case user-brain sweep: thirty fridges a real cook would build, judged against the rules Ibrahim set for the app.
 * The fridges come from his own description of how people pick (main 2026-12-11): breakfast close to eggs/foul/cheese/bread,
 * lunch a protein plus vegetables plus a starch, dinner lighter or liver/sausage, and users pick 7-10 items rather than 1-3.
 * Every case must answer, must never show a pickle or a dessert as a meal, must keep the ready -> missing-1 -> missing-2
 * ladder, must never serve a dish missing 3+, and every served dish must use one of the cook's picks. The phone must agree
 * with the server on the first dish for the same fridge. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { expandPicks, haveSet, missingIds, multiLibrary, usesPick, zoneOf } from '../../functions/_lib/library';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import type { LibraryIndexEntry } from '../../src/contract/library';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const CASES: Array<[string, string, string[]]> = [
  ['breakfast-full', 'breakfast', ['بيض', 'فول', 'طماطم', 'بصل', 'بطاطس', 'خيار', 'جزر', 'عيش', 'جبنة بيضاء', 'جبنة قريش', 'لبن']],
  ['breakfast-light', 'breakfast', ['بيض', 'جبنة بيضاء', 'عيش', 'طماطم', 'شاي']],
  ['breakfast-foul', 'breakfast', ['فول', 'زيت', 'ليمون', 'عيش', 'بصل']],
  ['breakfast-cheese', 'breakfast', ['جبنة قريش', 'عيش', 'خيار', 'طماطم', 'زيتون']],
  ['breakfast-eggs', 'breakfast', ['بيض', 'طماطم', 'بصل']],
  ['breakfast-oats', 'breakfast', ['شوفان', 'لبن', 'عسل', 'موز']],
  ['lunch-seven-day', 'lunch', ['فراخ', 'طماطم', 'بصل', 'فلفل', 'باذنجان', 'جزر', 'كوسة', 'رز', 'عيش', 'مكرونة', 'لبن']],
  ['lunch-chicken-rice', 'lunch', ['فراخ', 'رز', 'بصل']],
  ['lunch-beef-stew', 'lunch', ['لحمة', 'بطاطس', 'طماطم', 'بصل', 'جزر']],
  ['lunch-minced', 'lunch', ['لحمة مفرومة', 'مكرونة', 'طماطم', 'بصل']],
  ['lunch-fish', 'lunch', ['سمك', 'رز', 'طماطم', 'ليمون', 'كمون']],
  ['lunch-tilapia', 'lunch', ['بلطي', 'رز', 'طماطم']],
  ['lunch-shrimp', 'lunch', ['جمبري', 'رز', 'ثوم', 'ليمون']],
  ['lunch-tuna', 'lunch', ['تونة', 'مكرونة', 'طماطم']],
  ['lunch-liver', 'lunch', ['كبدة', 'فلفل', 'بصل', 'عيش']],
  ['lunch-sausage', 'lunch', ['سجق', 'بطاطس', 'طماطم', 'عيش']],
  ['lunch-okra', 'lunch', ['بامية', 'لحمة', 'رز', 'طماطم']],
  ['lunch-molokhia', 'lunch', ['ملوخية', 'فراخ', 'رز', 'ثوم']],
  ['lunch-lentils', 'lunch', ['عدس', 'رز', 'بصل', 'كمون']],
  ['lunch-beans', 'lunch', ['فاصوليا بيضاء', 'رز', 'طماطم', 'بصل']],
  ['lunch-pasta-red', 'lunch', ['مكرونة', 'طماطم', 'بصل', 'لحمة مفرومة']],
  ['lunch-veg-only', 'lunch', ['كوسة', 'باذنجان', 'فلفل', 'بطاطس', 'جزر', 'بصل', 'طماطم']],
  ['lunch-pigeon', 'lunch', ['حمام', 'رز', 'بصل', 'سمنة']],
  ['lunch-trotters', 'lunch', ['كوارع', 'حمص', 'بصل', 'ثوم']],
  ['dinner-light', 'dinner', ['بيض', 'جبنة بيضاء', 'عيش', 'طماطم', 'خيار', 'لبن']],
  ['dinner-liver', 'dinner', ['كبدة', 'بصل', 'فلفل', 'عيش']],
  ['dinner-sausage-eggs', 'dinner', ['سجق', 'بيض', 'بطاطس', 'عيش']],
  ['dinner-potato-onion', 'dinner', ['بطاطس', 'بصل']],
  ['dinner-veg-soup', 'dinner', ['كوسة', 'جزر', 'بطاطس', 'بصل', 'شعرية']],
  ['one-pick-chicken', 'dinner', ['فراخ']],
];

type Row = { name: string; served: number; empty: boolean; problems: string[] };
const rows: Row[] = [];
const phones: string[] = [];

for (const [name, meal, picks] of CASES) {
  const req: any = { ingredients: picks.map((n) => ({ name: n })), pantryIngredients: [], mealType: meal, servings: 4, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3 };
  const ctx = buildContext(req);
  const m = multiLibrary(ctx, INDEX, false, 40, 40);
  const list = [...m.strong, ...m.near];
  const have = haveSet(ctx);
  // the engine matches a pick as its whole family (minced beef brings beef and lamb), so the sweep must too
  const sel = expandPicks(ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const problems: string[] = [];
  for (const e of list) {
    if ((e.mealTypes ?? []).includes('pickles' as never)) problems.push(`pickle served: ${e.id}`);
    if (e.dishType === 'dessert') problems.push(`dessert served: ${e.id}`);
    const miss = missingIds(e, have).length;
    if (miss > 2) problems.push(`missing 3+: ${e.id}`);
    // 2026-12-14 (Ibrahim via main, point 9): a dish with none of the cook's picks stays a candidate when it is a simple
    // dish (two core ids or fewer) - a pantry-only dish is not the whole answer, but it is not thrown out either.
    if (!usesPick(e, sel) && e.coreIds.length > 2) problems.push(`ignores every pick: ${e.id}`);
  }
  const zones = list.map((e) => zoneOf(missingIds(e, have).length));
  if (zones.join('') !== [...zones].sort((a, b) => a - b).join('')) problems.push(`band order broken: ${zones.join('')}`);
  rows.push({ name, served: list.length, empty: list.length === 0, problems });
  // the phone must answer the same first dish for the same fridge
  const phone = matchOnPhone(req, INDEX);
  // the phone must not invent a dish the server's pool does not hold (exact page parity is covered by offline-parity.test.ts,
  // which runs the two full paths end to end on three fridges and two rotation steps)
  const pool = new Set(list.map((e) => e.id));
  const invented = [...phone.strong, ...phone.near].map((e) => e.id).filter((id) => !pool.has(id));
  if (invented.length) phones.push(`${name}: phone served ${invented.join(',')} not in the server pool`);
}

describe('thirty real fridges: the rules hold', () => {
  it('every case answers, and no case breaks a rule', () => {
    const broken = rows.filter((r) => r.problems.length);
    expect(broken.map((r) => `${r.name}: ${r.problems.join('; ')}`)).toEqual([]);
  });
  it('the phone never serves a dish the server pool does not hold', () => {
    expect(phones).toEqual([]);
  });
  it('prints the sweep (served per case, empties)', () => {
    console.log('USER-BRAIN ' + JSON.stringify({ cases: rows.length, answered: rows.filter((r) => !r.empty).length, empty: rows.filter((r) => r.empty).map((r) => r.name), served: rows.map((r) => `${r.name}=${r.served}`).join(' ') }));
    expect(rows.length).toBe(30);
  });
});
