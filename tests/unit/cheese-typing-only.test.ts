/* Ibrahim 2026-12-11 (via main), final:
 * - the fridge picker carries four cheeses: جبنة بيضاء، جبنة قريش، رومي، موتزاريلا;
 * - typed only (never in the picker): لبنة، فينو، ديك رومي, and every named fish (بلطي، بوري، ماكريل، سلمون، سبيط، فسيخ);
 * - the fridge carries exactly one forgiving fish item «سمك» beside جمبري and تونة;
 * - the alias map still resolves every one of them when typed. */
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/ui/mock/ingredients';
import { TAXONOMY } from '../../src/contract/taxonomy';
import { CATALOG as INGREDIENTS, matchCatalog, roleOf } from '../../src/lib/ingredients/taxonomy';

const IN_PICKER = ['white_cheese', 'areesh_cheese', 'romi_cheese', 'mozzarella', 'fish', 'shrimp', 'tuna'];
const TYPED_ONLY = ['labneh', 'fino', 'turkey', 'tilapia', 'mullet', 'mackerel', 'salmon', 'squid', 'fesikh'];

describe('the fridge picker list', () => {
  it('carries the four cheeses and the three fish items, and nothing typed-only', () => {
    const picker = new Set(CATALOG.map((c) => c.id));
    for (const id of IN_PICKER) expect(picker.has(id), id).toBe(true);
    for (const id of TYPED_ONLY) expect(picker.has(id), id).toBe(false);
  });
  it('every typed-only item is still a real catalog ingredient with the typing role', () => {
    for (const id of TYPED_ONLY) {
      expect(INGREDIENTS.find((e) => e.id === id), id).toBeTruthy();
      expect(roleOf(id), id).toBe('typing');
    }
    for (const id of ['white_cheese', 'areesh_cheese', 'romi_cheese', 'mozzarella']) expect(roleOf(id), id).toBe('main');
    for (const id of IN_PICKER) {
      const t = TAXONOMY.find((e) => e.id === id);
      expect(t, id).toBeTruthy();
      expect(t!.role, id).toBe('main');
    }
  });
  it('every one of them still resolves when typed', () => {
    for (const [typed, id] of [['جبنة بيضاء', 'white_cheese'], ['جبنة رومي', 'romi_cheese'], ['رومي', 'romi_cheese'],
      ['موتزاريلا', 'mozzarella'], ['موزاريلا', 'mozzarella'], ['شيدر', 'cheddar_cheese'], ['جبنة قريش', 'areesh_cheese'],
      ['ديك رومي', 'turkey'], ['لبنة', 'labneh'], ['بلطي', 'tilapia'], ['بوري', 'mullet'], ['ماكريل', 'mackerel'],
      ['سلمون', 'salmon'], ['سبيط', 'squid'], ['فسيخ', 'fesikh'], ['جمبري', 'shrimp'], ['تونة', 'tuna'], ['سمك', 'fish']] as const) {
      expect(matchCatalog(typed)?.id, typed).toBe(id);
    }
  });
});
