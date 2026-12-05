import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import golden from '../../scripts/healthy-golden.json';

// The healthy tag comes from one place: scripts/healthy-rule.py, the reference
// implementation. This test runs it over public/library/dish/*.json and checks
// the verdicts still match the checked-in golden set, so neither a rule edit nor
// a dish-data edit can move the healthy list without someone updating the golden.

type Row = { id: string; verdict: string; reason: string; code: string };
const rows: Row[] = JSON.parse(
  execFileSync('python3', ['scripts/healthy-rule.py', '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }),
);
const healthy = rows
  .filter((r) => r.verdict === 'صحي')
  .map((r) => r.id)
  .sort();

describe('healthy rule (reference implementation)', () => {
  it('gives every dish a verdict and matches the golden healthy set', () => {
    expect(rows).toHaveLength(golden.total);
    expect(rows.every((r) => r.verdict === 'صحي' || r.verdict === 'مش صحي')).toBe(true);
    expect(healthy).toEqual([...golden.healthy].sort());
  });

  // Gated: tags.json still carries the old healthy flags. Publishing the new set
  // is waiting on the owner's approval; this test is switched on with that
  // publish (same commit that rewrites tags.json from the script output).
  it.skip('tags.json healthy flags equal the script output', () => {
    const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
    const fromTags = tags
      .filter((t) => t.healthy)
      .map((t) => t.id)
      .sort();
    expect(fromTags).toEqual(healthy);
  });
});
