import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import golden from '../../scripts/healthy-golden.json';
import { HEALTHY_CONDITION } from '../../src/ui/components/recipe/healthyConditions';

// The doctors are the only judge (Ibrahim via main 2026-12-05). The healthy flag and its condition come from ONE file,
// matbakhy-healthy-final-640-v2-5c8a71de.json (339 healthy = 145 + 1 plain and 193 with a condition (v2 file)), applied once.
// Then Ibrahim's own 41 verdicts (ibrahim-verdicts-41, via main 2026-12-05): 4 healthy, 35 conditional (condition verbatim,
// plus the note as a second sentence for 4 of them), 2 unhealthy -> 378 healthy and 228 conditions of 640.
// scripts/healthy-rule.py is evidence for the reviewers now, not the source of the flag.
describe('healthy flags = the doctors final file', () => {
  const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
  const fromTags = tags.filter((t) => t.healthy).map((t) => t.id).sort();
  it('tags.json healthy flags equal the golden list (378 of 640)', () => {
    expect(tags).toHaveLength(golden.total);
    expect(golden.healthy).toHaveLength(378);
    expect(fromTags).toEqual([...golden.healthy].sort());
  });
  // main 2026-12-06: the sentences move out of the UI map into the data. The map stays as the fallback only, so every id it
  // holds must be carried by tags.json with the same sentence (data wins, nothing goes blank), and every dish the data marks
  // as healthy-with-a-catch must actually carry a sentence. No count is hard-coded: the reviewed list is still moving.
  it('every legacy condition is carried by the data, and every conditional dish has a sentence', () => {
    const byId = new Map(tags.map((t) => [t.id, t]));
    for (const [id, text] of Object.entries(HEALTHY_CONDITION)) {
      const row = byId.get(id);
      if (!row) continue; // a map entry with no dish in the library stays legacy, nothing to migrate
      expect(row.healthyCondition, id).toBe(text);
      expect(text.length, id).toBeGreaterThan(5);
    }
    const conditional = tags.filter((t) => t.healthyCondition && t.healthyCondition.trim());
    expect(conditional.length).toBeGreaterThan(0);
    for (const t of conditional) expect(t.healthyCondition!.length, t.id).toBeGreaterThan(5);
  });
});
