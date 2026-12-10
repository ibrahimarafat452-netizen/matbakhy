import { RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { Recipe } from '../../contract';
import { recipeImage } from '../../mock/images';
import { S } from '../../strings/ar';
import { Photo } from '../ui/Photo';
import { Skeleton } from '../ui/Skeleton';
import { FavButton, HealthBadge, MatchBadge, MetaRow } from './parts';

interface CardProps { recipe: Recipe; servings: number; fav: boolean; onFav: () => void; onSwap: () => void; swapping: boolean; onOpen?: () => void; index?: number }

function SwapButton({ onClick, light }: { onClick: () => void; light?: boolean }) {
  return (
    <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.97 }} className={`touch inline-flex h-12 items-center gap-1.5 rounded-full px-4 text-[15px] font-bold ${light ? 'bg-black/30 text-white backdrop-blur-sm' : 'border border-line bg-surface text-olive'}`}>
      <RefreshCw size={16} aria-hidden />{S.results.swap}
    </motion.button>
  );
}
export function HeroRecipeCard({ recipe, servings, fav, onFav, onSwap, swapping, onOpen }: CardProps) {
  if (swapping) return <Skeleton className="aspect-[4/5] w-full rounded-card" />;
  return (
    <motion.article key={recipe.id} initial={{ opacity: 0, rotateY: -12, y: 12 }} animate={{ opacity: 1, rotateY: 0, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 26 }} className="relative overflow-hidden rounded-card bg-olive">
      <div className="relative aspect-[4/5]">
        <Photo src={recipeImage(recipe)} alt="" layoutId={`photo-${recipe.id}`} className="!absolute inset-0" eager />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1d2a1d] via-[#1d2a1d]/55 to-transparent" />
        <Link to={`/recipe/${recipe.id}`} onClick={onOpen} className="absolute inset-0 z-0" aria-label={recipe.name} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-start gap-2 p-6 text-white">
          <div className="pointer-events-auto"><MatchBadge recipe={recipe} /></div>
          <HealthBadge id={recipe.id} />
          <h2 className="text-[34px] font-bold leading-[1.15] tracking-tight">{recipe.name}</h2>
          <p className="line-clamp-1 text-base text-white/85">{recipe.description}</p>
          <MetaRow recipe={recipe} servings={servings} className="text-white/90" />
        </div>
      </div>
      <div className="absolute start-3 top-3 z-20"><FavButton active={fav} onClick={onFav} light /></div>
      <div className="absolute end-3 top-3 z-20"><SwapButton onClick={onSwap} light /></div>
    </motion.article>
  );
}
export function CompactRecipeCard({ recipe, servings, fav, onFav, onSwap, swapping, onOpen }: CardProps) {
  if (swapping) return (
    <div className="flex items-center gap-4 rounded-card border border-line bg-surface p-4"><Skeleton className="h-24 w-24 shrink-0 rounded-full" /><div className="flex-1 space-y-3"><Skeleton className="h-5 w-3/4 rounded-full" /><Skeleton className="h-4 w-full rounded-full" /><Skeleton className="h-4 w-1/2 rounded-full" /></div></div>
  );
  return (
    <motion.article key={recipe.id} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }} className="relative rounded-card border border-line bg-surface p-4">
      <Link to={`/recipe/${recipe.id}`} onClick={onOpen} className="flex items-start gap-4">
        <Photo src={recipeImage(recipe)} alt="" layoutId={`photo-${recipe.id}`} className="h-24 w-24 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-1 pe-12">
          <h2 className="text-xl font-bold leading-snug">{recipe.name}</h2>
          <p className="line-clamp-2 text-base text-ink-soft">{recipe.description}</p>
        </div>
      </Link>
      <MetaRow recipe={recipe} servings={servings} className="mt-3 text-ink-soft" />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-ink"><MatchBadge recipe={recipe} /></div>
        <HealthBadge id={recipe.id} />
        <SwapButton onClick={onSwap} />
      </div>
      <div className="absolute end-2 top-2"><FavButton active={fav} onClick={onFav} className="bg-transparent" /></div>
    </motion.article>
  );
}
