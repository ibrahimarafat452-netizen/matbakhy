import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Cook-mode step timers (QA 2026-12-04): a timer belongs to the step, not to the screen that shows it.
 *  Leaving a step and coming back must show the time still counting - a 35 minute boil must not restart because the
 *  cook glanced at the next step. Each step keeps its own timer, a paused timer stays paused at the same time, and the
 *  end time is stored on the device so closing cook mode and reopening the recipe keeps it running. */
export type TimerState = { total: number; left: number; running: boolean; endAt: number };

const mem = new Map<string, TimerState>();
const key = (recipeId: string, step: number) => `cooktimer:${recipeId}:${step}`;

function read(k: string): TimerState | null {
  const m = mem.get(k);
  if (m) return m;
  try {
    const raw = localStorage.getItem(k);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<TimerState>;
    return typeof p?.total === 'number' && typeof p?.left === 'number' && typeof p?.running === 'boolean' && typeof p?.endAt === 'number'
      ? { total: p.total, left: p.left, running: p.running, endAt: p.endAt }
      : null;
  } catch { return null; }
}
function write(k: string, t: TimerState) {
  mem.set(k, t);
  try { localStorage.setItem(k, JSON.stringify(t)); } catch { /* private mode: the session copy still holds */ }
}
/** The time shown is always computed from the clock, never accumulated, so a gap (another step, a closed tab) is honest. */
const leftOf = (t: TimerState, now = Date.now()) => (t.running ? Math.max(0, Math.ceil((t.endAt - now) / 1000)) : Math.max(0, Math.round(t.left)));
const fresh = (total: number): TimerState => ({ total, left: total, running: false, endAt: 0 });

export function useStepTimer(recipeId: string, step: number, total: number, onDone?: () => void) {
  const k = key(recipeId, step);
  // the step is part of the state key: when the step changes the hook adopts that step's own timer while rendering,
  // so nothing is set from an effect (that pattern cascades a render and the lint rule forbids it).
  const [cell, setCell] = useState<{ k: string; t: TimerState }>(() => { const s = read(k); return { k, t: s && s.total === total ? s : fresh(total) }; });
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const st = useMemo<TimerState>(() => {
    if (cell.k === k && cell.t.total === total) return cell.t;
    const s = read(k);
    return s && s.total === total ? s : fresh(total);
  }, [cell, k, total]);
  const commit = useCallback((next: TimerState) => { write(k, next); setCell({ k, t: next }); }, [k]);
  useEffect(() => {
    if (!st.running) return;
    const id = setInterval(() => {
      const left = leftOf(st);
      const next: TimerState = left > 0 ? { ...st, left } : { ...st, left: 0, running: false, endAt: 0 };
      write(k, next);
      setCell({ k, t: next });
      if (left <= 0) done.current?.();
    }, 1000);
    return () => clearInterval(id);
  }, [st, k]);
  return {
    left: leftOf(st), running: st.running, total: st.total,
    start: () => { const l = leftOf(st); if (l > 0) commit({ ...st, left: l, running: true, endAt: Date.now() + l * 1000 }); },
    pause: () => commit({ ...st, left: leftOf(st), running: false, endAt: 0 }),
    reset: () => commit(fresh(st.total)),
  };
}
