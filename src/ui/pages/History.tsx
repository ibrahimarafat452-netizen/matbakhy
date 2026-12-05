import { Clock, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { GearButton, TopBar } from '../components/layout/TopBar';
import { UX2, WORLD } from '../components/world/worldFlag';
import '../components/ux2/daftarPages.css';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/Dialog';
import { Photo } from '../components/ui/Photo';
import { Skeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { useHistory } from '../hooks/useHistory';
import { useStore } from '../app/store';
import { clockTime, dayGroup } from '../lib';
import { stoveCardImage } from '../mock/images';
import { S } from '../strings/ar';

export default function History() {
  const nav = useNavigate();
  const { history, remove, clear, state } = useHistory();
  const { pushToast } = useStore();
  const [confirm, setConfirm] = useState(false);
  const list = state === 'empty' ? [] : history;
  const groups = (['today', 'yesterday', 'older'] as const).map((g) => ({ g, items: list.filter((h) => dayGroup(h.at) === g) })).filter((x) => x.items.length);
  return (
    <div className={`min-h-dvh pb-[150px]${UX2 ? ' dp' : ''}`}>
      {WORLD ? <TopBar title={S.history.title} onBack={() => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? nav(-1) : nav('/')} /> : (
        <header className="flex h-16 items-center justify-between ps-6 pe-4"><h1 className="text-[28px] font-bold">{S.history.title}</h1><GearButton /></header>
      )}
      {state === 'loading' ? (
        <div className="space-y-3 px-6 pt-2" aria-busy>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-card" />)}</div>
      ) : state === 'error' ? <StateView icon={TriangleAlert} tone="tomato" title={S.errors.generic.title} text={S.errors.generic.text} action={S.common.retry} onAction={() => window.location.reload()} />
      : list.length === 0 ? <StateView icon={Clock} title={S.history.empty} text={S.history.emptyText} action={S.favorites.emptyAction} onAction={() => nav('/')} />
      : (
        <div className="px-6">
          {groups.map(({ g, items }) => (
            <section key={g} className="mt-6 first:mt-2" aria-label={S.history[g]}>
              <h2 className={`section-title mb-3${UX2 ? ' dp-day' : ''}`}>{S.history[g]}</h2>
              <ul className="space-y-3">
                <AnimatePresence initial={false}>
                  {items.map((h) => (
                    <motion.li key={h.recipe.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40 }} className={`flex items-center gap-3 rounded-card border border-line bg-surface p-3${UX2 ? ' dp-row' : ''}`}>
                      <Link to={`/recipe/${h.recipe.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                        {/* main 2026-12-05: same resolver as the favourites card and the stove card, so a cooked dish shows its own
                            drawing instead of the neutral cloche whenever it has one. */}
                        <Photo src={stoveCardImage(h.recipe)} className="h-16 w-16 shrink-0 rounded-full" />
                        <div className="min-w-0"><p className="line-clamp-2 text-lg font-bold leading-snug">{h.recipe.name}</p><p className="text-[15px] text-ink-soft">{clockTime(h.at)} · {S.results.mins(h.recipe.totalTimeMinutes)}</p></div>
                      </Link>
                      <IconButton label={`${S.common.delete} ${h.recipe.name}`} onClick={() => { remove(h.recipe.id); pushToast(S.history.deleted); }} className="text-ink-soft hover:bg-tomato-100 hover:text-tomato-700"><Trash2 size={20} aria-hidden /></IconButton>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          ))}
          <Button variant="outline" className="mt-8 w-full" onClick={() => setConfirm(true)}>{S.history.clearAll}</Button>
        </div>
      )}
      <ConfirmDialog open={confirm} title={S.history.clearTitle} text={S.history.clearText} confirmLabel={S.common.delete} danger onConfirm={clear} onClose={() => setConfirm(false)} />
    </div>
  );
}
