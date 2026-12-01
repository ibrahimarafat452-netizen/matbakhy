import { useReducer } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { Button, EmptyState, useToast } from '@/components/ui';
import { favoritesStore, toggleFavorite } from '@/services/storage';
import { dishImage } from '@/lib/recipes/images';
import { t } from '@/lib/strings';

/** Saved recipes: full data stored locally, so every row opens offline. */
export default function Favorites() {
  const [v, bump] = useReducer((n: number) => n + 1, 0);
  const toast = useToast();
  void v;
  const favs = Object.values(favoritesStore.load());

  if (!favs.length) {
    return (
      <EmptyState
        title={t.favPage.emptyTitle}
        hint={t.favPage.emptyHint}
        action={
          <Link to="/ingredients">
            <Button>{t.favPage.emptyCta}</Button>
          </Link>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-3 py-6">
      <h1 className="text-2xl font-bold">{t.nav.favorites}</h1>
      <ul className="flex flex-col gap-3" data-testid="favorites-list">
        {favs.map((r) => (
          <li key={r.id} className="flex items-center gap-2 rounded-lg border border-border bg-surface p-3">
            <Link to={`/recipe/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-bg">
                <img src={dishImage(r.dishType, r.name)} alt="" className="size-11" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-bold text-text">{r.name}</span>
                <span className="text-sm text-text-soft">
                  {t.results.minutes(r.totalTimeMinutes)} • {t.prefs[r.difficulty]}
                </span>
              </span>
            </Link>
            <button
              type="button"
              aria-label={t.favPage.remove(r.name)}
              onClick={() => {
                toggleFavorite(r);
                toast(t.favPage.removedToast, 'success');
                bump();
              }}
              className="grid size-11 shrink-0 place-items-center rounded-full text-primary hover:bg-herb-tint"
            >
              <Heart aria-hidden size={20} fill="currentColor" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
