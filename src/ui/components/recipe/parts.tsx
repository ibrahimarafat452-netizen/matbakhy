import { play } from '../ux2/sfx';
import { UX2 } from '../world/worldFlag';
import { Check, Clock, Gauge, Heart, Plus, Users } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useEffect, useState, type CSSProperties } from 'react';
import type { Recipe } from '../../contract';
import { S, servingsFor } from '../../strings/ar';
import { timeLines } from '../ux2/cookTime';
import { Pill } from '../ui/Chip';
import { IconButton } from '../ui/Button';
import { useStore } from '../../app/store';
import { conditionBadge } from '@/lib/library/healthConditions';
import { HEALTHY_UI } from '@/lib/library/healthyGate';

/** «بشروط» on a card, and nothing else: no count, no detail (the shape agreed with Ibrahim). It appears only while the
 *  «صحي» filter is on - with the filter off the card says nothing about health at all (owner rule 2026-12-08). */
export function HealthBadge({ id, className = '' }: { id: string; className?: string }) {
  const { prefs } = useStore();
  const badge = HEALTHY_UI && prefs.healthy ? conditionBadge(id) : null;
  if (!badge) return null;
  return <Pill className={`bg-golden-100 text-ink ${className}`}>{badge}</Pill>;
}

export function MatchBadge({ recipe, ingredientNames }: { recipe: Recipe; ingredientNames?: string[] }) {
  const full = recipe.matchStatus === 'fully_matched';
  const [open, setOpen] = useState(false);
  if (recipe.matchStatus === 'unknown') return null;
  const extra = (ingredientNames?.length ? ingredientNames : recipe.optionalAdditions).join('، ');
  const why = full ? S.results.fullWhy : S.results.partialWhy(extra || 'حاجات بسيطة');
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
  // item 6.4 (Ibrahim, via main 2026-12-06): the time is two lines named by the activity - «طبخ ٧٥ دقيقة» and
  // «تتبيل ساعة» - never one «شغل» or «انتظار» figure, and never the old fixed «راحة ساعة».
  const lines = timeLines(recipe);
  const items = [{ I: Clock, t: lines.join('\n'), lines }, { I: Gauge, t: S.results.difficulty[recipe.difficulty] }, { I: Users, t: servingsFor(recipe, servings) }];
  return <ul className={`flex flex-nowrap items-center gap-x-3 whitespace-nowrap text-sm ${className}`}>{items.map(({ I, t, lines }) => <li key={t} className="flex items-start gap-1.5"><I size={16} aria-hidden className="mt-0.5 shrink-0" />{lines && lines.length > 1 ? <span className="flex flex-col">{lines.map((l) => <span key={l}>{l}</span>)}</span> : t}</li>)}</ul>;
}
/** 8 burst particles, one every 45deg; angle is read from --a by the m-fav-particle keyframe. */
const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
export function FavButton({ active, onClick, light, className = '' }: { active: boolean; onClick: () => void; light?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  // derived-during-render state: count toggles, and count only activations as bursts
  const [fst, setFst] = useState({ active, toggles: 0, burst: 0 });
  if (active !== fst.active) setFst((s) => ({ active, toggles: s.toggles + 1, burst: active ? s.burst + 1 : s.burst }));
  // burst only on becoming a favorite, never on first render or on removal
  const burst = fst.toggles > 0 && active ? fst.burst : 0;
  useEffect(() => { if (burst > 0 && UX2) play('save'); }, [burst]);
  return (
    <IconButton label={active ? S.toast.favRemoved : S.results.save} pressed={active} onClick={onClick} className={`relative ${light ? 'bg-black/25 text-white backdrop-blur-sm' : 'bg-surface/90 text-olive'} ${className}`}>
      {!reduce && burst > 0 && (
        <span key={burst} aria-hidden className="pointer-events-none absolute inset-0">
          <span className="m-fav-ring absolute inset-[5px] rounded-full border-[3px] border-golden" />
          {BURST_ANGLES.map((a, i) => (
            <span key={a} className="m-fav-particle absolute start-1/2 top-1/2 -ms-1 -mt-1 h-2 w-2 rounded-full"
              style={{ '--a': `${a}deg`, backgroundColor: i % 2 ? 'rgb(var(--golden))' : 'rgb(var(--tomato))' } as CSSProperties} />
          ))}
        </span>
      )}
      <motion.span key={String(active)}
        initial={reduce || fst.toggles === 0 ? false : active ? { scale: 1 } : { scale: 0.6 }}
        animate={reduce || fst.toggles === 0 ? { scale: 1 } : active ? { scale: [1, 1.6, 0.9, 1] } : { scale: [0.6, 1.15, 1] }}
        transition={active ? { duration: 0.6, times: [0, 0.35, 0.7, 1] } : { duration: 0.3 }}
        className="flex">
        <Heart size={22} aria-hidden fill={active ? 'rgb(var(--tomato))' : 'none'} stroke={active ? 'rgb(var(--tomato))' : 'currentColor'} />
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
