import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import golden from '../../scripts/healthy-golden.json';
import { conditionFor } from '../../src/ui/components/recipe/healthyConditions';

// The reviewers are the only judge. Current source: v3 (2026-12-06, approved by Ibrahim), 361 healthy of 640 - 15 plain and
// 346 healthy only with a condition - 279 not; scripts/healthy-golden.json is that list, copied from scripts/healthy-tags-v3.json. It replaced the earlier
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
    // af-010 is the case that broke once (it stopped being صحي and lost the note). Whether it is صحي is the reviewers'
    // call and it has changed with the rule (v3 makes it healthy with a condition), so the test holds the note, not the
    // verdict: the warning has to be there either way.
    expect(byId.get('af-010')?.safetyNote ?? '').toContain('حساسية مكسرات');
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
