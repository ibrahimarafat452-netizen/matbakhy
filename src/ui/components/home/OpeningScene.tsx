import { S } from '../../strings/ar';
import './opening-scene.css';

/** «نور الضهر» animated opening scene — designer spec opening-scene-spec-a3351709.md, built live (DOM/CSS,
    no video). Behind VITE_OPENING_SCENE (staging only) until the owner judges it on his phone.
    Positions are percentages of the spec's 411x780 artboard; the background is cover-cropped and never moves. */

// approved greeting schedule (owner 2026-12-02, confirmed final 7:35): 5-12 / 12-17 / 17-24 / 24-5
export const greeting = (h: number): string =>
  h >= 5 && h < 12 ? S.scene.greetMorning : h >= 12 && h < 17 ? S.scene.greetAfternoon : h >= 17 && h < 24 ? S.scene.greetEvening : S.scene.greetNight;

const MOTES: { l: number; t: number; s: number; d: number; dl: number }[] = [
  { l: 36.5, t: 29.7, s: 4, d: 6.2, dl: 0 },
  { l: 43.8, t: 32.8, s: 3, d: 7.4, dl: 1.1 },
  { l: 32.1, t: 36.7, s: 5, d: 6.8, dl: 2.3 },
  { l: 49.9, t: 28.1, s: 3, d: 5.9, dl: 3.2 },
  { l: 40.9, t: 40.6, s: 4, d: 7.8, dl: 4.4 },
  { l: 29.2, t: 42.2, s: 3, d: 6.5, dl: 5.1 },
  { l: 47.4, t: 37.5, s: 4, d: 8.1, dl: 0.6 },
  { l: 34.5, t: 46.9, s: 3, d: 7.0, dl: 2.9 },
];

// steam wisps above the tagine lid (~66-71% across, ~41% down the artboard, spec §1 layer 4)
const STEAM: { l: number; t: number; w: number; h: number; path: string; vb: string; sw: number; dl: number; stroke: string }[] = [
  { l: 66.7, t: 40.9, w: 26, h: 64, vb: '0 0 26 64', path: 'M13 60 C5 48 21 40 13 28 C6 17 20 12 14 2', sw: 6, dl: 0, stroke: '#ffffff' },
  { l: 70.1, t: 41.4, w: 22, h: 58, vb: '0 0 22 58', path: 'M11 55 C4 45 18 38 11 27 C5 17 17 11 12 2', sw: 5, dl: 1.4, stroke: '#fff8ec' },
  { l: 62.3, t: 41.7, w: 20, h: 54, vb: '0 0 20 54', path: 'M10 51 C4 42 16 35 10 25 C4 16 15 10 11 2', sw: 4.5, dl: 2.7, stroke: '#ffffff' },
];

export function OpeningScene() {
  const text = greeting(new Date().getHours());
  return (
    <section className="os-stage" aria-label={text}>
      <img className="os-bg" src="/art/scene/scene-kitchen-noor-2x.webp" alt="" draggable={false} aria-hidden />
      <div className="os-beam" aria-hidden />
      <div className="os-pulse" aria-hidden />
      {STEAM.map((s, i) => (
        <svg key={i} className="os-steam" aria-hidden style={{ left: `${s.l}%`, top: `${s.t}%`, animationDelay: `${s.dl}s` }} width={s.w} height={s.h} viewBox={s.vb}>
          <path d={s.path} stroke={s.stroke} strokeWidth={s.sw} fill="none" strokeLinecap="round" />
        </svg>
      ))}
      {MOTES.map((m, i) => (
        <div key={i} className="os-mote" aria-hidden style={{ left: `${m.l}%`, top: `${m.t}%`, width: m.s, height: m.s, animationDuration: `${m.d}s`, animationDelay: `${m.dl}s` }} />
      ))}
      <p className="os-bubble">{text}</p>
      <img className="os-shamsoon" src="/art/mascot/girl/wave.webp" alt="" draggable={false} aria-hidden />
    </section>
  );
}
