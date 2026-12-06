import { describe, expect, it } from 'vitest';
import { buildContext, validateOne } from '../../src/lib/recipe-engine/validate';
import { QUICK_MAX_MINUTES, totalWithWait } from '../../src/contract/library';
import { generateRequestSchema } from '../../src/lib/recipe-engine/schema';
import { recipe, req } from '../helpers/fixtures';
import tags from '../../public/library/tags.json';

/**
 * «سريع» has one rule (Ibrahim, via main 2026-12-06): a dish is quick when its total time counting the wait is 35 minutes
 * or less. Two places used to carry their own copy of it - the generator that writes tags.json (35, total + wait) and the
 * recipe validator (30, active time only) - and they disagreed on 44 shipped dishes. These cases pin the rule at its
 * boundary so neither side can drift again without a red test.
 */
const quickCtx = () => buildContext(generateRequestSchema.parse(req({ preferences: { healthy: false, quick: true } })));
const codes = (r: unknown) => validateOne(r, quickCtx()).reasons.map((x) => x.code);

describe('the «سريع» rule: total time counting the wait, 35 minutes or less', () => {
  it('35 minutes including the wait is quick', () => {
    expect(codes(recipe({ prepTimeMinutes: 10, cookTimeMinutes: 25, totalTimeMinutes: 35 }))).toEqual([]);
    expect(codes(recipe({ prepTimeMinutes: 10, cookTimeMinutes: 5, totalTimeMinutes: 15, waitMinutes: 20 }))).toEqual([]);
  });

  it('36 minutes including the wait is not quick', () => {
    expect(codes(recipe({ prepTimeMinutes: 10, cookTimeMinutes: 26, totalTimeMinutes: 36 }))).toContain('QUICK_TOO_LONG');
    expect(codes(recipe({ prepTimeMinutes: 10, cookTimeMinutes: 25, totalTimeMinutes: 35, waitMinutes: 1 }))).toContain('QUICK_TOO_LONG');
  });

  it('35 minutes active plus a long wait is not quick', () => {
    // the فلافل case: 35 minutes of work, then the soak. The card shows 35; «سريع» does not count it.
    expect(codes(recipe({ prepTimeMinutes: 10, cookTimeMinutes: 25, totalTimeMinutes: 35, waitMinutes: 720 }))).toContain('QUICK_TOO_LONG');
  });

  it('step waits count when the dish carries no top-level waitMinutes', () => {
    const r = recipe({ prepTimeMinutes: 10, cookTimeMinutes: 25, totalTimeMinutes: 35 });
    const steps = r.steps.map((s, i) => (i === 0 ? { ...s, waitMinutes: 60, waitType: 'نقع' as const } : s));
    expect(codes({ ...r, steps })).toContain('QUICK_TOO_LONG');
  });

  it('the shipped tags obey the same number', () => {
    expect(QUICK_MAX_MINUTES).toBe(35);
    const rows = tags as Array<{ id: string; quick: boolean; min?: number }>;
    expect(rows.length).toBeGreaterThan(600);
    const quickOver = rows.filter((t) => t.quick && (t.min ?? 0) > QUICK_MAX_MINUTES);
    const shortNotQuick = rows.filter((t) => !t.quick && (t.min ?? Infinity) <= QUICK_MAX_MINUTES);
    expect(quickOver.map((t) => `${t.id}:${t.min}`)).toEqual([]);
    expect(shortNotQuick.map((t) => `${t.id}:${t.min}`)).toEqual([]);
  });

  it('totalWithWait is the sum the generator computes', () => {
    expect(totalWithWait({ totalTimeMinutes: 35 })).toBe(35);
    expect(totalWithWait({ totalTimeMinutes: 35, waitMinutes: 720 })).toBe(755);
    expect(totalWithWait({ totalTimeMinutes: 30, steps: [{ waitMinutes: 10 }, { waitMinutes: 5 }] })).toBe(45);
  });
});
