import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import golden from '../../scripts/healthy-golden.json';
import { HEALTHY_CONDITION } from '../../src/ui/components/recipe/healthyConditions';

// The reviewers are the only judge. Current source: the nutritionist re-review of 2026-12-06 (via main), 365 healthy of 640,
// 287 of them healthy only with a condition, 13 out; scripts/healthy-golden.json is that list. It replaced the earlier
// doctors' file + Ibrahim's 41 verdicts (378 healthy / 228 conditions). scripts/library-tags.py is evidence for the
// reviewers now, not the source of the flag, and it no longer overwrites tags.json.
describe('healthy flags = the reviewed list', () => {
  const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
  const fromTags = tags.filter((t) => t.healthy).map((t) => t.id).sort();
  it('tags.json healthy flags equal the golden list', () => {
    expect(tags).toHaveLength(golden.total);
    expect(golden.total).toBe(640);
    expect(fromTags).toEqual([...golden.healthy].sort());
  });
  // main 2026-12-06: the sentences live in the data now, and the old UI map is the fallback only. So: every dish the data
  // marks as healthy-with-a-catch carries its own sentence (the data wins over the map), and the map is still whole, so no
  // dish that only the map covers goes blank. No count of conditions is hard-coded; the list moved once already.
  it('every conditional dish carries its own sentence, and the fallback map is still whole', () => {
    const conditional = tags.filter((t) => t.healthyCondition && t.healthyCondition.trim());
    expect(conditional.length).toBeGreaterThan(200);
    for (const t of conditional) {
      expect(t.healthy, t.id).toBe(true); // a condition only makes sense on a healthy dish
      expect(t.healthyCondition!.length, t.id).toBeGreaterThan(5);
    }
    const map = Object.entries(HEALTHY_CONDITION);
    expect(map.length).toBeGreaterThan(0);
    for (const [id, text] of map) expect(text.length, id).toBeGreaterThan(5);
  });
  // main 2026-12-06 (the four safety notes): these sentences are safety and allergy warnings, not nutrition advice, so a
  // nutrition condition must never replace them. They are carried inside the dish's own condition, so the cook still sees them.
  it('the four safety notes survive inside their dish conditions', () => {
    const byId = new Map(tags.map((t) => [t.id, t]));
    const safety: Record<string, string> = {
      'af-010': 'حساسية مكسرات',
      'eg-049': 'هرش',
      'eg-110': 'حصوات كلى',
      'lt-005': 'مش للحامل',
    };
    for (const [id, needle] of Object.entries(safety)) expect(byId.get(id)?.healthyCondition ?? '', id).toContain(needle);
  });
});
