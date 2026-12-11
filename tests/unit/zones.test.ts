import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { EXTRA_NAMES, closestLibrary, expandPicks, haveSet, hiddenFor, missingLabels, multiLibrary, zoneOf, zoneSort } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctx = (keys: string[], mealType = 'any'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);
const e = (o: Partial<LibraryIndexEntry> & { id: string; coreIds: string[] }): LibraryIndexEntry => ({ name: 'طبق ' + o.id, reviewed: true, hasContent: true, dishType: 'stew', mealTypes: ['lunch', 'dinner'], ...o } as LibraryIndexEntry);
const all = (keys: string[], idx = index, meal = 'any') => { const c = ctx(keys, meal); const m = multiLibrary(c, idx, false, 500, 500); return { c, strong: m.strong, near: m.near }; };

describe('zone data', () => {
  it('every dish has defining ids and all of them are core ids', () => {
    // 2026-12-11 (Ibrahim via main): the defining set is derived by rule (protein + starch + anything the name says), so a
    // dish can carry more than three. It is still a subset of the dish's own core ids, and a dish with no catalog core has none.
    for (const d of index) {
      const def = d.defIds ?? [];
      expect(def.every((i) => d.coreIds.includes(i)), d.id).toBe(true);
      expect(def.length, d.id).toBeLessThanOrEqual(12);
    }
  });
  it('reviewer fixes are in: shrimp is core and defining in mt-094 and mt-095', () => {
    for (const id of ['mt-094', 'mt-095']) { const d = index.find((x) => x.id === id)!; expect(d.coreIds).toContain('shrimp'); expect(d.defIds).toContain('shrimp'); }
  });
});

describe('zone matrix (fixtures)', () => {
  const dish = e({ id: 'd1', coreIds: ['chicken', 'rice', 'peas', 'carrot', 'cream'], defIds: ['chicken', 'rice'] });
  it('ready: everything core is here', () => {
    const r = all(['chicken', 'rice', 'peas', 'carrot', 'cream'], [dish]);
    expect(r.strong.map((x) => x.id)).toEqual(['d1']); expect(r.near).toEqual([]);
  });
  it('missing 1-2: named, still shown', () => {
    const r = all(['chicken', 'rice', 'peas', 'carrot'], [dish]);
    expect(r.near.map((x) => x.id)).toEqual(['d1']); expect(missingLabels(dish, haveSet(r.c))).toEqual(['قشطة']);
    expect(zoneOf(1)).toBe(1); expect(zoneOf(2)).toBe(1);
  });
  it('missing 3+: not served (the shopping tier is cancelled, owner ruling 2026-12-04), but never hidden by a percentage', () => {
    const r = all(['chicken', 'rice'], [dish]);
    expect(r.strong).toEqual([]); expect(r.near).toEqual([]); // 3+ missing: neither ready nor missing 1-2, so the library stays silent and Sundus is next
    expect(missingLabels(dish, haveSet(r.c)).length).toBe(3); expect(zoneOf(3)).toBe(2); // the dish is out of the list, not out of the library
  });
  it('hidden ONLY when a defining ingredient is missing with no swap', () => {
    expect(all(['chicken', 'peas', 'carrot'], [dish]).near).toEqual([]); // rice (defining) missing
    expect(hiddenFor(dish, haveSet(ctx(['chicken', 'peas'])))).toBe(true);
    expect(hiddenFor(dish, haveSet(ctx(['chicken', 'rice'])))).toBe(false);
  });
  it('a swap family stands in only for the same thing: beef for lamb, ghee for butter, lettuce for cucumber', () => {
    // 2026-12-11 (Ibrahim via main): the cheese, poultry, fish, bean and yogurt families were removed, so the two swap
    // assertions that used them (tilapia for fish, white cheese for رومي) now assert the opposite: no stand-in at all.
    const lamb = e({ id: 'l', coreIds: ['lamb', 'rice'], defIds: ['lamb', 'rice'] });
    const fish = e({ id: 'f', coreIds: ['tilapia', 'rice'], defIds: ['tilapia', 'rice'] });
    const fry = e({ id: 'g', coreIds: ['flour', 'butter'], defIds: ['flour', 'butter'] });
    const om = e({ id: 'o', coreIds: ['eggs', 'romi_cheese'], defIds: ['eggs', 'romi_cheese'] });
    const beans = e({ id: 'b', coreIds: ['red_beans', 'rice'], defIds: ['red_beans', 'rice'] });
    const sal = e({ id: 's', coreIds: ['lettuce', 'tomato'], defIds: ['lettuce'] });
    const have = (keys: string[]) => haveSet(ctx(keys));
    expect(hiddenFor(lamb, have(['beef', 'rice']))).toBe(false); expect(missingLabels(lamb, have(['beef', 'rice']))[0]).toContain('بدلها');
    expect(hiddenFor(fry, have(['flour', 'ghee']))).toBe(false);
    expect(hiddenFor(sal, have(['cucumber', 'tomato']))).toBe(false);
    // removed families: a different cheese, a different fish, a different bean are missing ingredients, not stand-ins
    // 2026-12-11 (Ibrahim via main, confirmed): one forgiving «سمك» stands in for every named fish, so a tilapia dish opens on
    // it (src/contract/genericStandins.ts). A shrimp dish still needs shrimp - the named fish never stands in for another.
    expect(hiddenFor(fish, have(['fish', 'rice']))).toBe(false);
    const shrimp = e({ id: 'sh', coreIds: ['shrimp', 'rice'], defIds: ['shrimp', 'rice'] });
    expect(hiddenFor(shrimp, have(['tilapia', 'rice']))).toBe(true);
    expect(hiddenFor(om, have(['eggs', 'white_cheese']))).toBe(true);
    expect(hiddenFor(om, have(['eggs']))).toBe(true);
    expect(hiddenFor(beans, have(['white_beans', 'rice']))).toBe(true);
    // 2026-12-11 (main, final): the hand-written list is the authority again, so a dish whose list says lamb still needs
    // lamb - a chicken kitchen hides it, exactly as before the mechanical rule. The swap family above still lets beef stand in.
    expect(hiddenFor(lamb, have(['chicken', 'rice']))).toBe(true); // poultry is not red meat
  });
  it('order: ready, then 1-2 missing, then 3+ (fewest missing first); with 2 picks, more picks first inside a zone', () => {
    const a = e({ id: 'a', coreIds: ['rice', 'lentils', 'x1', 'x2', 'x3'], defIds: ['rice'] });
    const b = e({ id: 'b', coreIds: ['rice', 'lentils', 'x1', 'x2', 'x3', 'x4'], defIds: ['rice'] });
    const c = e({ id: 'c', coreIds: ['rice', 'x1'], defIds: ['rice'] });
    const d = e({ id: 'd', coreIds: ['rice', 'lentils'], defIds: ['rice'] });
    const h = haveSet(ctx(['rice', 'lentils']));
    expect(zoneSort([b, a, c, d], h, new Set(['rice', 'lentils'])).map((x) => x.id)).toEqual(['d', 'c', 'a', 'b']);
  });
  it('a dish must use a pick, and the picked protein', () => {
    const noPick = e({ id: 'n', coreIds: ['beef', 'rice'], defIds: ['beef'] });
    expect(all(['chicken'], [noPick]).near).toEqual([]);
    // 2026-12-11 (main): the AI-down fallback is the one path that does not hide a dish missing its defining part - it
    // labels it, so the cook gets «ناقصك لحمة» instead of an error when the chain is down.
    expect(closestLibrary(ctx(['rice']), [noPick], false).map((x) => x.id)).toEqual(['n']);
    // 2026-12-11 (Ibrahim via main): beef is a protein, so it is defining by rule - a dish missing it is hidden, never a
    // "closest" card. The dish that does show is one whose missing core is a vegetable, which is what this rule leaves open.
    const ok = e({ id: 'k', coreIds: ['zucchini', 'rice'], defIds: ['rice'] });
    expect(closestLibrary(ctx(['rice']), [ok], false).map((x) => x.id)).toEqual(['k']);
  });
});

