import { Check, Clock, Gauge, Heart, Plus, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import type { Recipe } from '../../contract';
import { S } from '../../strings/ar';
import { Pill } from '../ui/Chip';
import { IconButton } from '../ui/Button';

export function MatchBadge({ recipe, ingredientNames }: { recipe: Recipe; ingredientNames?: string[] }) {
  const full = recipe.matchStatus === 'fully_matched';
  const [open, setOpen] = useState(false);
  const extra = (ingredientNames?.length ? ingredientNames : recipe.optionalAdditions).join('، ');
  const why = full ? S.results.fullWhy : S.results.partialWhy(extra || '—');
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} className="touch -my-2 flex items-center py-2">
        <Pill className={full ? 'bg-olive-100 text-olive' : 'bg-golden-100 text-ink'}>{full ? <Check size={15} aria-hidden /> : <Plus size={15} aria-hidden />}{full ? S.results.matchFull : S.results.matchPartial}</Pill>
      </button>
      <AnimatePresence initial={false}>
        {open && <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden text-[15px] leading-snug opacity-90">{why}</motion.p>}
      </AnimatePresence>
    </div>
  );
}
export function MetaRow({ recipe, servings, className = '' }: { recipe: Recipe; servings: number; className?: string }) {
  const items = [{ I: Clock, t: S.results.mins(recipe.totalTimeMinutes) }, { I: Gauge, t: S.results.difficulty[recipe.difficulty] }, { I: Users, t: S.results.servings(servings) }];
  return <ul className={`flex flex-nowrap items-center gap-x-3 whitespace-nowrap text-sm ${className}`}>{items.map(({ I, t }) => <li key={t} className="flex items-center gap-1.5"><I size={16} aria-hidden />{t}</li>)}</ul>;
}
export function FavButton({ active, onClick, light, className = '' }: { active: boolean; onClick: () => void; light?: boolean; className?: string }) {
  return (
    <IconButton label={active ? S.toast.favRemoved : S.results.save} pressed={active} onClick={onClick} className={`${light ? 'bg-black/25 text-white backdrop-blur-sm' : 'bg-surface/90 text-olive'} ${className}`}>
      <motion.span key={String(active)} initial={{ scale: 0.6 }} animate={{ scale: [0.6, 1.3, 1] }} transition={{ duration: 0.35 }} className="flex">
        <Heart size={22} aria-hidden fill={active ? '#C9664B' : 'none'} stroke={active ? '#C9664B' : 'currentColor'} />
      </motion.span>
    </IconButton>
  );
}
export const UNIT_AR: Record<string, string> = { g: 'جرام', kg: 'كيلو', ml: 'مل', l: 'لتر', cup: 'كوباية', tbsp: 'معلقة كبيرة', tsp: 'معلقة صغيرة', piece: 'حبة', clove: 'فص', pinch: 'رشة', can: 'علبة', bunch: 'حزمة', handful: 'حفنة', none: '' };
export function qtyText(q: number | null, unit: string | null) {
  if (q == null && !unit) return '';
  const u = unit ? UNIT_AR[unit] ?? '' : '';
  return [q ?? '', u].filter((x) => x !== '').join(' ');
}
