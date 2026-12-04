import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_CLASS_BY_ID, ART_CLASSES, stoveCardImage } from '@/ui/mock/images';
// New dish-art classes (Ibrahim 2026-12-04, "wrong picture" fix): generated art per class, 3 variants each, never a lookalike class.
describe('dish art classes', () => {
  it('every class has its 3 files', () => {
    for (const c of ART_CLASSES) for (const n of [1, 2, 3]) expect(existsSync(`public/art/dish-types/dish-type-${c}-${n}.webp`), `${c}-${n}`).toBe(true);
  });
  it('every mapped dish id exists and its card uses its class, never the generic fallback', () => {
    const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string; name: string; dishType: string }[];
    for (const [id, cls] of Object.entries(ART_CLASS_BY_ID)) {
      const e = idx.find((x) => x.id === id)!;
      expect(e, id).toBeTruthy();
      const src = stoveCardImage({ id, name: e.name, dishType: e.dishType });
      expect(src, id).toMatch(new RegExp(`dish-type-${cls}-[123]\\.webp$`));
      expect(existsSync(`public${src}`), src).toBe(true);
    }
  });
});