describe('real library: whole-library simulation', () => {
  const cases: [string, string[]][] = [['chicken', ['chicken']], ['potato', ['potato']], ['chicken+rice', ['chicken', 'rice']], ['tilapia', ['tilapia']], ['beef', ['beef']], ['eggs', ['eggs']]];
  const rows: string[] = ['| pick | uses it | ready | missing 1-2 | missing 3+ | hidden |', '|---|---|---|---|---|---|'];
  for (const [label, keys] of cases) {
    it(label, () => {
      const r = all(keys); const h = haveSet(r.c);
      const z = [0, 0, 0]; for (const x of [...r.strong, ...r.near]) z[zoneOf(x.coreIds.filter((i) => !h.has(i)).length)]!++;
      const uses = index.filter((x) => (x.allIds ?? x.coreIds).some((i) => expandPicks(keys).has(i)) && x.kind !== 'side').length;
      rows.push(`| ${label} | ${uses} | ${z[0]} | ${z[1]} | ${z[2]} | ${uses - z[0]! - z[1]! - z[2]!} |`);
      expect(z[0]! + z[1]! + z[2]!).toBeGreaterThan(0);
      writeFileSync('/tmp/zone-sim.md', rows.join('\n') + '\n');
    });
  }
});

describe('missing labels are always Arabic words, never a raw id', () => {
  it('every core id of every dish resolves to an Arabic name', () => {
    const bad: string[] = [];
    // 2026-12-11 (main): tomato and onion are assumed in every kitchen, so they never come back as a missing label - the probe
    // skips them; every other core id must still resolve to an Arabic word.
    const assumed = new Set(['tomato', 'onion']);
    for (const d of index) for (const id of d.coreIds) { if (assumed.has(id)) continue; const probe = e({ id: 'p', coreIds: [id], defIds: [id] }); const l = missingLabels(probe, new Set()); if (!l.length || !/[\u0600-\u06FF]/.test(l[0]!)) bad.push(d.id + ':' + id); }
    expect(bad).toEqual([]);
  });
  it('no extra name is empty or contains a Latin letter (allergy/vegan labels stay honest: crab sticks are not crab)', () => {
    for (const [id, nm] of Object.entries(EXTRA_NAMES)) { expect(nm.trim().length, id).toBeGreaterThan(0); expect(nm, id).not.toMatch(/[A-Za-z]/); }
    expect(EXTRA_NAMES.crab_sticks).toContain('كراب ستيك');
  });
});
