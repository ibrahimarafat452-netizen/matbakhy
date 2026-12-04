import { describe, expect, it } from 'vitest';
import { sidesFor, type SidesData } from '../../src/lib/sides';

const data: SidesData = {
  version: 1,
  sides: [
    { id: 'rice', name: 'رز', kind: 'carb', needs: ['rice'] },
    { id: 'salad', name: 'سلطة', kind: 'salad', needs: ['cucumber', 'tomato'] },
    { id: 'bread', name: 'عيش', kind: 'carb', needs: ['bread'] },
  ],
  pairings: { byDishType: { stew: ['rice', 'salad', 'bread'] }, byDishId: { x1: ['bread', 'ghost'] } },
};
describe('sidesFor', () => {
  it('uses the dish-family list, marks have/missing, have first', () => {
    const r = sidesFor(data, { id: 'd', dishType: 'stew' }, new Set(['bread', 'cucumber']));
    expect(r.map((i) => [i.side.id, i.status])).toEqual([['bread', 'have'], ['rice', 'missing'], ['salad', 'missing']]);
    expect(r.find((i) => i.side.id === 'salad')!.missing).toEqual(['tomato']);
  });
  it('a per-dish list wins and unknown side ids are skipped', () => {
    const r = sidesFor(data, { id: 'x1', dishType: 'stew' }, new Set());
    expect(r.map((i) => i.side.id)).toEqual(['bread']);
  });
  it('no pairing means no section, and the limit applies', () => {
    expect(sidesFor(data, { id: 'z', dishType: 'dessert' }, new Set())).toEqual([]);
    expect(sidesFor(data, { dishType: 'stew' }, new Set(), 2)).toHaveLength(2);
  });
});
