import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, EmptyState } from '@/components/ui';
import { StepTimer } from '@/components/recipe';
import { cachedRecipe, cookStepOf, setCookStep } from '@/services/storage';
import { t } from '@/lib/strings';

interface WakeLockSentinelLike {
  release(): Promise<void>;
}
type NavigatorWithWakeLock = Navigator & {
  wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
};

/** Keeps the screen on while cooking. Feature-detected; silently absent where unsupported. */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const nav = navigator as NavigatorWithWakeLock;
    let lock: WakeLockSentinelLike | null = null;
    let gone = false;
    const acquire = () => {
      nav.wakeLock
        ?.request('screen')
        .then((l) => {
          if (gone) void l.release();
          else lock = l;
        })
        .catch(() => undefined);
    };
    acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release();
    };
  }, [active]);
}

export default function Cook() {
  const { id = '' } = useParams();
  const recipe = cachedRecipe(id);
  const [step, setStep] = useState(() => Math.min(cookStepOf(id), (recipe?.steps.length ?? 1) - 1));
  const [finished, setFinished] = useState(false);
  useWakeLock(!finished && !!recipe);

  useEffect(() => {
    if (recipe) setCookStep(id, step);
  }, [id, step, recipe]);

  if (!recipe) {
    return (
      <div className="py-10">
        <EmptyState title={t.detail.missing} hint={t.detail.missingHint} />
      </div>
    );
  }

  if (finished) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="text-3xl font-bold text-primary">{t.cook.finishedTitle}</h1>
        <p className="max-w-sm text-text-soft">{t.cook.finishedHint}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link to={`/recipe/${id}`} className="inline-flex min-h-11 items-center rounded-md border border-border-strong bg-surface px-6 font-semibold text-primary hover:bg-herb-tint">
            {t.cook.exit}
          </Link>
          <Link to="/" className="inline-flex min-h-11 items-center rounded-md bg-primary px-6 font-semibold text-on-primary hover:bg-primary-hover">
            {t.nav.home}
          </Link>
        </div>
      </div>
    );
  }

  const current = recipe.steps[step]!;
  const total = recipe.steps.length;
  const secs = current.timerSeconds ?? (current.durationMinutes ? current.durationMinutes * 60 : undefined);

  return (
    <div className="flex min-h-[70dvh] flex-col gap-6 py-6">
      <header className="flex items-center justify-between gap-3">
        <Link to={`/recipe/${id}`} className="inline-flex min-h-11 items-center px-2 font-semibold text-primary underline underline-offset-4">
          {t.cook.exit}
        </Link>
        <p className="font-bold" data-testid="cook-progress">
          {t.cook.stepOf(step + 1, total)}
        </p>
      </header>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-border">
        <div className="h-full bg-primary transition-all" style={{ width: `${((step + 1) / total) * 100}%` }} />
      </div>

      <p className="flex-1 text-2xl font-semibold leading-relaxed text-text" data-testid="cook-step">
        {current.instruction}
      </p>

      {secs ? (
        <div className="flex justify-center">
          <StepTimer key={`${id}-${step}`} seconds={secs} large />
        </div>
      ) : null}

      <nav className="flex items-center justify-between gap-2">
        <Button variant="secondary" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))} className="px-8" data-testid="cook-prev">
          {t.cook.prev}
        </Button>
        {step + 1 < total ? (
          <Button onClick={() => setStep((s) => Math.min(total - 1, s + 1))} className="px-8" data-testid="cook-next">
            {t.cook.next}
          </Button>
        ) : (
          <Button
            onClick={() => {
              setCookStep(id, 0);
              setFinished(true);
            }}
            className="px-8"
            data-testid="cook-finish"
          >
            {t.cook.finish}
          </Button>
        )}
      </nav>
    </div>
  );
}
