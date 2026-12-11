import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CATALOG, selectable } from '../../src/lib/ingredients/taxonomy';
import { defOf, isDefining } from '../../functions/_lib/scoring';
import { hiddenFor } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim 11 Dec 2026 (via main): an ingredient the fridge screen does not offer cannot be the reason a dish is held
 *  back. The cook can only pick what the screen shows, so a typing id, a pantry staple or a variant the picker never
 *  shows must never be a dish's defining part. */
const INDEX = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const PICKABLE = new Set(selectable().map((i) => i.id));
const KNOWN = new Set(CATALOG.map((i) => i.id));

describe('a dish is never held back for something the fridge screen cannot offer', () => {
  it('every defining id of every dish is one the picker offers (or a custom id the catalog does not know)', () => {
    const bad: string[] = [];
    for (const e of INDEX) {
      for (const id of defOf(e)) if (KNOWN.has(id) && !PICKABLE.has(id)) bad.push(`${e.id} ${e.name}: ${id}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
    expect(bad.length).toBe(0);
  });

  it('a typing id is never defining, even when the dish is named after it', () => {
    // lamb is role 'typing' in catalog v6.3: the fridge screen never offers it
    const e = { id: 'probe-lamb', name: 'كفتة باللحمة', coreIds: ['lamb'], reviewed: true, hasContent: true } as LibraryIndexEntry;
    expect(PICKABLE.has('lamb')).toBe(false);
    expect(isDefining(e, 'lamb')).toBe(false);
    expect(defOf(e)).toEqual([]);
    // nothing is defining, so an empty kitchen does not hide it (it is ranked by what it uses, never blocked)
    expect(hiddenFor(e, new Set())).toBe(false);
  });

  it('a pantry staple is not defining either, but a pickable protein still is', () => {
    const e = { id: 'probe-mix', name: 'طاجن فراخ', coreIds: ['chicken', 'thyme', 'salt'], reviewed: true, hasContent: true } as LibraryIndexEntry;
    expect(defOf(e)).toEqual(['chicken']);
    const empty = { ...e, coreIds: ['thyme', 'salt'] } as LibraryIndexEntry;
    expect(defOf(empty)).toEqual([]);
    expect(hiddenFor(empty, new Set())).toBe(false);
  });
});
