// Drift guard: every coreId of a library dish must show up (by catalog name or alias) in that dish's own ingredient list.
// Known mismatches are listed in tests/fixtures/library-core-mismatch.txt (id|name|missing ids); a NEW mismatch fails the test.
// Fix a dish by correcting its content through the pipeline, then delete its line. Never edit the list to hide a new dish.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { getById } from '../../src/lib/ingredients/taxonomy';
import { normalizeText } from '../../src/lib/ingredients/normalize';

function audit(): string[] {
  const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string }[];
  const out: string[] = [];
  for (const e of idx) {
    const p = `public/library/dish/${e.id}.json`;
    if (!existsSync(p)) continue;
    const d = JSON.parse(readFileSync(p, 'utf8')) as { name: string; coreIds: string[]; recipe: { ingredients: { name: string }[] } };
    const text = normalizeText(d.recipe.ingredients.map((i) => i.name).join(' | ') + ' ' + d.name);
    const miss = d.coreIds.filter((id) => {
      if (id.startsWith('custom:')) return false; // custom ids carry no catalog names to compare against
      const ing = getById(id);
      if (!ing) return true;
      return ![ing.nameAr, ...ing.aliases].map(normalizeText).some((n) => n && text.includes(n.replace(/^ال/, '')));
    });
    if (miss.length) out.push(`${e.id}|${d.name}|${miss.join(',')}`);
  }
  return out;
}

describe('library coreIds vs recipe ingredients', () => {
  it('has no mismatch beyond the known list', () => {
    const known = new Set(readFileSync('tests/fixtures/library-core-mismatch.txt', 'utf8').split('\n').filter(Boolean).map((l) => l.split('|')[0]));
    const fresh = audit().filter((l) => !known.has(l.split('|')[0]!));
    expect(fresh, 'new dishes whose coreIds are not in their ingredients').toEqual([]);
  });
});
