import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { sanitizeId, sanitizeName, sanitizeRequest } from '../../functions/_lib/sanitize';

const dir = 'public/library/dish';
const dishes = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));

/** Users must never see pipeline bookkeeping: «(تقديري)», «المصدر», footnote asterisks (auditor H3). */
describe('library copy is user-facing', () => {
  it('no dish leaks «تقديري» or «المصدر» or a footnote asterisk', () => {
    const leaks: string[] = [];
    for (const d of dishes) {
      const parts: string[] = [d.name, d.recipe.name, d.recipe.description];
      for (const i of d.recipe.ingredients) parts.push(i.name);
      for (const s of d.recipe.steps) parts.push(s.instruction);
      for (const t of d.tips ?? []) parts.push(String(t));
      for (const text of parts) {
        if (!text) continue;
        if (/تقديري/.test(text)) leaks.push(`${d.id}: تقديري -> ${text.slice(0, 80)}`);
        if (/المصدر/.test(text)) leaks.push(`${d.id}: المصدر -> ${text.slice(0, 80)}`);
        if (/\*\s*$/.test(text)) leaks.push(`${d.id}: asterisk -> ${text.slice(-40)}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it('no empty ingredient or step text after the copy pass', () => {
    for (const d of dishes) {
      for (const i of d.recipe.ingredients) expect(i.name.trim(), d.id).not.toBe('');
      for (const s of d.recipe.steps) expect(s.instruction.trim(), d.id).not.toBe('');
    }
  });
});

describe('ingredient ids keep their alphabet (H5)', () => {
  it('sanitizeId keeps underscores and colons, sanitizeName does not', () => {
    expect(sanitizeId('minced_beef')).toBe('minced_beef');
    expect(sanitizeId('chicken:breast')).toBe('chicken:breast');
    expect(sanitizeId('custom-طماطم')).toBe('custom-طماطم');
    expect(sanitizeName('minced_beef')).toBe('mincedbeef');
  });
  it('ids are dropped of anything that is not an id character', () => {
    expect(sanitizeId('a b<script>')).toBe('abscript');
    expect(sanitizeId('  ')).toBe('');
  });
  it('a request keeps ids intact end to end', () => {
    const out = sanitizeRequest({ ingredients: [{ name: 'لحمة مفرومة', id: 'minced_beef' }], pantryIngredients: [], excludedRecipeNames: [] } as unknown as Parameters<typeof sanitizeRequest>[0]);
    expect((out.ingredients?.[0] as { id: string }).id).toBe('minced_beef');
  });
});
