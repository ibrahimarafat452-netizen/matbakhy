import { Heart, TriangleAlert } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { GearButton, TopBar } from '../components/layout/TopBar';
import { UX2, WORLD } from '../components/world/worldFlag';
import '../components/ux2/daftarPages.css';
import { FavButton } from '../components/recipe/parts';
import { Photo } from '../components/ui/Photo';
import { Skeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { useFavorites } from '../hooks/useFavorites';
import { recipeImage } from '../mock/images';
import { S } from '../strings/ar';

const ASPECTS = ['aspect-[4/5]', 'aspect-square', 'aspect-[3/4]', 'aspect-[5/6]'];
export default function Favorites() {
  const nav = useNavigate();
  const { favorites, toggle, state } = useFavorites();
  const list = state === 'empty' ? [] : favorites;
  return (
    <div className={`min-h-dvh pb-[150px]${UX2 ? ' dp' : ''}`}>
      {WORLD ? <TopBar title={S.favorites.title} onBack={() => nav('/settings')} /> : (
        <header className="flex h-16 items-center justify-between ps-6 pe-4"><h1 className="text-[28px] font-bold">{S.favorites.title}</h1><GearButton /></header>
      )}
      {state === 'loading' ? (
        <div className="columns-2 gap-3 px-6 pt-2" aria-busy>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className={`mb-3 w-full break-inside-avoid rounded-card ${ASPECTS[i]}`} />)}</div>
      ) : state === 'error' ? <StateView icon={TriangleAlert} tone="tomato" title={S.errors.generic.title} text={S.errors.generic.text} action={S.common.retry} onAction={() => window.location.reload()} />
      : list.length === 0 ? <StateView icon={Heart} title={S.favorites.empty} text={S.favorites.emptyText} action={S.favorites.emptyAction} onAction={() => nav('/')} />
      : (
        <ul className="grid grid-cols-2 gap-3 px-6 pt-2">
          {list.map((r, i) => (
            <motion.li key={r.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }} className={`relative${UX2 ? ' dp-card' : ''}`}>
              <Link to={`/recipe/${r.id}`} className="block overflow-hidden rounded-card">
                <div className={`relative aspect-[4/5]`}>
                  <Photo src={recipeImage(r)} className="!absolute inset-0" layoutId={`photo-${r.id}`} />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-3 pt-14"><p className="text-lg font-bold leading-snug text-white">{r.name}</p><p className="text-[15px] text-white/85">{S.results.mins(r.totalTimeMinutes)}</p></div>
                </div>
              </Link>
              <div className="absolute end-1 top-1"><FavButton active light onClick={() => toggle(r)} /></div>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}
