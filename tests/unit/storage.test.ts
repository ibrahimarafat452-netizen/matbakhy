import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createStore, type Backend } from '../../src/services/storage/versionedStore';
import { defaultRequest, requestSchema } from '../../src/services/storage';

const mem = (): Backend & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};
const schemaV2 = z.object({ name: z.string(), n: z.number() });

describe('versioned store', () => {
  it('round-trips a value', () => {
    const s = createStore({
      key: 'k',
      version: 1,
      schema: schemaV2,
      defaults: () => ({ name: 'd', n: 0 }),
      backend: mem(),
    });
    expect(s.load()).toEqual({ name: 'd', n: 0 });
    s.save({ name: 'x', n: 2 });
    expect(s.load()).toEqual({ name: 'x', n: 2 });
  });
  it('migrates old versions step by step', () => {
    const be = mem();
    be.setItem('k', JSON.stringify({ v: 1, data: { title: 'old' } }));
    const s = createStore({
      key: 'k',
      version: 3,
      schema: schemaV2,
      defaults: () => ({ name: 'd', n: 0 }),
      backend: be,
      migrations: {
        1: (o) => ({ name: (o as { title: string }).title }),
        2: (o) => ({ ...(o as object), n: 7 }),
      },
    });
    expect(s.load()).toEqual({ name: 'old', n: 7 });
  });
  it('falls back to defaults on corrupt JSON, bad schema, missing migration or newer version', () => {
    const d = () => ({ name: 'd', n: 0 });
    const be = mem();
    const s = createStore({ key: 'k', version: 1, schema: schemaV2, defaults: d, backend: be });
    be.setItem('k', '{not json');
    expect(s.load()).toEqual(d());
    be.setItem('k', JSON.stringify({ v: 1, data: { name: 5 } }));
    expect(s.load()).toEqual(d());
    be.setItem('k', JSON.stringify({ v: 9, data: { name: 'x', n: 1 } }));
    expect(s.load()).toEqual(d());
    be.setItem('k', JSON.stringify({ v: 0, data: { name: 'x', n: 1 } }));
    expect(s.load()).toEqual(d());
  });
  it('never throws when the backend throws (quota / blocked storage)', () => {
    const bad: Backend = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('x');
      },
    };
    const s = createStore({
      key: 'k',
      version: 1,
      schema: schemaV2,
      defaults: () => ({ name: 'd', n: 0 }),
      backend: bad,
    });
    expect(s.load()).toEqual({ name: 'd', n: 0 });
    expect(s.save({ name: 'x', n: 1 })).toBe(false);
    expect(() => s.clear()).not.toThrow();
  });
  it('request schema rejects out-of-range servings', () => {
    // main 2026-12-06: a batch is not a table of four. 48 pieces of كعك is a real servings count, 13 is no longer out of range.
    expect(requestSchema.safeParse({ ...defaultRequest(), servings: 48 }).success).toBe(true);
    expect(requestSchema.safeParse({ ...defaultRequest(), servings: 501 }).success).toBe(false);
    expect(requestSchema.safeParse(defaultRequest()).success).toBe(true);
  });
});
