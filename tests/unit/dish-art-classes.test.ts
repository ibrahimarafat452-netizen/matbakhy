import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_CLASS_BY_ID, ART_CLASSES, ART_VARIANT_BY_ID, PLACEHOLDER_IMAGE, stoveCardImage } from '@/ui/mock/images';
// New dish-art classes (Ibrahim 2026-12-04, "wrong picture" fix): generated art per class, 3 variants each, never a lookalike class.
describe('dish art classes', () => {
  // 2026-12-05 art landing: the 61 new classes ship one drawing each (variant 1), and every dish id that uses them is
  // pinned to 1, so the name hash can never ask for a -2 or -3 that does not exist. The rule that matters is that every
  // URL the resolver can produce is a real file; a class still used by an unpinned id keeps its three variants.
  it('every class has the file its dishes resolve to, and every pin points at a real file', () => {
    for (const c of ART_CLASSES) {
      expect(existsSync(`public/art/dish-types/dish-type-${c}-1.webp`), `${c}-1`).toBe(true);
      const ids = Object.entries(ART_CLASS_BY_ID).filter(([, v]) => v === c).map(([k]) => k);
      if (ids.some((id) => ART_VARIANT_BY_ID[id] === undefined)) {
        for (const n of [2, 3]) expect(existsSync(`public/art/dish-types/dish-type-${c}-${n}.webp`), `${c}-${n}`).toBe(true);
      }
    }
    for (const [id, v] of Object.entries(ART_VARIANT_BY_ID)) {
      const cls = ART_CLASS_BY_ID[id];
      if (!cls) continue;
      expect(existsSync(`public/art/dish-types/dish-type-${cls}-${v}.webp`), `${id} pin ${v}`).toBe(true);
    }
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
  it('pinned variants resolve to the right file (different dishes never share a name-hash variant)', () => {
    const want: Record<string, string> = { 'wd-058': 'potato-side-1', 'wd-059': 'potato-side-2', 'hm-046': 'potato-side-3', 'hm-022': 'vegetable-side-1', 'tb-001': 'vegetable-side-1', 'hm-041': 'cabbage-tomato-bowl-1', 'tb-025': 'vegetable-side-2', 'tb-042': 'vegetable-side-2', 'hm-043': 'vegetable-side-3' };
    for (const [id, f] of Object.entries(want)) {
      expect(ART_VARIANT_BY_ID[id], id).toBe(Number(f.slice(-1)));
      expect(stoveCardImage({ id, name: 'x' + id, dishType: 'side' }), id).toBe(`/art/dish-types/dish-type-${f}.webp`);
    }
    expect(stoveCardImage({ id: 'gl-020', name: 'شوفان باللبن والعسل', dishType: 'generic' })).toMatch(/dish-type-oats-with-milk-[123]\.webp$/);
  });

  // 2026-12-04: the seven dishes that had no picture of their own now have one (art agent sheet 6, docs/NEW-ART.md).
  it('the seven drawn dishes resolve to their own class, and no library dish falls back to the neutral plate', () => {
    const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as { id: string; name: string; dishType: string }[];
    const want: Record<string, string> = { 'eg-024': 'mombar', 'eg-039': 'stuffedchicken', 'eg-040': 'stuffedduck', 'eg-041': 'stuffedpigeon', 'eg-096': 'stuffedfalafel', 'gl-022': 'potatothyme', 'gl-045': 'potatomozzarella' };
    for (const [id, cls] of Object.entries(want)) {
      const e = idx.find((x) => x.id === id)!;
      const src = stoveCardImage({ id, name: e.name, dishType: e.dishType });
      expect(src, id).toMatch(new RegExp(`dish-type-${cls}-[123]\\.webp$`));
      expect(existsSync(`public${src}`), src).toBe(true);
    }
    const neutral = idx.filter((e) => stoveCardImage({ id: e.id, name: e.name, dishType: e.dishType }) === PLACEHOLDER_IMAGE).map((e) => e.id);
    expect(neutral).toEqual([]);
    const generic = idx.filter((e) => /dish-type-generic-/.test(stoveCardImage({ id: e.id, name: e.name, dishType: e.dishType }))).map((e) => e.id);
    expect(generic).toEqual([]);
  });
});
