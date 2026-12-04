import { describe, expect, it } from 'vitest';
import { dishDraftCodes, knownNames } from '../../functions/_lib/dish-gate';
import type { Recipe } from '../../functions/_lib/engine';

const base = (over: Partial<Recipe> = {}): Recipe => ({
  name: 'طاجن كبدة بالليمون',
  description: 'طاجن كبدة على طريقة البيت',
  ingredients: [
    { name: 'كبدة', quantity: 500, unit: 'جرام' },
    { name: 'ليمون', quantity: 2, unit: 'حبة' },
    { name: 'بصل', quantity: 1, unit: 'حبة' },
  ],
  steps: [
    { order: 1, instruction: 'نضف الكبدة بالليمون وسيبها ربع ساعة' },
    { order: 2, instruction: 'شوح البصل في الزيت ثم ضيف الكبدة وقلب لحد ما تستوي' },
  ],
  servings: 2,
  difficulty: 'easy',
  totalTimeMinutes: 40,
  ...(over as object),
} as unknown as Recipe);

const none = new Set<string>();
const codes = (r: Recipe, known: Set<string> = none) => dishDraftCodes({ recipe: r, known });

describe('dish draft gate before storage', () => {
  it('a normal dish passes', () => expect(codes(base())).toEqual([]));

  it('the same dish is never stored twice', () => {
    expect(codes(base(), knownNames([{ id: 'x', name: 'طاجن كبدة بالليمون' } as never]))).toContain('DUPLICATE_DISH');
  });

  it('junk ingredient names do not pass as food', () => {
    const r = base({ ingredients: [{ name: 'حاجة غريبة', quantity: 1, unit: 'كوب' }, { name: 'كويس', quantity: 1, unit: 'كوب' }] } as never);
    expect(codes(r)).toContain('UNRESOLVED_INGREDIENTS');
  });

  it('a quantity a kitchen cannot measure is rejected', () => {
    for (const q of [-1, 999999, Number.NaN, Infinity]) {
      const r = base({ ingredients: [{ name: 'كبدة', quantity: q as number, unit: 'جرام' }, { name: 'بصل', quantity: 1, unit: 'حبة' }] } as never);
      expect(codes(r), String(q)).toContain('BAD_QUANTITY');
    }
  });

  it('step count and step length are bounded', () => {
    expect(codes(base({ steps: [{ order: 1, instruction: 'حط كل حاجة في الطاجن وادخله الفرن على طول' }] } as never))).toContain('TOO_FEW_STEPS');
    const many = Array.from({ length: 26 }, (_, i) => ({ order: i + 1, instruction: 'قلب المكونات على نار هادية لمدة دقيقة كاملة' }));
    expect(codes(base({ steps: many } as never))).toContain('TOO_MANY_STEPS');
    expect(codes(base({ steps: [{ order: 1, instruction: 'قلب' }, { order: 2, instruction: 'شوح البصل في الزيت وضيف الكبدة وقلب' }] } as never))).toContain('STEP_LENGTH');
    expect(codes(base({ steps: [{ order: 1, instruction: 'ا'.repeat(601) }, { order: 2, instruction: 'شوح البصل في الزيت وضيف الكبدة وقلب' }] } as never))).toContain('STEP_LENGTH');
  });

  it('a category outside the enum is rejected', () => {
    expect(codes(base({ dishType: 'casserole' } as never))).toContain('BAD_CATEGORY');
    expect(codes(base({ dishType: 'stew' } as never))).toEqual([]);
  });

  it('an empty name is rejected', () => expect(codes(base({ name: '  ' } as never))).toContain('EMPTY_NAME'));
});

describe('the gate against the real library', () => {
  it('would admit nearly every reviewed dish (a gate that rejects real dishes is too strict)', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = 'public/library/dish';
    let pass = 0, total = 0;
    const failed: string[] = [];
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      const d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as { recipe: Recipe; id: string };
      total++;
      const c = dishDraftCodes({ recipe: d.recipe, known: new Set() });
      if (c.length === 0) pass++; else failed.push(`${d.id}:${c.join('+')}`);
    }
    console.log('GATE over library', pass, '/', total, failed.slice(0, 8).join(' '));
    expect(pass / total).toBeGreaterThan(0.95);
  }, 60000);
});
