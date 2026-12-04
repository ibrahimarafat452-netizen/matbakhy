import { describe, expect, it } from 'vitest';
import { exclusionKey, multiLibrary } from '../../functions/_lib/library';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

/** «غيرهم» exhaustion (QA step 3): the client sends back the names it was served, but sanitizeName strips brackets, so
 *  «أرز كون بويو (أرز أصفر بالفراخ)» came back as «أرز كون بويو أرز أصفر بالفراخ», never matched its own entry, and the
 *  same dish was served on every following tap. */
const entry = (id: string, name: string, coreIds: string[]): LibraryIndexEntry =>
  ({ id, name, coreIds, reviewed: true, hasContent: true, dishType: 'rice', mealTypes: ['lunch'] } as unknown as LibraryIndexEntry);
const index = [entry('lt-001', 'أرز كون بويو (أرز أصفر بالفراخ)', ['chicken', 'rice']), entry('x-2', 'كبسة دجاج', ['chicken', 'rice'])];
const req = (excluded: string[]): GenerateRequest => ({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], pantryIngredients: [], mealType: 'lunch', servings: 4, preferences: { healthy: false, quick: false }, excludedRecipeNames: excluded, count: 3 } as GenerateRequest);

describe('exclusions', () => {
  it('a bracketed name and its bracket-free form are the same dish', () => {
    expect(exclusionKey('أرز كون بويو (أرز أصفر بالفراخ)')).toBe(exclusionKey('أرز كون بويو أرز أصفر بالفراخ'));
  });
  it('an excluded dish is never served again, even when the name came back without brackets', () => {
    const m = multiLibrary(buildContext(req(['أرز كون بويو أرز أصفر بالفراخ'])), index, false);
    const ids = [...m.strong, ...m.near].map((e) => e.id);
    expect(ids).not.toContain('lt-001'); // never the excluded dish; its same-ingredient twin is the list's tail (served by the closest fallback, not this page)
  });
  it('exclusions still honour exact names', () => {
    const m = multiLibrary(buildContext(req(['كبسة دجاج'])), index, false);
    const ids = [...m.strong, ...m.near].map((e) => e.id);
    expect(ids).not.toContain('x-2');
  });
});
