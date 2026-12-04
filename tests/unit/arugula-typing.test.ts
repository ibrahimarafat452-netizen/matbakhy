import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolveInput } from '../../src/lib/ingredients/taxonomy';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { multiLibrary } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';
import { validBody } from '../helpers/stubs';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

/** Ibrahim 2026-12-04 (via main): جرجير is not an always-in-the-house item and not a fridge tile; the cook who has it types it
 *  in «أضف مكوّن». Typing the name must resolve to the arugula id and then eg-568 سلطة بلدي بالجرجير must show in results. */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];

describe('arugula is typed, not ticked', () => {
  it('the add field resolves «جرجير» and its alias to the catalog id arugula (role typing, so no fridge tile)', () => {
    for (const name of ['جرجير', 'جرجير بلدي', 'rocket']) {
      const r = resolveInput(name, {});
      expect(r.kind).toBe('catalog');
      if (r.kind === 'catalog') { expect(r.ingredient.id).toBe('arugula'); expect(r.ingredient.role).toBe('typing'); }
    }
  });
  it('eg-568 shows for a typed جرجير at lunch and at dinner', () => {
    for (const mealType of ['lunch', 'dinner']) {
      const req = validBody({ ingredients: [{ name: 'جرجير' }], mealType }) as unknown as GenerateRequest;
      const r = multiLibrary(buildContext(req), index, false, 500, 500);
      expect([...r.strong, ...r.near].map((e) => e.id)).toContain('eg-568');
    }
  });
  it('arugula is not a pantry item any more: a dish whose only core is جرجير is not assumed ready without a pick', () => {
    const req = validBody({ ingredients: [{ name: 'بيض' }], mealType: 'lunch' }) as unknown as GenerateRequest;
    const r = multiLibrary(buildContext(req), index, false, 500, 500);
    expect([...r.strong].map((e) => e.id)).not.toContain('eg-568');
  });
});
