import { describe, expect, it, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryRecipeById } from '@/ui/components/ux2/pickDish';
import { isDishLinkId } from '@/ui/pages/dishLinkId';

const LAUNCH = ['eg-001', 'eg-057', 'eg-011', 'eg-067', 'eg-045', 'eg-063', 'eg-060', 'eg-014', 'eg-015', 'mt-005'];
const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as unknown as Response;

afterEach(() => { vi.unstubAllGlobals(); });

describe('libraryRecipeById (what a /d/<id> link loads on a clean device)', () => {
  it('reads the dish file and returns the recipe with its id', async () => {
    const recipe = { id: 'eg-001', name: 'كشري', steps: [{ instruction: 'اسلق' }] };
    const fetchMock = vi.fn(async () => json({ id: 'eg-001', recipe }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await libraryRecipeById('eg-001');
    expect(fetchMock).toHaveBeenCalledWith('/library/dish/eg-001.json');
    expect(r?.id).toBe('eg-001');
    expect(r?.name).toBe('كشري');
  });
  it('fills the id from the file when the recipe has none', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ id: 'eg-057', recipe: { name: 'شكشوكة مصرية', steps: [{ instruction: 'x' }] } })));
    expect((await libraryRecipeById('eg-057'))?.id).toBe('eg-057');
  });
  it('a missing dish file is null, not a crash', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, false)));
    expect(await libraryRecipeById('xx-999')).toBeNull();
  });
  it('a file with no steps is null: never open an empty cook screen', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ id: 'eg-001', recipe: { name: 'كشري', steps: [] } })));
    expect(await libraryRecipeById('eg-001')).toBeNull();
  });
  it('a network failure is null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await libraryRecipeById('eg-001')).toBeNull();
  });
});

describe('the ten launch dishes can be shared as links', () => {
  it('every launch id has the link shape and a dish file with steps', () => {
    for (const id of LAUNCH) {
      expect(isDishLinkId(id), id).toBe(true);
      const j = JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8')) as { id?: string; recipe?: { id?: string; steps?: unknown[] } };
      expect(j.recipe?.steps?.length, id).toBeGreaterThan(0);
      expect(j.recipe?.id ?? j.id, id).toBe(id);
    }
  });
});
