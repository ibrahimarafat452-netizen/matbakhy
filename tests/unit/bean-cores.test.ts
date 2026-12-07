// Ibrahim 2026-12-07 (via main): three dishes pointed at فاصوليا خضرا while their own ingredient list says white or red
// beans (af-018, lt-009, wd-011), so the bean in the fridge was never the bean the dish was waiting for. Each now names
// the bean it cooks, and the catalog keeps the three beans apart.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchCatalog } from '../../src/lib/ingredients/taxonomy';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const by = (id: string) => index.find((x) => x.id === id)!;
const ctx = (keys: string[]): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType: 'any', excluded: [], servings: 4, invent: false,
} as unknown as Context);
const served = (keys: string[]): string[] => {
  const c = ctx(keys);
  const m = multiLibrary(c, index, false, 500, 500);
  return [...m.strong, ...m.near].map((e) => e.id);
};

describe('each bean dish points at the bean it cooks', () => {
  it('af-018 تشاكالاكا wants white beans', () => {
    expect(by('af-018').coreIds).toContain('white_beans');
    expect(by('af-018').coreIds).not.toContain('green_beans');
    expect(served(['pepper', 'tomato', 'carrot', 'white_beans'])).toContain('af-018');
  });
  it('lt-009 شوربة التورتيلا wants white beans', () => {
    expect(by('lt-009').coreIds).toContain('white_beans');
    expect(by('lt-009').coreIds).not.toContain('green_beans');
    expect(served(['chicken', 'tomato', 'broth', 'custom:corn', 'white_beans'])).toContain('lt-009');
  });
  it('wd-011 بوريتو دجاج wants red kidney beans', () => {
    expect(by('wd-011').coreIds).toContain('red_beans');
    expect(by('wd-011').coreIds).not.toContain('green_beans');
    expect(served(['chicken', 'bread', 'red_beans', 'mozzarella', 'rice'])).toContain('wd-011');
  });
  it('the three are still three different beans in the catalog', () => {
    expect(matchCatalog('فاصوليا خضرا')?.id).toBe('green_beans');
    expect(matchCatalog('فاصوليا بيضاء')?.id).toBe('white_beans');
    expect(matchCatalog('فاصوليا حمرا')?.id).toBe('red_beans');
  });
});
