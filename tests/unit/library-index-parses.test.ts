// The shipped library must parse with the SAME schemas the worker uses at load time.
// Why this test exists (2026-12-04): four pickle dishes carried `curingDays`, which the index-entry schema did not
// allow, and the whole 597-entry index failed to parse. loadLibraryIndex then returned an empty library, so every
// request fell through to the AI chain and answered 503. Nothing failed in CI because no test parsed the real index.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { libraryIndexSchema, libraryDishSchema } from '../../src/contract/library';

const indexRaw = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as unknown[];
const dishFiles = readdirSync('public/library/dish').filter((f) => f.endsWith('.json'));

describe('shipped library parses', () => {
  it('the whole index parses (one bad field would empty the library)', () => {
    const parsed = libraryIndexSchema.safeParse(indexRaw);
    if (!parsed.success) console.error(JSON.stringify(parsed.error.issues.slice(0, 5)));
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.length).toBe(indexRaw.length);
  });

  it('every dish file parses and every index entry with hasContent has a dish file', () => {
    const ids = new Set<string>();
    for (const f of dishFiles) {
      const parsed = libraryDishSchema.safeParse(JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8')));
      if (!parsed.success) console.error(f, JSON.stringify(parsed.error.issues.slice(0, 3)));
      expect(parsed.success, f).toBe(true);
      if (parsed.success) ids.add(parsed.data.id);
    }
    const missing = libraryIndexSchema.parse(indexRaw).filter((e) => e.hasContent && !ids.has(e.id)).map((e) => e.id);
    expect(missing).toEqual([]);
  });
});
