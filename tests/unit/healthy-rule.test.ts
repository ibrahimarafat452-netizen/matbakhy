import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import health from '../../src/data/health.json';
import { conditionFor } from '../../src/ui/components/recipe/healthyConditions';

// The reviewers are the only judge. Current source: the nutritionist re-review of 2026-12-06 (via main), 365 healthy of 640,
// 287 of them healthy only with a condition, 13 out; scripts/healthy-golden.json is that list. It replaced the earlier
// doctors' file + Ibrahim's 41 verdicts (378 healthy / 228 conditions). scripts/library-tags.py is evidence for the
// reviewers now, not the source of the flag, and it no longer overwrites tags.json.
describe('healthy flags = the reviewed list', () => {
  const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
  const fromTags = tags.filter((t) => t.healthy).map((t) => t.id).sort();
  // Owner rule 2026-12-08 (Ibrahim, via main): the judge is the classification workbook v3, shipped as
  // src/data/health.json - 181 healthy / 388 conditional / 71 unhealthy over all 640 dishes. «صحي» hides only the
  // unhealthy ones, so tags.json must carry healthy = (verdict !== 'unhealthy') for every dish, and nothing else.
  it('tags.json healthy flags equal the reviewed classification v3', () => {
    const dishes = (health as unknown as { dishes: Record<string, { v: string }> }).dishes;
    expect(Object.keys(dishes)).toHaveLength(637);
    expect(fromTags).toEqual(Object.keys(dishes).filter((id) => dishes[id]!.v !== 'unhealthy').sort());
    // 2026-12-15 (Ibrahim, via main 7:35 PM): the reclass moved 36 conditional dishes to unhealthy, so 107 are filtered out.
    expect(tags.filter((t) => !t.healthy)).toHaveLength(107);
  });
  // main 2026-12-06: the sentences live in the data now, and the old UI map is the fallback only. So: every dish the data
  // marks as healthy-with-a-catch carries its own sentence (the data wins over the map), and the map is still whole, so no
  // dish that only the map covers goes blank. No count of conditions is hard-coded; the list moved once already.
  it('every conditional dish carries its own sentence, and the data is the only source', () => {
    const conditional = tags.filter((t) => t.healthyCondition && t.healthyCondition.trim());
    expect(conditional.length).toBeGreaterThan(200);
    for (const t of conditional) {
      expect(t.healthy, t.id).toBe(true); // a condition only makes sense on a healthy dish
      expect(t.healthyCondition!.length, t.id).toBeGreaterThan(5);
      // the exact reviewed words are what renders, character for character
      expect(conditionFor(t.id, t.healthyCondition), t.id).toBe(t.healthyCondition!.trim());
    }
  });
  // main 2026-12-06 (the four safety notes): these sentences are safety and allergy warnings, not nutrition advice, so a
  // nutrition verdict must never delete them. af-010 lost «حساسية مكسرات» the moment it stopped being صحي, because the
  // note lived inside the condition and a condition only exists on a healthy dish. It has its own field now, rendered
  // whatever صحي says, and this test fails if any note goes missing again.
  it('every safety note survives its dish losing or gaining a verdict', () => {
    const byId = new Map(tags.map((t) => [t.id, t]));
    const safety: Record<string, string> = {
      'af-010': 'حساسية مكسرات',
      'eg-049': 'هرش',
      'eg-110': 'حصوات كلى',
      'lt-005': 'مش للحامل',
    };
    for (const [id, needle] of Object.entries(safety)) {
      const t = byId.get(id);
      expect(t?.safetyNote ?? '', id).toContain(needle);
    }
    // af-010 is «بشروط» in v3 (a rice-quantity condition) and its nut warning is still there, untouched by the verdict
    expect(byId.get('af-010')?.healthy).toBe(true);
  });
  it('the safety notes are the whole file and never repeat inside a condition', () => {
    const source = JSON.parse(readFileSync('scripts/library-safety-notes.json', 'utf8')) as Record<string, string>;
    const byId = new Map(tags.map((t) => [t.id, t]));
    expect(Object.keys(source).length).toBeGreaterThanOrEqual(4);
    for (const [id, note] of Object.entries(source)) {
      const t = byId.get(id);
      expect(t, id).toBeTruthy();
      expect(t!.safetyNote, id).toBe(note);
      expect(t!.healthyCondition ?? '', id).not.toContain(note);
    }
  });
});
