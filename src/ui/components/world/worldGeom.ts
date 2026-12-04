import { UX2 } from './worldFlag';
/** Geometry + lighting for the unified kitchen canvas (designer unified-world-spec §2, §5, §6).
 *  The canvas art is 804x1429, drawn object-fit:cover into the stage box (the app column caps at 430px), so every
 *  hotspot is a fraction of the ORIGINAL mapped through the same cover maths as the fridge/stove scenes. */
export const ART_W = 804;
export const ART_H = 1429;

export interface Geom { s: number; ox: number; oy: number; vw: number; vh: number }
export function coverGeom(vw: number, vh: number): Geom {
  const s = Math.max(vw / ART_W, vh / ART_H);
  return { s, ox: (ART_W * s - vw) / 2, oy: (ART_H * s - vh) / 2, vw, vh };
}
export interface Frac { x0: number; x1: number; y0: number; y1: number }
export interface Px { left: number; top: number; width: number; height: number }
export function rectPx(f: Frac, g: Geom): Px {
  return {
    left: f.x0 * ART_W * g.s - g.ox, top: f.y0 * ART_H * g.s - g.oy,
    width: (f.x1 - f.x0) * ART_W * g.s, height: (f.y1 - f.y0) * ART_H * g.s,
  };
}
export const pointPx = (x: number, y: number, g: Geom) => ({ left: x * ART_W * g.s - g.ox, top: y * ART_H * g.s - g.oy });

/** hotspots, fractions of the original (spec §2) */
export const HOT = {
  fridge: { x0: 0.04, x1: 0.34, y0: 0.49, y1: 0.66 }, // starts under the search pill (reviewer LOW 8: the pill covered the fridge's centre)
  note: { x0: 0.09, x1: 0.25, y0: 0.26, y1: 0.37 },
  stove: { x0: 0.55, x1: 0.9, y0: 0.42, y1: 0.6 },
  tagine: { x0: 0.62, x1: 0.85, y0: 0.49, y1: 0.58 },
  daftar: { x0: 0.47, x1: 0.6, y0: 0.63, y1: 0.72 },
  drawer: { x0: 0.42, x1: 0.62, y0: 0.47, y1: 0.54 },
  board: { x0: 0.17, x1: 0.43, y0: 0.53, y1: 0.73 },
} as const satisfies Record<string, Frac>;
/** UX pass 2: the visible tagine (lid to base, measured on the 804x1429 art at a 412x839 phone): the old box started below the lid, so a tap on the top of the pot hit the stove box instead */
export const HOT_TAGINE_UX2: Frac = { x0: 0.6, x1: 0.88, y0: 0.45, y1: 0.59 };
/** UX2: the wooden shelf with the daily entries, on the plain wall band above the window */
export const HOT_SHELF: Frac = { x0: 0.3, x1: 0.9, y0: 0.07, y1: 0.135 };
/** spec anchor is (.18, .80); lowered to .86 so his head clears the third board plank (never covers touch targets) */
export const SHAMSHON_ANCHOR = { x: 0.18, y: 0.86 } as const;
export const CREDIT_ANCHOR = { x: 0.5, y: 0.965 } as const; // bottom edge of the canvas: the fridge-door spot (.17,.60) sits behind the meal board and was unreadable (touch walk 0d6678c)

/** camera states (spec §5): scale + transform-origin on the single artwrap */
export type Cam = 'home' | 'fridge' | 'stove' | 'fageny' | 'daftar';
export const CAMS: Record<Cam, { scale: number; origin: string }> = {
  home: { scale: 1, origin: '50% 50%' },
  fridge: { scale: 1.6, origin: '18% 42%' },
  stove: { scale: 1.5, origin: '70% 48%' },
  fageny: { scale: 1.7, origin: '74% 54%' },
  daftar: { scale: 1.9, origin: '53% 67%' },
};

/** lighting periods (spec §6): morning 6-11, noon 11-17, evening 17-20, night 20-6 */
export type LightPeriod = 'morning' | 'noon' | 'evening' | 'night';
export const lightOf = (hour: number): LightPeriod =>
  hour >= 6 && hour < 11 ? 'morning' : hour >= 11 && hour < 17 ? 'noon' : hour >= 17 && hour < 20 ? 'evening' : 'night';
const LAMP = (a: number) => `radial-gradient(circle at 90% 7%, rgba(255,190,90,${a}), transparent 42%)`;
export interface Layers { tint: string; glow: string; win: string }
/** UX2 (owner pick, main 2026-12-02 8:42): the rich daytime look at every hour; no time-of-day tint. Other builds keep the clock-based layers. */
export const lightLayers = (p: LightPeriod): Layers => {
  if (UX2) return { tint: 'transparent', glow: 'transparent', win: 'transparent' };
  switch (p) {
    case 'morning': return { tint: 'rgba(255,236,190,0.12)', glow: 'linear-gradient(135deg, rgba(120,150,220,0.10), transparent 60%)', win: 'transparent' };
    case 'noon': return { tint: 'transparent', glow: 'transparent', win: 'transparent' };
    case 'evening': return { tint: 'linear-gradient(200deg, rgba(255,150,50,0.18), rgba(200,80,40,0.10))', glow: LAMP(0.19), win: 'transparent' };
    case 'night': return { tint: 'rgba(18,28,70,0.38)', glow: LAMP(0.38), win: 'rgba(8,14,40,0.45)' };
  }
};
/** the window darkening rectangle at night (fractions of the original) */
export const WINDOW: Frac = { x0: 0.28, x1: 0.69, y0: 0.17, y1: 0.44 };
