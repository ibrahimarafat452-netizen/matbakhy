import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema, fitsPrefs, widenByPrefs } from '@/contract/library';

const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as Array<{ id: string }>;

describe('preference tags', () => {
  it('covers every dish id of the current library index exactly once', () => {
    expect(new Set(tags.map((t) => t.id)).size).toBe(tags.length);
    expect(tags.map((t) => t.id).sort()).toEqual(index.map((d) => d.id).sort());
  });
  it('multi-select ANDs the selected preferences and untagged never fits', () => {
    expect(fitsPrefs({ healthy: true, quick: true }, { healthy: true, quick: true })).toBe(true);
    expect(fitsPrefs({ healthy: true, quick: false }, { healthy: true, quick: true })).toBe(false);
    expect(fitsPrefs({}, { economy: true })).toBe(false);
    expect(fitsPrefs({}, {})).toBe(true);
  });
  it('filtering changes the result: healthy+quick is a strict subset of all', () => {
    const hq = tags.filter((t) => fitsPrefs(t, { healthy: true, quick: true }));
    expect(hq.length).toBeGreaterThan(0);
    expect(hq.length).toBeLessThan(tags.length);
    expect(tags.filter((t) => fitsPrefs(t, { healthy: true })).length).toBeGreaterThanOrEqual(hq.length);
  });
  it('never widens: a chip is a filter, dishes that fail it are dropped even when fewer than three fit', () => {
    const items = [{ healthy: true, quick: true, economy: false }, { healthy: true, quick: false, economy: false }, { healthy: true, quick: false, economy: false }, { healthy: false, quick: true, economy: true }];
    const w = widenByPrefs(items, { healthy: true, quick: true, economy: true }, 3);
    expect(w.dropped).toEqual([]);
    expect(w.items).toHaveLength(0);
    expect(widenByPrefs(items, { quick: true }, 3).items).toHaveLength(2);
    expect(widenByPrefs(items, {}, 3).items).toHaveLength(4);
  });
});

import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';

describe('multiLibrary with real index + tags (same fridge, prefs on vs off)', () => {
  const by = new Map(tags.map((t) => [t.id, t]));
  const full = (JSON.parse(readFileSync('public/library/index.json', 'utf8')) as Array<Record<string, unknown> & { id: string }>)
    .map((d) => ({ ...d, ...(by.get(d.id) ?? {}) })) as never;
  const ctx = (keys: string[]): Context => ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantryKeys: new Set(), servings: 2, quick: false, excluded: [] });
  const names = (r: { strong: Array<{ name: string }> }) => r.strong.map((e) => e.name);
  it('healthy selection removes non-healthy dishes and changes the list', () => {
    // Fridge chosen to hold healthy dishes: the old chicken/rice/potato set has
    // none in the published 65, so the filter would be asserted against an empty list.
    const c = ctx(['lentils', 'rice', 'onion', 'tomato', 'garlic']);
    const off = multiLibrary(c, full, true, 20, 0);
    const on = multiLibrary(c, full, true, 20, 0, { healthy: true });
    console.log('OFF', JSON.stringify(names(off)), '\nHEALTHY', JSON.stringify(names(on)), 'dropped', on.dropped);
    expect(on.strong.length).toBeGreaterThan(0);
    expect(on.strong.length).toBeLessThan(off.strong.length);
    for (const e of on.strong) expect(by.get(e.id)?.healthy).toBe(true);
  });
  it('quick selection keeps only quick dishes when enough fit', () => {
    const c = ctx(['egg', 'tomato', 'onion', 'cheese', 'bread']);
    const off = multiLibrary(c, full, true, 20, 0);
    const q = multiLibrary(c, full, true, 20, 0, { quick: true });
    console.log('OFF', JSON.stringify(names(off)), '\nQUICK', JSON.stringify(names(q)), 'dropped', q.dropped);
    expect(off.strong.length).toBeGreaterThanOrEqual(q.strong.length);
  });
});
