import { useEffect, useState } from 'react';
import { lightLayers, lightOf, rectPx, WINDOW, type Geom } from './worldGeom';

/** Two CSS layers (+ the night window darkening) over a scene. pointer-events:none, 1s transition, zero payload.
 *  `geom` pins the window rectangle to the canvas; sub-scenes pass none and get the two full-stage layers only. */
export function Lighting({ geom }: { geom?: Geom }) {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const t = window.setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const p = lightOf(hour);
  const L = lightLayers(p);
  const w = geom ? rectPx(WINDOW, geom) : null;
  const base = { position: 'absolute', pointerEvents: 'none', transition: 'background 1s ease, opacity 1s ease' } as const;
  return (
    <div aria-hidden data-light={p} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 3 }}>
      <div style={{ ...base, inset: 0, background: L.tint }} />
      <div style={{ ...base, inset: 0, background: L.glow }} />
      {w && <div style={{ ...base, left: w.left + 5, top: w.top + 5, width: w.width - 10, height: w.height - 10, background: L.win }} />}
    </div>
  );
}
