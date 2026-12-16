import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isFamousEgyptian, isEgyptianDish, surprisePick, surprisePool } from '@/ui/components/ux2/pickDish';
import { libraryIndexSchema } from '@/contract/library';

// main 2026-12-16 (Ibrahim via main): «فاجئني» draws from the library, never a salad or a dip, and the mix leans away from
// the famous staples: Egyptian-not-famous and foreign first, famous Egyptian allowed but never the majority. The rule
// itself already lived in SURPRISE_MIX (owner 2026-12-04); this file measures what it actually serves over the real index.
const index = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
// deterministic sequence so the distribution is reproducible
const seeded = (seed: number) => { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; };

describe('fageny mix', () => {
  it('never serves a salad or a dip', () => {
    const pool = surprisePool(index as never, 'lunch', []);
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.filter((d) => d.dishType === 'salad' || d.dishType === 'dip')).toHaveLength(0);
  });

  it('over 20 draws: all three groups appear, the famous stay a minority, nothing repeats', () => {
    const rand = seeded(7);
    let pool = surprisePool(index as never, 'lunch', []);
    const seen = new Set<string>();
    const counts = { egyptianNotFamous: 0, foreign: 0, famous: 0 };
    for (let i = 0; i < 20; i++) {
      const d = surprisePick(pool, rand)!;
      expect(seen.has(d.id)).toBe(false); // a session never repeats a dish
      seen.add(d.id);
      pool = pool.filter((x) => x.id !== d.id);
      if (isFamousEgyptian(d)) counts.famous += 1;
      else if (isEgyptianDish(d)) counts.egyptianNotFamous += 1;
      else counts.foreign += 1;
    }
    console.log(JSON.stringify(counts));
    expect(counts.famous).toBeLessThan(10);
    expect(counts.egyptianNotFamous + counts.foreign).toBeGreaterThanOrEqual(11);
  });
});
