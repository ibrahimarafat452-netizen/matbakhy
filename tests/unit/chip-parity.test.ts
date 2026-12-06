import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { multiLibrary } from '../../functions/_lib/library';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import type { Context } from '../../src/lib/recipe-engine/validate';

/** Main 2026-12-05: the same fridge must answer the same way online and offline. The phone used to rescue an empty chip with
 *  a closest-list the server never serves (economy + seven picks: three dishes with no chicken, the picked protein). */
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy, ...(g.essG ? { essG: g.essG } : {}), ...(g.nonEssG ? { nonEssG: g.nonEssG } : {}) } : e; }); // 2026-12-06: the fridge-aware economy needs the per-ingredient grams the generated tags carry

const ctx = (keys: string[]): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantryKeys: new Set(), servings: 4, quick: false, excluded: [], mealType: 'lunch',
} as unknown as Context);

const NAMES: Record<string, string> = { chicken: 'فراخ', potato: 'بطاطس', tomato: 'طماطم', onion: 'بصل', carrot: 'جزر', zucchini: 'كوسة', pepper: 'فلفل', liver: 'كبدة' };
const SEVEN = ['chicken', 'potato', 'tomato', 'onion', 'carrot', 'zucchini', 'pepper'];
const CHIPS = ['healthy', 'quick', 'economy'] as const;

const phoneIds = (picks: string[], chip: string | null): string[] => {
  const req: any = { ingredients: picks.map((id) => ({ name: NAMES[id] ?? id, id })), pantryIngredients: [], mealType: 'lunch', servings: 4, preferences: chip ? { [chip]: true } : {}, excludedRecipeNames: [], count: 3 };
  const m = matchOnPhone(req, list as never);
  return [...m.strong, ...m.near].map((e) => e.id);
};
const serverIds = (picks: string[], chip: string | null): string[] => {
  const m = multiLibrary(ctx(picks), list as never, true, 8, 6, (chip ? { [chip]: true } : undefined) as never);
  return [...m.strong, ...m.near].map((e) => e.id);
};

describe('phone matcher answers exactly like the server', () => {
  it('seven picks: no chip and every chip, same dish set on both sides', () => {
    for (const chip of [null, ...CHIPS]) {
      const phone = phoneIds(SEVEN, chip).slice().sort();
      const server = serverIds(SEVEN, chip).slice().sort();
      expect(phone, `chip=${chip ?? 'any'}`).toEqual(server);
    }
  });

  it('a chip never falls back to a closest-list the server would not serve', () => {
    // economy + the seven picks has dishes again since the protein became a priority (owner 2026-12-05), so the parity test
    // above is what holds it. The rescue list is what must never come back: with a chip on, an empty match stays empty.
    const empty = phoneIds(['trotters'], 'economy');
    expect(empty).toEqual(serverIds(['trotters'], 'economy'));
  });

  it('economy + a liver fridge serves the open-tier liver dishes, same set on both paths', () => {
    // liver moved to the open tier (owner 2026-12-05), so the fridge is no longer empty; parity is what holds it
    const phone = phoneIds(['liver'], 'economy').slice().sort();
    const server = serverIds(['liver'], 'economy').slice().sort();
    expect(phone.length).toBeGreaterThan(0);
    expect(phone).toEqual(server);
    // main 2026-12-06: the badge is the cost rule now (30 EGP a portion, scripts/economy-rule.json) while this chip still
    // filters on the old protein-grams test with the cook's fridge cancelling what they own. So a dish served under the
    // chip no longer has to carry the badge, and asserting it did would be asserting the old meaning of the word. The two
    // need aligning - that is a separate change, named in the report - and until then parity between the two paths is the
    // property this test can honestly hold.
  });

  it('without a chip the phone still falls back to a closest list when nothing matches', () => {
    // nothing in the library uses a raw pick of «كوارع» as a full match: the no-chip path keeps its rescue list
    expect(phoneIds(['trotters'], null).length).toBeGreaterThan(0);
  });
});
