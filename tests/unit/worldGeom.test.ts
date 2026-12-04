import { describe, expect, it } from 'vitest';
import { ART_H, ART_W, coverGeom, HOT, lightLayers, lightOf, pointPx, rectPx } from '../../src/ui/components/world/worldGeom';

describe('world geometry', () => {
  it('cover maps the original to the stage like object-fit:cover', () => {
    const g = coverGeom(390, 780);
    expect(g.s).toBeCloseTo(780 / ART_H, 5); // taller than the art ratio: height drives the scale
    const full = rectPx({ x0: 0, x1: 1, y0: 0, y1: 1 }, g);
    expect(full.height).toBeCloseTo(780, 4);
    expect(full.left).toBeLessThanOrEqual(0);
  });
  it('hotspots stay inside the stage and are touch-sized at 390x780', () => {
    const g = coverGeom(390, 780);
    for (const [k, f] of Object.entries(HOT)) {
      const r = rectPx(f, g);
      expect(r.width, k).toBeGreaterThanOrEqual(44);
      expect(r.height, k).toBeGreaterThanOrEqual(44);
    }
    const p = pointPx(0.18, 0.8, g);
    expect(p.top).toBeGreaterThan(0);
  });
  it('lighting periods follow the spec hours', () => {
    expect([5, 6, 10, 11, 16, 17, 19, 20, 23].map(lightOf)).toEqual(['night', 'morning', 'morning', 'noon', 'noon', 'evening', 'evening', 'night', 'night']);
    expect(lightLayers('noon').tint).toBe('transparent');
    expect(lightLayers('night').tint).toBe('rgba(18,28,70,0.38)');
    expect(ART_W).toBe(804);
  });
});
