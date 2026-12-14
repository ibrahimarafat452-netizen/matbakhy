/* eslint-disable @typescript-eslint/no-explicit-any -- loose env/body fixtures, test file only */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema, fitsPrefs } from '../../src/contract/library';
import { multiLibrary } from '../../functions/_lib/library';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';
import type { Context } from '../../src/lib/recipe-engine/validate';

/** Owner 2026-12-05 (Ibrahim, via main; QA reproduced it live: كبدة + صحي+سريع+اقتصادي came back with eg-029/eg-028, quick only).
 *  No chip is ever dropped in silence. Nothing in common is an empty screen; two chips with dishes and a third with none is
 *  those two chips' dishes plus a line naming the third. */
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; });
const ctx = (keys: string[]): Context => ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantryKeys: new Set(), servings: 4, quick: false, excluded: [], mealType: 'lunch' } as unknown as Context);
const NAMES: Record<string, string> = { liver: 'كبدة', tuna: 'تونة', fish: 'سمك', shrimp: 'جمبري', rice: 'رز', garlic: 'توم' };
const phone = (picks: string[], prefs: Partial<Record<'healthy' | 'quick' | 'economy', boolean>>, L: typeof list = list) => matchOnPhone({ ingredients: picks.map((id) => ({ name: NAMES[id] ?? id, id })), pantryIngredients: [], mealType: 'lunch', servings: 4, preferences: prefs, excludedRecipeNames: [], count: 3 } as any, L as any);
const server = (picks: string[], prefs: Partial<Record<'healthy' | 'quick' | 'economy', boolean>>, L: typeof list = list) => multiLibrary(ctx(picks), L as never, true, 8, 6, prefs as never);
// the tags change as the review moves, so the "one chip has nothing" case is built from the data rather than hoped for:
// every candidate for these picks is stripped of the chip, and the two-chip answer must still name it.
const noEconomy = list.map((e) => ({ ...e, economy: false }));
const ALL = { healthy: true, quick: true, economy: true };

describe('multi-chip: nothing is dropped in silence', () => {
  it('تونة + صحي+سريع+اقتصادي: the tuna salad answers, and nothing is dropped', () => {
    // main 2026-12-06: the economy tag is the grade rule again. hm-007's tuna is canned tuna (fish, 120 g limit) and the
    // dish carries 80 g a person, so it is economy and all three chips hold. The old cost rule had called it expensive.
    const s = server(['tuna'], ALL);
    expect(s.dropped).toEqual([]);
    // 2026-12-11 (main): mt-044 used to miss an assumed staple, so it now clears the three chips too - the tuna answer is
    // still there and nothing is dropped.
    // 2026-12-11 (main): the reviewed essentials name tomato and cucumber for hm-007 «سلطة تونة بالليمون», so a tuna-only
    // fridge no longer reaches it - mt-044 is the tuna answer on its own now.
    // 2026-12-12 (main, approved): the review took cucumber out of hm-007's essentials, so the tuna-only fridge reaches it
    // again and both tuna salads answer.
    expect([...s.strong, ...s.near].map((e) => e.id)).toEqual(['mt-044', 'hm-007']);
    const p = phone(['tuna'], ALL);
    expect(p.dropped).toEqual([]);
    expect([...p.strong, ...p.near].map((e) => e.id)).toEqual(['mt-044', 'hm-007']);
    const g = by.get('hm-007')!;
    expect(g.healthy).toBe(true);
    expect(g.quick).toBe(true);
    expect(g.economy).toBe(true);
  });

  it('تونة + صحي+سريع: the tuna salad on both paths, nothing named', () => {
    const s = server(['tuna'], { healthy: true, quick: true });
    // 2026-12-11 (main): mt-044 used to miss an assumed staple, so it now clears the three chips too - the tuna answer is
    // still there and nothing is dropped.
    // 2026-12-11 (main): the reviewed essentials name tomato and cucumber for hm-007 «سلطة تونة بالليمون», so a tuna-only
    // fridge no longer reaches it - mt-044 is the tuna answer on its own now.
    // 2026-12-12 (Ibrahim via main, approved): tuna counts as fish, so the general fish dishes open on a tuna-only fridge.
    // hm-017 is one of them and clears both chips, so three dishes answer now instead of two.
    // 2026-12-14 (Ibrahim via main): a salad no longer leads while a cooked dish is available, so the ORDER of these three
    // moves with the tier rule. This case is about the tuna answer existing on both paths with nothing dropped, so it reads
    // the set; the order itself is pinned by first-card.test.ts.
    expect([...s.strong, ...s.near].map((e) => e.id).slice().sort()).toEqual(['hm-007', 'hm-017', 'mt-044']);
    expect(s.dropped).toEqual([]);
    const p = phone(['tuna'], { healthy: true, quick: true });
    // 2026-12-13 (Ibrahim via main): both paths now run the same zoneSort, so the phone agrees with the server - mt-044
    // first, hm-017 second. The 2026-12-12 note recorded a real difference between the two paths; this change removes it.
    expect([...p.strong, ...p.near].map((e) => e.id).slice().sort()).toEqual(['hm-007', 'hm-017', 'mt-044']);
  });

  it('a single chip is never dropped: كبدة + سريع answers with quick dishes and drops nothing', () => {
    const s = server(['liver'], { quick: true });
    expect(s.dropped).toEqual([]);
    expect(s.strong.length + s.near.length).toBeGreaterThan(0);
    for (const e of [...s.strong, ...s.near]) expect(by.get(e.id)?.quick).toBe(true);
  });

  it('two chips answer, the third is named: جمبري+رز+توم serves healthy+quick dishes and reports economy unavailable', () => {
    const s = server(['shrimp', 'rice', 'garlic'], ALL, noEconomy);
    const served = [...s.strong, ...s.near];
    expect(served.length).toBeGreaterThan(0);
    expect(s.dropped).toEqual(['economy']);
    for (const e of served) expect(fitsPrefs({ healthy: e.healthy, quick: e.quick, economy: e.economy }, { healthy: true, quick: true })).toBe(true);
  });

  it('phone and server answer the same partial page (same ids, same named chip)', () => {
    const s = server(['shrimp', 'rice', 'garlic'], ALL);
    const p = phone(['shrimp', 'rice', 'garlic'], ALL);
    expect([...p.strong, ...p.near].map((e) => e.id).sort()).toEqual([...s.strong, ...s.near].map((e) => e.id).sort());
    expect(p.dropped).toEqual(s.dropped);
  });

  it('no served dish ever fails a chip that was not named as unavailable (fifteen fridges x every chip combination)', () => {
    const SETS = [
      ['liver'], ['fish'], ['chicken', 'potato', 'tomato', 'onion'], ['rice', 'chicken', 'onion', 'tomato', 'potato'],
      ['okra', 'beef', 'tomato'], ['lentils', 'rice', 'onion'], ['eggs', 'tomato', 'onion'], ['molokhia', 'garlic', 'onion'],
      ['pasta', 'tomato', 'onion'], ['potato', 'onion', 'eggs'], ['chicken', 'potato', 'tomato', 'onion', 'carrot', 'zucchini', 'pepper'],
      ['beef', 'onion', 'rice'], ['zucchini', 'tomato', 'garlic'], ['tuna', 'bread', 'onion'], ['shrimp', 'rice', 'garlic'],
    ];
    const COMBOS = [{ healthy: true, quick: true, economy: true }, { healthy: true, quick: true }, { healthy: true, economy: true }, { quick: true, economy: true }, { healthy: true }, { quick: true }, { economy: true }];
    let bad = 0;
    for (const picks of SETS) for (const prefs of COMBOS) {
      const m = server(picks, prefs);
      for (const e of [...m.strong, ...m.near]) {
        const g = by.get(e.id)!;
        for (const k of ['healthy', 'quick', 'economy'] as const) {
          if (prefs[k] && !m.dropped.includes(k) && g[k] !== true) { bad++; console.log('FAIL', picks.join('+'), JSON.stringify(prefs), e.id, k, 'dropped', m.dropped); }
        }
      }
    }
    expect(bad).toBe(0);
  });
});

