import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fridgeKey, rotationStep, resetRotation } from '../../src/ui/hooks/rotation';
import { rotateForDay } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim 11 Dec 2026 (via main): the rotation advances when the cook uses the app, not when the clock turns. */
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});

const ctx = (rotation?: number): Context => ({ selected: [{ key: 'rice', role: 'main', nameAr: 'رز' }], pantry: [], pantryKeys: [], excluded: [], servings: 2, invent: false, mealType: 'lunch', ...(rotation !== undefined ? { rotation } : {}) } as unknown as Context);
const dish = (id: string): LibraryIndexEntry => ({ id, name: 'طبق ' + id, coreIds: ['rice'], reviewed: true, hasContent: true, dishType: 'rice', mealTypes: ['lunch'] } as LibraryIndexEntry);

describe('rotation counter on the device', () => {
  beforeEach(() => { store.clear(); resetRotation(); });

  it('starts at zero and stays put within the same Cairo day', () => {
    const key = fridgeKey('lunch', ['rice', 'chicken']);
    const morning = new Date('2026-12-11T08:00:00+02:00');
    const evening = new Date('2026-12-11T22:00:00+02:00');
    expect(rotationStep(key, morning)).toBe(0);
    expect(rotationStep(key, evening)).toBe(0);
  });

  it('moves one step the first time the cook uses that fridge on a new day', () => {
    const key = fridgeKey('lunch', ['rice', 'chicken']);
    expect(rotationStep(key, new Date('2026-12-11T20:00:00+02:00'))).toBe(0);
    // the cook skips the 12th entirely: the counter must not move on its own
    expect(rotationStep(key, new Date('2026-12-13T09:00:00+02:00'))).toBe(1);
    expect(rotationStep(key, new Date('2026-12-13T21:00:00+02:00'))).toBe(1);
    expect(rotationStep(key, new Date('2026-12-20T09:00:00+02:00'))).toBe(2);
  });

  it('counts each fridge on its own, and the pick order does not matter', () => {
    const a = fridgeKey('lunch', ['rice', 'chicken']);
    const b = fridgeKey('dinner', ['rice', 'chicken']);
    expect(a).toBe(fridgeKey('lunch', ['chicken', 'rice']));
    rotationStep(a, new Date('2026-12-11T09:00:00+02:00'));
    rotationStep(a, new Date('2026-12-12T09:00:00+02:00'));
    expect(rotationStep(b, new Date('2026-12-12T09:00:00+02:00'))).toBe(0);
  });
});

describe('the server follows the counter, not the calendar', () => {
  const group = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'].map(dish);

  it('the same counter gives the same page, a bigger one gives the next page', () => {
    const p0 = rotateForDay(group, ctx(0), new Set(['rice'])).slice(0, 3).map((e) => e.id);
    const p0again = rotateForDay(group, ctx(0), new Set(['rice']), new Date('2030-01-01')).slice(0, 3).map((e) => e.id);
    const p1 = rotateForDay(group, ctx(1), new Set(['rice'])).slice(0, 3).map((e) => e.id);
    expect(p0again).toEqual(p0); // the clock is ignored once the device sends a counter
    expect(p1).not.toEqual(p0);
  });

  it('without a counter it falls back to the Cairo day, exactly as before', () => {
    const a = rotateForDay(group, ctx(), new Set(['rice']), new Date('2026-12-11T09:00:00+02:00')).slice(0, 3).map((e) => e.id);
    const b = rotateForDay(group, ctx(), new Set(['rice']), new Date('2026-12-12T09:00:00+02:00')).slice(0, 3).map((e) => e.id);
    expect(a).not.toEqual(b);
  });
});

