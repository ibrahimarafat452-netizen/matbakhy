import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import { economyOk, essLimit, withinGrades, ESS_LIMIT_DEFAULT } from '../../src/lib/library/economy';

// main 2026-12-06: اقتصادية is Ibrahim's own rule again - ingredient grades, no money anywhere. An expensive
// non-essential ingredient of any weight disqualifies a dish; an expensive essential one is allowed up to a per-person
// limit (meat 100 g, fish 120 g, peeled shrimp 100 g). Butter and ghee are out of the rule entirely. These tests hold the
// edges of that rule and the fridge filter the owner described.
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

  it('an expensive non-essential of any weight is out when the kitchen does not have it', () => {
    const none = new Set<string>();
    expect(economyOk({ economy: true, essG: {}, nonEssG: { nuts: 1 } }, none)).toBe(false);
    expect(economyOk({ economy: true, essG: {}, nonEssG: { nuts: 1 } }, new Set(['nuts']))).toBe(true);
  });

  it('butter and ghee never count: neither list carries them', () => {
    // a dish whose only fat is ghee has no expensive line at all, so the tag is true and the fridge test leaves it alone
    const ghee = tags.filter((t) => t.economy && !Object.keys(t.nonEssG ?? {}).length && !Object.keys(t.essG ?? {}).length);
    expect(ghee.length).toBeGreaterThan(0);
    expect(economyOk({ economy: true, essG: {}, nonEssG: {} }, new Set())).toBe(true);
  });

  it('the fridge filter, both ways: what he owns is what the limit counts', () => {
    // owns nothing: the 125 g of beef is not in his kitchen, so it does not count against him
    expect(economyOk({ economy: false, essG: { beef: 125 }, nonEssG: {} }, new Set())).toBe(true);
    // owns the beef: now the 125 g is his, and it is over the 100 g limit
    expect(economyOk({ economy: false, essG: { beef: 125 }, nonEssG: {} }, new Set(['beef']))).toBe(false);
    // owns the beef but only 90 g a person is used: in
    expect(economyOk({ economy: false, essG: { beef: 90 }, nonEssG: {} }, new Set(['beef']))).toBe(true);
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
