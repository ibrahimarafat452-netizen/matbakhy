import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// Decision audit "pickles show how to pickle" (Ibrahim 2026-12-04): the pickles side is served as it is AND links a real pickling dish.
const sides = JSON.parse(readFileSync('public/library/sides.json', 'utf8')) as { sides: { id: string; servedAsIs?: boolean; howTo?: string }[] };
const dish = (id: string) => JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8'));
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string; hasContent?: boolean; servedAsIs?: boolean }[];
describe('pickles how-to', () => {
  const p = sides.sides.find((s) => s.id === 'pickles')!;
  it('pickles stays served as it is and links a dish', () => {
    expect(p.servedAsIs).toBe(true);
    expect(p.howTo).toBe('eg-573');
  });
  it('the linked dish exists with steps, amounts and days, and the index can open it', () => {
    const d = dish(p.howTo!);
    expect(d.recipe.steps.length).toBeGreaterThanOrEqual(5);
    expect(d.curingDays).toEqual([1, 1]);
    expect(d.recipe.ingredients.filter((i: { quantity?: number }) => i.quantity).length).toBeGreaterThanOrEqual(4);
    const e = index.find((x) => x.id === p.howTo)!;
    expect(e.hasContent).not.toBe(false);
    expect(e.servedAsIs).toBeFalsy();
  });
  it('every howTo in sides.json points at a dish file', () => {
    for (const s of sides.sides) if (s.howTo) expect(() => dish(s.howTo!)).not.toThrow();
  });
});