describe('multi-chip through handleGenerate', () => {
  // the handler is given the index with the tag file already merged, the way loadLibraryIndex builds it in production
  const index = list;
  const dishes: Record<string, unknown> = {};
  for (const f of readdirSync('public/library/dish')) dishes[f.replace('.json', '')] = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8'));
  const env = (): any => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 's', ALLOWED_ORIGIN: 'https://x', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });

  it('كبدة + الصلاتة: 200 with the two liver dishes, and «economy» named as the chip with nothing', async () => {
    // the doctors' final file made both liver dishes healthy as well as quick. Under the cost rule (main 2026-12-06) both
    // cost 62 EGP a portion, over the 30 EGP ceiling, so the economy chip is empty here and must be named rather than dropped.
    const body: any = validBody({ ingredients: [{ name: 'كبدة' }], mealType: 'lunch', count: 3, preferences: ALL });
    const res = await handleGenerate(postGenerate(body), env(), { providers: [], libraryIndex: index, libraryDishes: dishes } as any);
    const b: any = await res.json();
    expect(res.status).toBe(200);
    // 2026-12-11 (main): with tomato assumed, two more liver dishes clear the chips (mt-042, tb-039); the two the case is
    // about are still served and nothing is dropped.
    // 2026-12-11 (main, final): the defining list is the hand-written one again, so hm-002 «كبدة بالطحينة» is back to
    // having flour in its list and stays out of this chip answer. The two liver dishes the case is about lead.
    // 2026-12-11 (main): the reviewed essentials take eg-028 out (its list now needs pepper, which this fridge has not) and
    // bring hm-002 «كبدة بالطحينة» in (tahini is its only other core).
    // 2026-12-12 (main, approved): eg-028 «كبدة إسكندري» stands on liver alone after the essentials review (cumin, chili and
    // pepper are not essentials), so it is served with the other liver dishes now.
    expect((b.recipes ?? []).map((r: any) => r.id).sort()).toEqual(['eg-028', 'eg-029', 'hm-002', 'mt-042', 'tb-039']);
    expect(b.metadata?.prefsDropped).toEqual(['economy']);
    for (const r of b.recipes) { const g = by.get(r.id); if (g) { expect(g.healthy).toBe(true); expect(g.quick).toBe(true); expect(g.economy).toBe(false); } }
  });

  it('جمبري+رز+توم + الصلاتة: serves the two-chip dishes and says «economy» is the one that has nothing', async () => {
    const body: any = validBody({ ingredients: [{ name: 'جمبري' }, { name: 'رز' }, { name: 'توم' }], mealType: 'lunch', count: 3, preferences: ALL });
    const res = await handleGenerate(postGenerate(body), env(), { providers: [], libraryIndex: index.map((e: any) => ({ ...e, economy: false })), libraryDishes: dishes } as any);
    const b: any = await res.json();
    expect(res.status).toBe(200);
    expect((b.recipes ?? []).length).toBeGreaterThan(0);
    expect(b.metadata?.prefsDropped).toEqual(['economy']);
    for (const r of b.recipes) { const g = by.get(r.id); if (g) { expect(g.healthy).toBe(true); expect(g.quick).toBe(true); } }
  });
});
