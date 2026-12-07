import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import { economyOk, essLimit, withinGrades, ESS_LIMIT_DEFAULT } from '../../src/lib/library/economy';

// main 2026-12-06: اقتصادية is Ibrahim's own rule again - ingredient grades, no money anywhere. An expensive
// non-essential ingredient of any weight disqualifies a dish; an expensive essential one is allowed up to a per-person
// limit (meat 100 g, fish 120 g, peeled shrimp 100 g). Butter and ghee are out of the rule entirely. These tests hold the
// edges of that rule. Ibrahim 2026-12-07: the fridge filter is gone - the chip is the dish on its own, so a picked protein
// never cancels the limit (see economy.ts).
describe('economy = ingredient grades', () => {
  const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
  const byId = new Map(tags.map((t) => [t.id, t]));

  it('the limits are the owner’s numbers', () => {
    expect(ESS_LIMIT_DEFAULT).toBe(100);
    expect(essLimit('beef')).toBe(100);
    expect(essLimit('chicken')).toBe(100);
    expect(essLimit('fish')).toBe(120);
    expect(essLimit('shrimp')).toBe(100);
  });

  it('99 / 100 / 101 grams of an expensive essential: only 101 is out', () => {
    expect(withinGrades({ beef: 99 })).toBe(true);
    expect(withinGrades({ beef: 100 })).toBe(true);
    expect(withinGrades({ beef: 101 })).toBe(false);
  });

  it('fish gets 120, not 100: 120 in, 121 out', () => {
    expect(withinGrades({ fish: 120 })).toBe(true);
    expect(withinGrades({ fish: 121 })).toBe(false);
    expect(withinGrades({ shrimp: 100 })).toBe(true);
    expect(withinGrades({ shrimp: 101 })).toBe(false);
  });

  it('an expensive non-essential of any weight is out, in his kitchen or not', () => {
    // Ibrahim 2026-12-07: the chip is the dish on its own, so owning the nuts no longer rescues the dish. The old test
    // expected `true` here - that expectation was the fridge rule, and it is what let over-limit dishes through live.
    const none = new Set<string>();
    expect(economyOk({ economy: true, essG: {}, nonEssG: { nuts: 1 } }, none)).toBe(false);
    expect(economyOk({ economy: true, essG: {}, nonEssG: { nuts: 1 } }, new Set(['nuts']))).toBe(false);
  });

  it('Ibrahim 2026-12-07: a picked protein does not excuse 250 g, and a cut counts as the bird he picked', () => {
    // his two examples from the live screen: شيش طاووق 250 g a person and كبسة 180 g were both served under «اقتصادية»
    // because the cook had picked «فراخ». Both must be out now, whether or not he picked chicken.
    const picked = new Set(['chicken', 'tomato', 'onion', 'rice', 'bread']);
    expect(economyOk({ economy: true, essG: { chicken_thigh: 250 }, nonEssG: {} }, picked)).toBe(false);
    expect(economyOk({ economy: true, essG: { chicken_cut: 180 }, nonEssG: {} }, picked)).toBe(false);
    expect(economyOk({ economy: true, essG: { chicken: 225 }, nonEssG: {} }, picked)).toBe(false);
    // under the limit, and the cut is covered by the bird he picked
    expect(economyOk({ economy: true, essG: { chicken_breast: 72.5 }, nonEssG: {} }, picked)).toBe(true);
    expect(economyOk({ economy: true, essG: { chicken: 90 }, nonEssG: {} }, picked)).toBe(true);
    // an expensive protein he did not pick is out whatever its weight: he would have to buy it
    expect(economyOk({ economy: true, essG: { beef: 90 }, nonEssG: {} }, picked)).toBe(false);
  });

  it('butter and ghee never count: neither list carries them', () => {
    // a dish whose only fat is ghee has no expensive line at all, so the tag is true and the fridge test leaves it alone
    const ghee = tags.filter((t) => t.economy && !Object.keys(t.nonEssG ?? {}).length && !Object.keys(t.essG ?? {}).length);
    expect(ghee.length).toBeGreaterThan(0);
    expect(economyOk({ economy: true, essG: {}, nonEssG: {} }, new Set())).toBe(true);
  });

  it('the chip is the library tag: owning the protein never rescues a dish over the limit', () => {
    // Ibrahim 2026-12-07 (via main, after testing the live filter): «اقتصادي» means ≤ 100 g of protein a person, even when
    // that protein is one he picked. The three expectations below are the exact opposite of the fridge rule they replace:
    // that rule returned true for an over-limit dish nobody owned and false for the same dish once he owned it.
    const none = new Set<string>();
    expect(economyOk({ economy: false, essG: { beef: 125 }, nonEssG: {} }, none)).toBe(false);
    expect(economyOk({ economy: false, essG: { beef: 125 }, nonEssG: {} }, new Set(['beef']))).toBe(false);
    expect(economyOk({ economy: false, essG: { beef: 90 }, nonEssG: {} }, new Set(['beef']))).toBe(true);
    // and the verdict is the same with the fridge, without it, and with the whole library in it
    const all = new Set(Object.keys({ beef: 1, chicken: 1, nuts: 1 }));
    expect(economyOk({ economy: true, essG: { chicken: 225 }, nonEssG: {} }, all)).toBe(false);
    expect(economyOk({ economy: true, essG: { chicken: 225 }, nonEssG: {} }, none)).toBe(false);
  });

  it('every dish carries a boolean tag and a reason, and no dish is left unlabelled', () => {
    expect(tags).toHaveLength(640);
    for (const t of tags) {
      expect(typeof t.economy, t.id).toBe('boolean');
      expect((t.economyReason ?? '').length, t.id).toBeGreaterThan(0);
    }
    const notEconomy = tags.filter((t) => !t.economy);
    for (const t of notEconomy) {
      const hasNonEss = Object.keys(t.nonEssG ?? {}).length > 0;
      const over = Object.entries(t.essG ?? {}).some(([k, g]) => g > essLimit(k));
      expect(hasNonEss || over || /unknown data/.test(t.economyReason ?? ''), t.id).toBe(true);
    }
    // a dish that is economy carries no expensive non-essential and nothing over its limit
    for (const t of tags.filter((x) => x.economy)) {
      expect(Object.keys(t.nonEssG ?? {}).length, t.id).toBe(0);
      for (const [k, g] of Object.entries(t.essG ?? {})) expect(g, `${t.id} ${k}`).toBeLessThanOrEqual(essLimit(k));
    }
    expect(byId.get('hm-007')?.economy).toBe(true);
  });
});
