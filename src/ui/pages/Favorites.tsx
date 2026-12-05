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
import { stoveCardImage } from '../mock/images';
import { S } from '../strings/ar';

const ASPECTS = ['aspect-[4/5]', 'aspect-square', 'aspect-[3/4]', 'aspect-[5/6]'];
export default function Favorites() {
  const nav = useNavigate();
  const { favorites, toggle, state } = useFavorites();
  const list = state === 'empty' ? [] : favorites;
  return (
    <div className={`min-h-dvh pb-[150px]${UX2 ? ' dp' : ''}`}>
      {WORLD ? <TopBar title={S.favorites.title} onBack={() => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? nav(-1) : nav('/')} /> : (
        <header className="flex h-16 items-center justify-between ps-6 pe-4"><h1 className="text-[28px] font-bold">{S.favorites.title}</h1><GearButton /></header>
      )}
      {state === 'loading' ? (
        <div className="columns-2 gap-3 px-6 pt-2" aria-busy>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className={`mb-3 w-full break-inside-avoid rounded-card ${ASPECTS[i]}`} />)}</div>
      ) : state === 'error' ? <StateView icon={TriangleAlert} tone="tomato" title={S.errors.generic.title} text={S.errors.generic.text} action={S.common.retry} onAction={() => window.location.reload()} />
      : list.length === 0 ? <StateView icon={Heart} title={S.favorites.empty} text={S.favorites.emptyText} action={S.favorites.emptyAction} onAction={() => nav('/')} />
      : (
        <ul className="grid grid-cols-2 gap-2.5 px-4 pt-2">
          {list.map((r, i) => (
            <motion.li key={r.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }} className={`relative${UX2 ? ' dp-card' : ''}`}>
              <Link to={`/recipe/${r.id}`} className="block overflow-hidden rounded-[9px]">
                <div className="relative aspect-[4/3]">
                  {/* main 2026-12-05 (Ibrahim: «مفيش كلوش بدل الرسمة»): a saved dish shows the same drawing it shows on the
                      stove card. recipeImage answers the neutral cloche plate whenever a dish has no class drawing and no
                      honest photo - 322 of the 595 dishes have no class drawing yet, so the cloche was the common case here.
                      stoveCardImage keeps every honest photo and replaces only the cloche with the dish type's drawing. */}
                  <Photo src={stoveCardImage(r)} className="!absolute inset-0" layoutId={`photo-${r.id}`} />
                </div>
                {/* QA 2026-12-05: the name sat on the photo at 18px white over a pale dish - 1.02:1 - and the
                    clipped overlay pushed «80 دقيقة» past the card edge. The caption is a solid plate in flow
                    now: #5a3410 on #FFF8EC is 9.6:1, and a long name makes the card taller instead of spilling. */}
                <div className="bg-[#FFF8EC] px-2.5 py-2">
                  <p className="text-[17px] font-bold leading-[1.3] text-[#5a3410]">{r.name}</p>
                  <p className="mt-0.5 text-[13px] font-semibold text-[#7a4a1c]">{S.results.mins(r.totalTimeMinutes)}</p>
                </div>
              </Link>
              <div className="absolute end-1.5 top-1.5"><FavButton active light onClick={() => toggle(r)} /></div>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}
