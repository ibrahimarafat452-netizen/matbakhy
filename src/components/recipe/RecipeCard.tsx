import { Link } from 'react-router-dom';
import { Clock, Heart, RefreshCw, Users } from 'lucide-react';
import { Button, Skeleton } from '@/components/ui';
import { dishImage } from '@/lib/recipes/images';
import { t } from '@/lib/strings';
import type { Recipe } from '@/lib/recipe-engine/schema';

export function RecipeCard({
  recipe,
  swapping,
  fav,
  onSwap,
  onToggleFav,
}: {
  recipe: Recipe;
  swapping: boolean;
  fav: boolean;
  onSwap: () => void;
  onToggleFav: () => void;
}) {
  if (swapping) {
    return (
      <div data-testid="card-swapping" className="rounded-xl border border-border bg-surface p-4" aria-busy="true" aria-label={t.results.swapping}>
        <Skeleton className="mx-auto size-28 rounded-full" />
        <Skeleton className="mx-auto mt-3 h-5 w-2/3" />
        <Skeleton className="mx-auto mt-2 h-4 w-full" />
        <Skeleton className="mx-auto mt-2 h-4 w-5/6" />
        <p className="mt-3 text-center text-sm text-text-soft">{t.results.swapping}</p>
      </div>
    );
  }
  const needsAdd = recipe.matchStatus === 'needs_small_addition';
  return (
    <article data-testid="recipe-card" className="relative flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
      <button
        type="button"
        aria-label={fav ? t.fav.remove : t.fav.add}
        aria-pressed={fav}
        data-testid="fav-toggle"
        onClick={onToggleFav}
        className="absolute end-3 top-3 grid size-11 place-items-center rounded-full text-primary hover:bg-herb-tint"
      >
        <Heart aria-hidden size={20} fill={fav ? 'currentColor' : 'none'} />
      </button>
      <Link to={`/recipe/${recipe.id}`} className="flex flex-col items-center gap-2 text-center">
        <span className="grid size-28 place-items-center rounded-full bg-bg">
          <img src={dishImage(recipe.dishType, recipe.name)} alt="" className="size-20" loading="lazy" />
        </span>
        <h3 className="text-lg font-bold text-text">{recipe.name}</h3>
        <p className="text-sm text-text-soft">{recipe.description}</p>
      </Link>
      <p className="flex items-center justify-center gap-3 text-sm text-text-soft">
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden size={14} />
          {t.results.minutes(recipe.totalTimeMinutes)}
        </span>
        <span>{t.prefs[recipe.difficulty]}</span>
        <span className="inline-flex items-center gap-1">
          <Users aria-hidden size={14} />
          {t.results.people(recipe.servings)}
        </span>
      </p>
      <p className="flex flex-col items-center gap-1">
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${needsAdd ? 'bg-golden-tint text-golden-ink' : 'bg-herb-tint text-herb-ink'}`}
        >
          {needsAdd ? t.results.matchAdd : t.results.matchFull}
        </span>
        {needsAdd && recipe.optionalAdditions.length > 0 && (
          <span className="text-xs text-text-soft">{t.results.addNote(recipe.optionalAdditions.join('، '))}</span>
        )}
      </p>
      <Button variant="secondary" className="mt-1 w-full" onClick={onSwap} data-testid="swap-btn">
        <RefreshCw aria-hidden size={16} />
        {t.results.swap}
      </Button>
    </article>
  );
}
