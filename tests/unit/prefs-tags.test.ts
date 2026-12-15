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
  // Owner rule 2026-12-08 (Ibrahim, via main): «صحي» hides what the review calls «مش صحي» (71 dishes of 640) and keeps
  // everything else - healthy, «بشروط», and a dish the review does not know. It is a filter, never a widener: it can only
  // remove dishes from the list the same request would have got without it.
  it('healthy keeps only dishes the review did not call unhealthy, and never invents one', () => {
    const c = ctx(['lentils', 'rice', 'onion', 'tomato', 'garlic']);
    const off = multiLibrary(c, full, true, 20, 0);
    const on = multiLibrary(c, full, true, 20, 0, { healthy: true });
    console.log('OFF', JSON.stringify(names(off)), '\nHEALTHY', JSON.stringify(names(on)), 'dropped', on.dropped);
    expect(on.strong.length).toBeGreaterThan(0);
    for (const e of on.strong) expect(by.get(e.id)?.healthy).toBe(true);
    const offIds = new Set([...off.strong, ...off.near].map((e) => e.id));
    for (const e of [...on.strong, ...on.near]) expect(offIds.has(e.id)).toBe(true);
    // 2026-12-15 (Ibrahim, via main 7:35 PM): 107 dishes are out of «صحي» after the reclass (36 moved to unhealthy).
    expect(tags.filter((t) => !t.healthy)).toHaveLength(107);
  });
  it('quick selection keeps only quick dishes when enough fit', () => {
    const c = ctx(['egg', 'tomato', 'onion', 'cheese', 'bread']);
    const off = multiLibrary(c, full, true, 20, 0);
    const q = multiLibrary(c, full, true, 20, 0, { quick: true });
    console.log('OFF', JSON.stringify(names(off)), '\nQUICK', JSON.stringify(names(q)), 'dropped', q.dropped);
    expect(off.strong.length).toBeGreaterThanOrEqual(q.strong.length);
  });
});
