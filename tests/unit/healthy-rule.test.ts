import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import golden from '../../scripts/healthy-golden.json';
import { HEALTHY_CONDITION } from '../../src/ui/components/recipe/healthyConditions';

// The doctors are the only judge (Ibrahim via main 2026-12-05). The healthy flag and its condition come from ONE file,
// matbakhy-healthy-final-640-v2-5c8a71de.json (339 healthy = 145 + 1 plain and 193 with a condition (v2 file)), applied once.
// scripts/healthy-rule.py is evidence for the reviewers now, not the source of the flag.
describe('healthy flags = the doctors final file', () => {
  const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
  const fromTags = tags.filter((t) => t.healthy).map((t) => t.id).sort();
  it('tags.json healthy flags equal the golden list (339 of 640)', () => {
    expect(tags).toHaveLength(golden.total);
    expect(golden.healthy).toHaveLength(339);
    expect(fromTags).toEqual([...golden.healthy].sort());
  });
  it('a condition exists only for a healthy dish, 193 of them', () => {
    const ids = Object.keys(HEALTHY_CONDITION);
    expect(ids).toHaveLength(193);
    for (const id of ids) { expect(golden.healthy.includes(id), id).toBe(true); expect(HEALTHY_CONDITION[id]!.length, id).toBeGreaterThan(5); }
  });
});
