import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dishTagsSchema } from '../../src/contract/library';
import { conditionFor } from '../../src/ui/components/recipe/healthyConditions';
import * as mod from '../../src/ui/components/recipe/healthyConditions';

// QA on production 04253b2 found the card showing conditions the review never wrote, blank cards where the review had
// written one, and conditions cut at two lines with no ellipsis. Cause: a second, hardcoded copy of the sentences inside
// the app, consulted whenever the dish did not carry its own. The data is now the only source (main 2026-12-06), and these
// four tests are the ones that would have caught each defect.
describe('the reviewed condition is the only condition the app can show', () => {
  const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
  const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string }[];

  it('renders the reviewed string exactly, character for character', () => {
    const conditional = tags.filter((t) => t.healthyCondition && t.healthyCondition.trim());
    expect(conditional.length).toBeGreaterThan(200);
    for (const t of conditional) expect(conditionFor(t.id, t.healthyCondition), t.id).toBe(t.healthyCondition);
  });

  it('renders nothing for a dish the review gave no condition', () => {
    for (const t of tags.filter((x) => !x.healthyCondition || !x.healthyCondition.trim())) {
      expect(conditionFor(t.id, t.healthyCondition), t.id).toBeUndefined();
      expect(conditionFor(t.id, undefined), t.id).toBeUndefined();
      expect(conditionFor(t.id, '   '), t.id).toBeUndefined();
    }
  });

  it('can only show text that exists in tags.json - there is no second copy in the app', () => {
    const reviewed = new Set(tags.map((t) => t.healthyCondition).filter((x): x is string => !!x && !!x.trim()));
    for (const e of index) expect(conditionFor(e.id, undefined), e.id).toBeUndefined();
    for (const name of Object.keys(mod)) expect(name).not.toBe('HEALTHY_CONDITION');
    // every string the app can render comes from that set, by construction
    for (const t of tags) {
      const shown = conditionFor(t.id, t.healthyCondition);
      if (shown !== undefined) expect(reviewed.has(shown), t.id).toBe(true);
    }
  });

  it('never silently cuts a long condition on the card', () => {
    const css = readFileSync('src/ui/components/stove/stove-scene.css', 'utf8');
    const rule = css.match(/\.stove-stage \.dish \.cond\{([^}]*)\}/);
    expect(rule, 'the card condition rule must exist').toBeTruthy();
    expect(rule![1]).not.toContain('line-clamp');
    expect(rule![1]).not.toContain('overflow:hidden');
    const longest = [...tags].sort((a, b) => (b.healthyCondition ?? '').length - (a.healthyCondition ?? '').length)[0]!;
    expect(conditionFor(longest.id, longest.healthyCondition)).toBe(longest.healthyCondition);
  });
});
