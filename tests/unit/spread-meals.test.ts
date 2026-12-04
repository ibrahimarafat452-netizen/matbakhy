import { describe, expect, it } from 'vitest';
import { spreadFor, type SidesData } from '../../src/lib/sides';
import { isHearty } from '../../src/ui/components/ux2/hearty';
import sidesJson from '../../public/library/sides.json';

const data = sidesJson as unknown as SidesData;
const ids = (r: { side: { id: string }; role: string }[]) => r.map((x) => `${x.role}:${x.side.id}`);

describe('«سفرة» breakfast', () => {
  it('companion + two sides, have first, and never the same side twice', () => {
    const r = spreadFor(data, { id: 'b', name: 'فول مدمس' }, 'breakfast', new Set(['eggs', 'pickles', 'olives']));
    expect(r).toHaveLength(3);
    expect(ids(r)[0]).toBe('companion:boiled_eggs');
    expect(new Set(r.map((x) => x.side.id)).size).toBe(3);
    expect(r.slice(1).every((x) => x.status === 'have')).toBe(true);
  });
  it('a dish that already has eggs does not get boiled eggs as its companion', () => {
    const r = spreadFor(data, { name: 'فول بالبيض' }, 'breakfast', new Set(['eggs']));
    expect(r.find((x) => x.side.id === 'boiled_eggs')).toBeUndefined();
    expect(r[0]?.role).toBe('companion');
  });
  it('anchor is legumes only: eggs, fried, sandwich and pastry alone are not a spread', () => {
    expect(isHearty({ dishType: 'legumes', mealType: 'breakfast' }, 'breakfast')).toBe(true);
    for (const t of ['eggs', 'fried', 'sandwich', 'pastry', 'dip', 'dessert']) expect(isHearty({ dishType: t, mealType: 'breakfast' }, 'breakfast')).toBe(false);
  });
});
describe('«سفرة» dinner', () => {
  it('a salad or yogurt, the soup only when the cook has it', () => {
    expect(ids(spreadFor(data, { id: 'd' }, 'dinner', new Set()))).toEqual(['side:yogurt_salad']);
    const withSoup = spreadFor(data, { id: 'd' }, 'dinner', new Set(['lentils', 'yogurt', 'cucumber']));
    expect(ids(withSoup)).toEqual(['side:yogurt_salad', 'optional:lentil_soup']);
  });
  it('sandwich, fried, eggs and side dishes are not a dinner spread; hearty mains are', () => {
    for (const t of ['sandwich', 'fried', 'eggs', 'side', 'soup', 'salad']) expect(isHearty({ dishType: t, mealType: 'dinner' }, 'dinner')).toBe(false);
    for (const t of ['stew', 'pasta', 'grill', 'legumes']) expect(isHearty({ dishType: t, mealType: 'dinner' }, 'dinner')).toBe(true);
  });
});
