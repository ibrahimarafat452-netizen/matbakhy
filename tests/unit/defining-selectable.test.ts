import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defOf } from '../../functions/_lib/scoring';
import { hiddenFor } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim 2026-12-11 (via main): the hand-written, dish-by-dish list IS the authority. The mechanical rule that computed
 *  the defining ids - the protein, the starchy base, and the ingredient the dish's name mentions - is gone from the code,
 *  and the reviewed list that was in the data before db1b368 is the source again. */
const INDEX = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const byId = new Map(INDEX.map((e) => [e.id, e]));

describe('the defining ids are the reviewed list, not a rule', () => {
  it('defOf is exactly the hand-written list on every dish', () => {
    const bad: string[] = [];
    for (const e of INDEX) {
      const want = JSON.stringify(e.defIds ?? []);
      const got = JSON.stringify(defOf(e));
      if (want !== got) bad.push(`${e.id}: list ${want} vs defOf ${got}`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(bad.length).toBe(0);
  });

  it('nothing is computed from the protein, the carbs or the dish name any more', () => {
    // a dish made of chicken and rice with NO hand-written list: the old rule would have made both defining, so it would be
    // hidden in an empty kitchen. With the rule gone the list is empty, so nothing is defining and nothing is hidden.
    const probe = { id: 'probe-rule', name: 'أرز بالفراخ', coreIds: ['chicken', 'rice'], reviewed: true, hasContent: true } as LibraryIndexEntry;
    expect(defOf(probe)).toEqual([]);
    expect(hiddenFor(probe, new Set())).toBe(false);
    // and a name that mentions an ingredient no longer pulls it in either: «محشي طماطم بالرز» without a list
    const named = { id: 'probe-name', name: 'محشي طماطم بالرز', coreIds: ['tomato', 'rice'], reviewed: true, hasContent: true } as LibraryIndexEntry;
    expect(defOf(named)).toEqual([]);
    // a dish with a list is guarded by it, and only by it
    const listed = { ...named, defIds: ['rice'] } as LibraryIndexEntry;
    expect(defOf(listed)).toEqual(['rice']);
    expect(hiddenFor(listed, new Set())).toBe(true);
  });

  it('a hand-written id the fridge screen cannot offer still counts: the data wins, not a rule', () => {
    // lamb is role 'typing' - not offered by the picker - and it stays defining because the reviewed list says so
    const probe = { id: 'probe-typing', name: 'كفتة باللحمة', coreIds: ['lamb'], defIds: ['lamb'], reviewed: true, hasContent: true } as LibraryIndexEntry;
    expect(defOf(probe)).toEqual(['lamb']);
    expect(hiddenFor(probe, new Set())).toBe(true);
  });

  it('the reviewed list is what the engine reads, dish by dish', () => {
    // the reference dish the owner named: محشي طماطم بالرز asks for its tomato and its rice
    expect(defOf(byId.get('tb-032')!)).toEqual(['tomato', 'rice']);
    expect(defOf(byId.get('mt-001')!)).toEqual(['beef', 'okra']);
    // gl-015 is «سلطة طماطم بالليمون» since 2026-12-11: the reviewed list names all three
    // lemon left the essentials (main 2026-12-11): a pantry item is never an essential, zero exceptions, and the data must
    // not read as if pantry essentials were allowed
    expect(defOf(byId.get('gl-015')!)).toEqual(['tomato', 'onion']);
    // and the dishes the review left empty really are empty - no rule fills them
    expect(byId.get('wd-022')?.defIds ?? []).toEqual([]);
    // 2026-12-12 (Ibrahim via main): hm-034 became kind 'side' (served through its own path, never matched as a dish), so it
    // carries no defining ids at all. The reviewed essentials for it are empty too, and the two agree.
    expect(byId.get('hm-034')?.defIds ?? []).toEqual([]);
    expect(byId.get('hm-034')?.kind).toBe('side');
  });
});
