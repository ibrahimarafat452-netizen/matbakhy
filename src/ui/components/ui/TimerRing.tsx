import { useEffect, useRef, useState } from 'react';
import { UX2 } from '../world/worldFlag';
import { play } from '../ux2/sfx';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { S } from '../../strings/ar';

export function useCountdown(totalSec: number, onDone?: () => void) {
  const [left, setLeft] = useState(totalSec); const [running, setRunning] = useState(false);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((l) => { if (l <= 1) { clearInterval(t); setRunning(false); done.current?.(); return 0; } return l - 1; }), 1000);
    return () => clearInterval(t);
  }, [running]);
  return { left, running, start: () => { if (left > 0) setRunning(true); }, pause: () => setRunning(false), reset: () => { setRunning(false); setLeft(totalSec); }, total: totalSec };
}
export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function cue() {
  if ('vibrate' in navigator) navigator.vibrate([10, 60, 10]);
  if (UX2) { play('timer'); return; }
  try { const A = window.AudioContext; const c = new A(); const o = c.createOscillator(); const g = c.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.9); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 1); } catch { /* no audio */ }
}
/** QA 2026-12-08 (item 1): the digits ran onto the ring's arc - the ring is 76px and the inner disc 70px, and the
 *  font was sized from the character count alone, so «20:00» filled the whole circle. The width budget is 72% of the
 *  ring and the glyph widths are tabular (a digit is 0.6em, the colon 0.3em), so 5 digits and 6 digits both leave a
 *  clear margin inside the arc. */
function fontFor(size: number, text: string, big?: boolean): number {
  // measured on the live ring: every tabular character, the colon included, takes ~0.61em. The width budget is 66% of
  // the ring, which leaves ~8px of clear space between the digits and the arc at 390 and ~6px at 360, for five digits
  // («20:00») and six («130:15») alike.
  const em = [...text].length * 0.61 || 1;
  return Math.min(size * (big ? 0.26 : 0.3), (size * 0.66) / em);
}

export function TimerRing({ cd, size = 220, stroke = 10, light, big, compact }: { cd: ReturnType<typeof useCountdown>; size?: number; stroke?: number; light?: boolean; big?: boolean; compact?: boolean }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const frac = cd.total ? cd.left / cd.total : 0;
  const fg = light ? 'rgb(var(--gold))' : 'rgb(var(--brand))'; const bg = light ? 'rgb(var(--cream) / .18)' : 'rgb(var(--line))';
  return (
    /* Ibrahim via main 2026-12-07 (9:28pm): a compact ring sits beside its buttons in one row, so the cook-screen timer can be
       a single short line instead of a tall block that eats the step's room. */
    <div className={compact ? 'flex flex-row items-center gap-2' : 'flex flex-col items-center gap-4'}>
      <div className="relative" style={{ width: size, height: size }} role="timer" aria-label={fmt(cd.left)}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={bg} strokeWidth={stroke} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={fg} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
        </svg>
        <div className={`absolute inset-0 flex flex-col items-center justify-center tabular-nums ${light ? 'text-cream' : 'text-olive'}`} dir="ltr">
          {/* main 2026-12-04: the label was a fixed size, so «25:00» ran outside a 64px ring while «2:00» fitted.
              The digits are sized from the character count and the ring, so any length sits inside the same circle. */}
          {/* Ibrahim via main 2026-12-08 (12:56am): the number read as off-centre and the ring as tight. The digits are a
              full-width block centred by text-align (not by the flex box), so the colon in «20:00» cannot pull them sideways,
              and the ring is bigger (76 at 390, 66 at 360). */}
          <span className="block w-full text-center font-bold leading-none tabular-nums" style={{ fontSize: Math.round(fontFor(size, fmt(cd.left), big)) }}>{fmt(cd.left)}</span>
          {cd.left === 0 && <span className="mt-1 text-base" dir="rtl">{S.cook.timerDone}</span>}
        </div>
      </div>
      <div className={compact ? 'flex items-center gap-2' : 'flex gap-3'}>
        <button type="button" onClick={cd.running ? cd.pause : cd.start} className={`touch inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-5 font-bold leading-none ${light ? 'bg-golden text-goldink' : 'bg-olive text-cream'}`}>
          {(cd.running ? <Pause size={18} aria-hidden className="shrink-0" /> : <Play size={18} aria-hidden className="shrink-0" />)}{cd.running ? S.cook.pause : cd.left === 0 ? S.cook.reset : cd.left === cd.total ? S.cook.start : S.cook.resume}
        </button>
        {/* Ibrahim via main 2026-12-08 (12:55am): the reset arrow appears only after the timer has been started - before
            that it is a second button on a strip that should read as one. */}
        {(cd.running || cd.left !== cd.total) && <button type="button" onClick={cd.reset} aria-label={S.cook.reset} className={`touch flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 ${light ? 'border-cream/40 text-cream' : 'border-olive text-olive'}`}><RotateCcw size={18} aria-hidden /></button>}
      </div>
    </div>
  );
}
