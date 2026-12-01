import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { t } from '@/lib/strings';

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** In-page countdown timer for a recipe step. Visual + aria-live completion, no sound. */
export function StepTimer({ seconds, large = false }: { seconds: number; large?: boolean }) {
  const [remaining, setRemaining] = useState(seconds);
  const [running, setRunning] = useState(false);
  const iv = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (iv.current) clearInterval(iv.current);
    iv.current = null;
    setRunning(false);
  };
  useEffect(() => stop, []);
  // Reset when a different duration is supplied (derived-state reset during render, not an effect).
  const [prevSeconds, setPrevSeconds] = useState(seconds);
  if (prevSeconds !== seconds) {
    setPrevSeconds(seconds);
    setRemaining(seconds);
    setRunning(false);
  }
  useEffect(() => {
    if (!running) return;
    iv.current = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          stop();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return stop;
  }, [running]);
  const done = remaining === 0;
  return (
    <div
      data-testid="step-timer"
      className={`flex items-center gap-3 rounded-lg border border-border bg-surface px-4 ${large ? 'py-3' : 'py-2'}`}
    >
      <output
        aria-live="polite"
        className={`font-bold tabular-nums ${large ? 'text-3xl' : 'text-xl'} ${done ? 'text-error' : 'text-primary'}`}
      >
        {fmt(remaining)}
      </output>
      {done ? (
        <p role="status" className="font-bold text-error">
          {t.cook.timerDone}
        </p>
      ) : (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 font-semibold text-primary hover:bg-herb-tint"
          >
            {running ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
            {running ? t.cook.pauseTimer : t.cook.startTimer}
          </button>
          {remaining !== seconds && (
            <button
              type="button"
              aria-label={t.cook.resetTimer}
              onClick={() => {
                stop();
                setRemaining(seconds);
              }}
              className="grid size-11 place-items-center rounded-full text-primary hover:bg-herb-tint"
            >
              <RotateCcw aria-hidden size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
