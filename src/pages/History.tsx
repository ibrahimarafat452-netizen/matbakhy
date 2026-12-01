import { useReducer, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { Button, EmptyState, useToast } from '@/components/ui';
import { clearHistory, historyStore, removeHistory, type HistoryEntry } from '@/services/storage';
import { dishImage } from '@/lib/recipes/images';
import { t } from '@/lib/strings';

const cairoDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
function dayLabel(at: number, now: Date): string {
  const d = new Date(at);
  if (cairoDay(d) === cairoDay(now)) return t.historyPage.today;
  if (cairoDay(d) === cairoDay(new Date(now.getTime() - 86_400_000))) return t.historyPage.yesterday;
  return d.toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long' });
}
/** Newest-first entries grouped by Cairo calendar day, preserving order. */
function group(entries: HistoryEntry[]): { label: string; items: HistoryEntry[] }[] {
  const now = new Date();
  const out: { label: string; items: HistoryEntry[] }[] = [];
  for (const e of entries) {
    const label = dayLabel(e.at, now);
    const last = out[out.length - 1];
    if (last && last.label === label) last.items.push(e);
    else out.push({ label, items: [e] });
  }
  return out;
}

/** Recently opened recipes, date-grouped, fully stored so they open offline. */
export default function History() {
  const [v, bump] = useReducer((n: number) => n + 1, 0);
  const [confirming, setConfirming] = useState(false);
  const toast = useToast();
  void v;
  const entries = historyStore.load();

  if (!entries.length) {
    return <EmptyState title={t.historyPage.emptyTitle} hint={t.historyPage.emptyHint} />;
  }
  return (
    <div className="flex flex-col gap-4 py-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t.historyPage.title}</h1>
        {confirming ? (
          <span className="flex items-center gap-2">
            <span className="text-sm text-error">{t.historyPage.clearConfirm}</span>
            <Button
              variant="danger"
              data-testid="history-clear-confirm"
              onClick={() => {
                clearHistory();
                toast(t.historyPage.clearedToast, 'success');
                setConfirming(false);
                bump();
              }}
            >
              {t.common.done}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              {t.common.cancel}
            </Button>
          </span>
        ) : (
          <Button variant="ghost" data-testid="history-clear" onClick={() => setConfirming(true)}>
            {t.historyPage.clearAll}
          </Button>
        )}
      </div>
      {group(entries).map((g) => (
        <section key={g.label} aria-label={g.label} className="flex flex-col gap-2">
          <h2 className="text-sm font-bold text-text-soft">{g.label}</h2>
          <ul className="flex flex-col gap-2">
            {g.items.map((e) => (
              <li key={e.recipe.id} className="flex items-center gap-2 rounded-lg border border-border bg-surface p-3" data-testid="history-row">
                <Link to={`/recipe/${e.recipe.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid size-14 shrink-0 place-items-center rounded-full bg-bg">
                    <img src={dishImage(e.recipe.dishType, e.recipe.name)} alt="" className="size-11" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-bold text-text">{e.recipe.name}</span>
                    <span className="text-sm text-text-soft">{t.results.minutes(e.recipe.totalTimeMinutes)}</span>
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label={t.historyPage.remove(e.recipe.name)}
                  data-testid="history-remove"
                  onClick={() => {
                    removeHistory(e.recipe.id);
                    bump();
                  }}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-text-soft hover:bg-herb-tint hover:text-primary"
                >
                  <X aria-hidden size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
