import { Link, useNavigate } from 'react-router-dom';
import { t } from '@/lib/strings';
import { Button, Chip, Stepper } from '@/components/ui';
import { QuotaPill } from '@/components/recipe';
import { useRequest } from '@/features/recipe-generation/requestStore';
import type { RequestState } from '@/services/storage';

const meals: RequestState['mealType'][] = ['breakfast', 'lunch', 'dinner', 'snack', 'any'];
const levels: RequestState['difficulty'][] = ['easy', 'medium', 'any'];

export default function Home() {
  const r = useRequest();
  const nav = useNavigate();
  const { req } = r;
  return (
    <div className="flex flex-col gap-7 py-6">
      <section className="flex flex-col gap-3">
        <QuotaPill />
        <h1 className="text-4xl font-bold leading-tight text-primary">{t.home.headline}</h1>
        <p className="max-w-md text-lg text-text-soft">{t.home.sub}</p>
        <Link
          to="/ingredients"
          className="mt-1 inline-flex min-h-11 w-fit items-center rounded-md bg-primary px-6 py-3 font-semibold text-on-primary hover:bg-primary-hover"
        >
          {t.home.cta}
        </Link>
      </section>

      <section aria-labelledby="meal-h" className="flex flex-col gap-3">
        <h2 id="meal-h" className="font-bold">
          {t.meal.label}
        </h2>
        <div className="flex flex-wrap gap-2">
          {meals.map((m) => (
            <Chip key={m} selected={req.mealType === m} onClick={() => r.patch({ mealType: m })}>
              {t.meal[m]}
            </Chip>
          ))}
        </div>
      </section>

      <section aria-labelledby="sel-h" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="sel-h" className="font-bold">
            {t.selectedPreview.label}
          </h2>
          <Link
            to="/ingredients"
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
          >
            {t.selectedPreview.edit}
          </Link>
        </div>
        {req.selected.length === 0 ? (
          <p className="rounded-md border border-dashed border-border-strong p-4 text-text-soft">
            {t.selectedPreview.empty}
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2" data-testid="home-selected">
            {req.selected.map((i) => (
              <li
                key={i.id}
                className="rounded-full border border-border bg-surface px-3 py-1 text-[0.9375rem]"
              >
                {i.nameAr}
                {i.role === 'secondary' && (
                  <span className="ms-1 text-text-soft">({t.sel.secondaryTag})</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="serv-h" className="flex items-center justify-between gap-3">
        <h2 id="serv-h" className="font-bold">
          {t.servings}
        </h2>
        <Stepper
          label={t.servings}
          value={req.servings}
          min={1}
          max={12}
          onChange={(servings) => r.patch({ servings })}
        />
      </section>

      <section aria-labelledby="pref-h" className="flex flex-col gap-3">
        <h2 id="pref-h" className="font-bold">
          {t.prefs.label}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Chip selected={req.light} onClick={() => r.patch({ light: !req.light })}>
            {t.prefs.light}
          </Chip>
          <Chip selected={req.within30} onClick={() => r.patch({ within30: !req.within30 })}>
            {t.prefs.within30}
          </Chip>
        </div>
        <div role="group" aria-label={t.prefs.difficulty} className="flex flex-wrap items-center gap-2">
          <span className="text-text-soft">{t.prefs.difficulty}:</span>
          {levels.map((l) => (
            <Chip key={l} selected={req.difficulty === l} onClick={() => r.patch({ difficulty: l })}>
              {t.prefs[l]}
            </Chip>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <Button
          disabled={!r.hasMain}
          aria-describedby={r.hasMain ? undefined : 'why'}
          onClick={() => nav('/results')}
          className="w-full md:w-fit"
        >
          {t.suggest.cta}
        </Button>
        {!r.hasMain && (
          <p id="why" className="text-text-soft">
            {t.suggest.whyDisabled}
          </p>
        )}
      </section>

      <p className="pt-4 text-center text-sm text-text-soft">{t.credit}</p>
    </div>
  );
}
