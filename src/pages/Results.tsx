import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { Button, ErrorState, Stepper, useToast } from '@/components/ui';
import { LoadingRecipes, QuotaPill, RecipeCard } from '@/components/recipe';
import { useGeneration } from '@/features/recipe-generation/generationStore';
import { useRequest } from '@/features/recipe-generation/requestStore';
import { isFavorite, toggleFavorite } from '@/services/storage';
import { resultsShareText, shareText } from '@/lib/recipes/share';
import { t } from '@/lib/strings';
import type { ApiError } from '@/lib/api/client';
import type { Recipe } from '@/lib/recipe-engine/schema';

const cairoTime = (epochSec: number) =>
  new Date(epochSec * 1000).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' });

function GenError({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const code = error.code;
  if (code === 'NO_VALID_RECIPES') {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <h2 className="text-2xl font-bold text-text">{t.genError.NO_VALID_RECIPES.title}</h2>
        <p className="max-w-sm text-text-soft">{t.genError.NO_VALID_RECIPES.hint}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link to="/ingredients" className="inline-flex min-h-11 items-center rounded-md bg-primary px-6 font-semibold text-on-primary hover:bg-primary-hover">
            {t.genError.NO_VALID_RECIPES.addCta}
          </Link>
          <Link to="/" className="inline-flex min-h-11 items-center rounded-md border border-border-strong bg-surface px-6 font-semibold text-primary hover:bg-herb-tint">
            {t.genError.NO_VALID_RECIPES.relaxCta}
          </Link>
        </div>
      </div>
    );
  }
  if (code === 'RATE_LIMITED') {
    const hint = error.quota ? t.genError.RATE_LIMITED.hint(cairoTime(error.quota.resetAt)) : t.api.quotaHint;
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <h2 className="text-2xl font-bold text-text">{t.genError.RATE_LIMITED.title}</h2>
        <p className="max-w-sm text-text-soft">{hint}</p>
        <QuotaPill />
        <Link to="/favorites" className="inline-flex min-h-11 items-center rounded-md bg-primary px-6 font-semibold text-on-primary hover:bg-primary-hover">
          {t.genError.RATE_LIMITED.savedCta}
        </Link>
      </div>
    );
  }
  const copy =
    code === 'NETWORK'
      ? t.genError.NETWORK
      : code === 'AI_TIMEOUT'
        ? t.genError.AI_TIMEOUT
        : code === 'INVALID_REQUEST'
          ? t.genError.INVALID_REQUEST
          : t.genError.AI_UNAVAILABLE;
  return (
    <div className="py-6">
      <ErrorState title={copy.title} hint={copy.hint} onRetry={onRetry} />
    </div>
  );
}

export default function Results() {
  const r = useRequest();
  const g = useGeneration();
  const nav = useNavigate();
  const toast = useToast();
  const [sv, setSv] = useState(r.req.servings);
  const [favs, setFavs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (g.state.status === 'idle') {
      if (r.hasMain) g.generate(r.req);
      else nav('/ingredients');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (g.swapError) toast(g.swapError.hint || t.error.hint, 'error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.swapError]);

  const toggleFav = (recipe: Recipe) => {
    const on = toggleFavorite(recipe);
    setFavs((f) => ({ ...f, [recipe.id]: on }));
    toast(on ? t.fav.added : t.fav.removed, 'success');
  };

  const shareAll = async () => {
    if (g.state.status !== 'success') return;
    const out = await shareText(t.results.title, resultsShareText(g.state.recipes.map((x) => x.name)));
    if (out === 'copied') toast(t.results.shareCopied, 'success');
  };

  if (g.state.status === 'loading') return <LoadingRecipes onCancel={() => { g.cancel(); nav('/'); }} />;
  if (g.state.status === 'error') return <GenError error={g.state.error} onRetry={g.retry} />;
  if (g.state.status !== 'success') return <LoadingRecipes onCancel={() => nav('/')} />;

  const recipes = g.state.recipes;
  return (
    <div className="flex flex-col gap-5 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-primary">{t.results.title}</h1>
        <QuotaPill />
      </div>

      <div className="flex flex-col gap-4">
        {recipes.map((recipe) => (
          <RecipeCard
            key={recipe.id}
            recipe={recipe}
            swapping={g.swapping.includes(recipe.id)}
            fav={favs[recipe.id] ?? isFavorite(recipe.id)}
            onSwap={() => g.swap(recipe.id)}
            onToggleFav={() => toggleFav(recipe)}
          />
        ))}
      </div>

      <section aria-label={t.results.changeServings} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <span className="font-semibold">{t.results.changeServings}</span>
          <Stepper label={t.results.changeServings} value={sv} min={1} max={12} onChange={setSv} />
        </div>
        <Button
          variant="secondary"
          disabled={sv === r.req.servings}
          onClick={() => {
            r.patch({ servings: sv });
            g.generate({ ...r.req, servings: sv });
          }}
        >
          {t.results.rerun}
        </Button>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Button className="flex-1" onClick={g.suggestOthers} data-testid="suggest-others">
          {t.results.suggestOthers}
        </Button>
        <button
          type="button"
          aria-label={t.results.share}
          onClick={() => void shareAll()}
          className="grid size-11 place-items-center rounded-md border border-border-strong bg-surface text-primary hover:bg-herb-tint"
        >
          <Share2 aria-hidden size={20} />
        </button>
        <Link to="/ingredients" className="inline-flex min-h-11 items-center px-3 font-semibold text-primary underline underline-offset-4">
          {t.selectedPreview.edit}
        </Link>
      </div>
    </div>
  );
}
