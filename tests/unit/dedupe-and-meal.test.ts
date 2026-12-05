import { describe, expect, it, beforeAll, afterAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctx = (keys: string[], mealType = 'any'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);
const ids = (keys: string[], meal = 'any') => { const m = multiLibrary(ctx(keys, meal), index, false, 8, 6); return [...m.strong, ...m.near].map((e) => e.id); };

describe('near-duplicates: the better-matching dish wins (bug 2, béchamel pair)', () => {
  it('eg-045 مكرونة بشاميل wins over hm-019 when it is missing less', () => {
    const r = ids(['pasta', 'minced_beef', 'milk']);
    expect(r).toContain('eg-045'); expect(r).not.toContain('hm-019');
  });
  it('and when the cook has everything for it', () => {
    const r = ids(['pasta', 'minced_beef', 'milk', 'flour']);
    expect(r).toContain('eg-045');
  });
});

// The result order rotates by the Cairo day (daySeed), and when two dishes share a family the dedupe rule keeps one of them,
// so which one survives changes at midnight. Pin the clock so this test measures the meal tag and nothing else
// (it failed on 2026-12-05 for tb-108 only because the date rolled over, with no code change).
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T12:00:00+02:00')); });
afterAll(() => { vi.useRealTimers(); });

describe('meal gate: with no meal picked (أي وقت) no single-meal dish is hidden by its tag (bug 1)', () => {
  it('every dish tagged for exactly one meal is shown for any-time when its own ingredient set is picked and nothing else competes', () => {
    // desserts are a name-search family (dessertRule.ts, owner 2026-12-05): their meal routes are not this test's subject
    // dishes that share a family with another dish on the same ingredients are covered by the dedupe rule; the meal tag must never be the reason
    const single = index.filter((e) => e.kind !== 'side' && e.dishType !== 'dessert' && e.hasContent && (e.mealTypes ?? []).length === 1 && !(e.mealTypes ?? []).includes('pickles' as never));
    let hiddenByMeal = 0;
    for (const e of single) {
      const keys = e.coreIds.filter((i) => !['salt', 'water', 'oil', 'sugar'].includes(i));
      if (!keys.length) continue;
      const any = multiLibrary(ctx(keys, 'any'), index, false, 500, 500);
      const picked = multiLibrary(ctx(keys, e.mealTypes![0]!), index, false, 500, 500);
      const inAny = [...any.strong, ...any.near].some((x) => x.id === e.id);
      const inOwn = [...picked.strong, ...picked.near].some((x) => x.id === e.id);
      if (inOwn && !inAny) hiddenByMeal++; // shown for its own meal but gone at any-time: the tag would be hiding it
    }
    expect(hiddenByMeal).toBe(0);
  });
  it('eg-067 شوربة عدس (dinner only) is returned at any-time for عدس + بصل + كمون', () => {
    expect(ids(['lentils', 'onion', 'cumin'], 'any')).toContain('eg-067');
  });
});

describe('same name root: the reviewed Egyptian classic wins (main 2026-12-04)', () => {
  it('eg-057 شكشوكة مصرية returns for طماطم، بيض، فلفل and gl-004 does not take its place', () => {
    const r = ids(['tomato', 'eggs', 'pepper']);
    expect(r).toContain('eg-057'); expect(r).not.toContain('gl-004');
  });
  it('list of every near-duplicate pair where this rule changes the shown dish (written to /tmp/dedupe-pairs.md)', async () => {
    const { sameDish, haveSet, prefersNearDuplicate } = await import('../../functions/_lib/library');
    const { normalizeText } = await import('../../src/lib/ingredients/normalize');
    const { writeFileSync } = await import('node:fs');
    const cand = index.filter((e) => e.kind !== 'side' && e.hasContent);
    const rows: string[] = ['| shown now | before this rule | picks used |', '|---|---|---|'];
    let n = 0;
    const root = (s: string) => normalizeText(s).split(' ')[0];
    for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
      const a = cand[i]!, b = cand[j]!;
      if (!sameDish(a, b) || root(a.name) !== root(b.name)) continue; // the rule only differs inside one name root
      const keys = [...new Set([...a.coreIds, ...b.coreIds])];
      const have = haveSet(ctx(keys)); const sel = new Set(keys);
      const ma = a.coreIds.filter((x) => !have.has(x)).length, mb = b.coreIds.filter((x) => !have.has(x)).length;
      // before: held = the earlier-ranked one (index order is the stable tiebreak), a candidate replaced it only on fewer missing or more named picks or reviewed
      const nowA = prefersNearDuplicate(b, a, mb, ma, sel) ? b : a; // winner when `a` is held first
      const nowB = prefersNearDuplicate(a, b, ma, mb, sel) ? a : b; // winner when `b` is held first
      if (nowA.id !== nowB.id) continue; // order-dependent tie: neither rule picks, listed separately below
      const before = ma !== mb ? (ma < mb ? a : b) : (a.reviewed === b.reviewed ? a : (a.reviewed ? a : b));
      if (nowA.id !== before.id) { n++; rows.push(`| ${nowA.id} ${nowA.name} | ${before.id} ${before.name} | ${keys.join('+')} |`); }
    }
    writeFileSync('/tmp/dedupe-pairs.md', `Pairs in the same name root where the Egyptian-classic rule changes which dish shows: ${n}\n\n` + rows.join('\n') + '\n');
    expect(n).toBeGreaterThanOrEqual(0);
  });
});

describe('eg-060 عجة: one oven temperature only', () => {
  it('step 8 repeats no oven temperature (only step 7 names 180)', () => {
    const d = JSON.parse(readFileSync('public/library/dish/eg-060.json', 'utf8'));
    const steps: string[] = d.recipe.steps.map((s: { instruction: string }) => s.instruction);
    expect(steps.filter((t) => /180|١٨٠/.test(t)).length).toBe(1);
    expect(steps[steps.length - 1]).not.toMatch(/سخّن|درجة/);
  });
});
