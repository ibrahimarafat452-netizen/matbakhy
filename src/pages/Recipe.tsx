import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, Heart, Share2 } from 'lucide-react';
import { EmptyState, Stepper, useToast } from '@/components/ui';
import { StepTimer } from '@/components/recipe';
import { cachedRecipe, checkedOf, cookStepOf, isFavorite, recordHistory, toggleCheck, toggleFavorite } from '@/services/storage';
import { dishImage } from '@/lib/recipes/images';
import { recipeShareText, shareText } from '@/lib/recipes/share';
import { formatQuantity, scaleRecipe, TO_TASTE } from '@/lib/recipe-engine';
import { t } from '@/lib/strings';

export default function RecipePage() {
  const { id = '' } = useParams();
  const toast = useToast();
  const base = cachedRecipe(id);
  const [target, setTarget] = useState(() => base?.servings ?? 2);
  const [fav, setFav] = useState(() => isFavorite(id));
  const [checked, setChecked] = useState<number[]>(() => checkedOf(id));
  const scaled = useMemo(() => (base ? scaleRecipe(base, target) : undefined), [base, target]);
  // Opening a recipe records it in the history (once per id per mount).
  const recorded = useRef('');
  useEffect(() => {
    if (base && recorded.current !== base.id) {
      recorded.current = base.id;
      recordHistory(base);
    }
  }, [base]);

  if (!base || !scaled) {
    return (
      <div className="py-10">
        <EmptyState title={t.detail.missing} hint={t.detail.missingHint} />
      </div>
    );
  }

  const toggleFav = () => {
    const on = toggleFavorite(base);
    setFav(on);
    toast(on ? t.fav.added : t.fav.removed, 'success');
  };
  const share = async () => {
    const out = await shareText(base.name, recipeShareText(scaled));
    if (out === 'copied') toast(t.detail.shareCopied, 'success');
  };
  const needsAdd = base.matchStatus === 'needs_small_addition';

  return (
    <div className="flex flex-col gap-6 py-6">
      <header className="relative flex flex-col items-center gap-2 text-center">
        <span className="grid size-36 place-items-center rounded-full bg-bg">
          <img src={dishImage(base.dishType, base.name)} alt="" className="size-28" />
        </span>
        <h1 className="text-2xl font-bold text-text">{base.name}</h1>
        <p className="max-w-md text-text-soft">{base.description}</p>
        <div className="absolute end-0 top-0 flex gap-1">
          <button
            type="button"
            aria-label={fav ? t.fav.remove : t.fav.add}
            aria-pressed={fav}
            data-testid="fav-toggle"
            onClick={toggleFav}
            className="grid size-11 place-items-center rounded-full text-primary hover:bg-herb-tint"
          >
            <Heart aria-hidden size={22} fill={fav ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            aria-label={t.detail.share}
            onClick={() => void share()}
            className="grid size-11 place-items-center rounded-full text-primary hover:bg-herb-tint"
          >
            <Share2 aria-hidden size={20} />
          </button>
        </div>
      </header>

      <p className="flex items-center justify-center gap-3 text-sm text-text-soft">
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden size={14} />
          {t.results.minutes(base.totalTimeMinutes)}
        </span>
        <span>{t.prefs[base.difficulty]}</span>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${needsAdd ? 'bg-golden-tint text-golden-ink' : 'bg-herb-tint text-herb-ink'}`}
        >
          {needsAdd ? t.results.matchAdd : t.results.matchFull}
        </span>
      </p>

      <section aria-label={t.servings} className="flex items-center justify-center gap-3">
        <span className="font-semibold">{t.servings}</span>
        <Stepper label={t.servings} value={target} min={1} max={12} onChange={setTarget} />
      </section>

      <section aria-labelledby="ings-h" className="flex flex-col gap-2">
        <h2 id="ings-h" className="text-xl font-bold">
          {t.detail.ingredients}
        </h2>
        <ul className="flex flex-col gap-1" data-testid="ingredients-list">
          {scaled.ingredients.map((ing, i) => (
            <li key={i}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-herb-tint">
                <input
                  type="checkbox"
                  checked={checked.includes(i)}
                  onChange={() => setChecked(toggleCheck(id, i))}
                  className="size-5 accent-primary"
                />
                <span className={checked.includes(i) ? 'text-text-soft line-through' : ''}>
                  {ing.name}: {ing.quantity == null ? TO_TASTE : formatQuantity(ing.quantity, ing.unit)}
                  {ing.note ? ` — ${ing.note}` : ''}
                </span>
                {ing.optional && (
                  <span className="rounded-full bg-golden-tint px-2 py-0.5 text-xs font-bold text-golden-ink">{t.detail.optional}</span>
                )}
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps-h" className="flex flex-col gap-3">
        <h2 id="steps-h" className="text-xl font-bold">
          {t.detail.steps}
        </h2>
        <ol className="flex flex-col gap-3">
          {base.steps.map((s) => {
            const secs = s.timerSeconds ?? (s.durationMinutes ? s.durationMinutes * 60 : undefined);
            return (
              <li key={s.order} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
                <div className="flex items-start gap-3">
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-bold text-on-primary">
                    {s.order}
                  </span>
                  <p className="pt-1">
                    {s.instruction}
                    {s.durationMinutes ? <span className="text-text-soft"> {t.detail.stepMinutes(s.durationMinutes)}</span> : null}
                  </p>
                </div>
                {secs ? <StepTimer seconds={secs} /> : null}
              </li>
            );
          })}
        </ol>
      </section>

      <Link
        to={`/cook/${id}`}
        data-testid="start-cook"
        className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-6 text-lg font-semibold text-on-primary hover:bg-primary-hover"
      >
        {cookStepOf(id) > 0 ? t.detail.resumeCook : t.detail.startCook}
      </Link>
    </div>
  );
}
