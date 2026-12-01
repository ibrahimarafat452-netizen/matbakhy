import { Check, ChevronUp, Plus, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useRef, useState } from 'react';
import { CATALOG, type CatalogIngredient } from '../../mock/ingredients';
import { S } from '../../strings/ar';
import { Button } from '../ui/Button';
import { IngredientCircle } from '../ui/IngredientCircle';
import type { SelectedIngredient } from '../../app/store';

export interface Flight { key: number; src?: string; name: string; tint: string; from: DOMRect; to: DOMRect }

export function IngredientTile({ item, selected, onToggle }: { item: Pick<CatalogIngredient, 'id' | 'nameAr' | 'image' | 'tint'>; selected: boolean; onToggle: (id: string, photoEl: HTMLElement | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <motion.button type="button" aria-pressed={selected} onClick={() => onToggle(item.id, ref.current)} whileTap={{ scale: 0.97 }} className="touch flex flex-col items-center gap-2 rounded-2xl p-1 text-center">
      <div ref={ref} className="relative">
        <motion.div animate={{ scale: selected ? 1.06 : 1 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
          <IngredientCircle name={item.nameAr} image={item.image} tint={item.tint} size={88} ring={selected} />
        </motion.div>
        <AnimatePresence>{selected && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -end-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-golden text-olive"><Check size={16} aria-hidden /></motion.span>}</AnimatePresence>
      </div>
      <span className={`text-base leading-tight ${selected ? 'font-bold text-olive' : 'font-medium'}`}>{item.nameAr}</span>
    </motion.button>
  );
}

export function FlightLayer({ flights, onDone }: { flights: Flight[]; onDone: (key: number) => void }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60]" aria-hidden>
      {flights.map((f) => {
        const dx = f.to.left + f.to.width / 2 - (f.from.left + f.from.width / 2);
        const dy = f.to.top + f.to.height / 2 - (f.from.top + f.from.height / 2);
        return (
          <motion.div key={f.key} style={{ position: 'fixed', left: f.from.left, top: f.from.top, width: f.from.width, height: f.from.height }}
            initial={{ x: 0, y: 0, scale: 1, opacity: 1 }} animate={{ x: [0, dx * 0.5, dx], y: [0, Math.min(dy, 0) - 90, dy], scale: [1, 0.8, 0.4], opacity: [1, 1, 0.9] }}
            transition={{ duration: 0.65, ease: ['easeOut', 'easeIn'], times: [0, 0.45, 1] }} onAnimationComplete={() => onDone(f.key)}>
            <IngredientCircle name={f.name} image={f.src} tint={f.tint} size={f.from.width} />
          </motion.div>
        );
      })}
    </div>
  );
}

export function BasketTray({ selection, onRemove, onClear, onDone }: { selection: SelectedIngredient[]; onRemove: (id: string) => void; onClear: () => void; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const n = selection.length;
  return (
    <>
    {open && <button type="button" tabIndex={-1} aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/40" />}
    <div className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-[430px] px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }} className="mb-2 max-h-[45svh] overflow-y-auto rounded-card border border-line bg-cream p-4 shadow-[0_-8px_24px_rgba(41,40,32,0.18)]">
            {n === 0 ? <p className="py-4 text-center text-base text-ink-soft">{S.ingredients.basketEmpty}</p> : (
              <>
                <div className="mb-3 flex items-center justify-between"><h3 className="text-base font-bold text-olive">{S.ingredients.basket(n)}</h3><button type="button" onClick={onClear} className="touch rounded-full px-3 text-base font-bold text-tomato-700">{S.common.clearAll}</button></div>
                <ul className="flex flex-wrap gap-2">
                  {selection.map((s) => (
                    <li key={s.id}><button type="button" onClick={() => onRemove(s.id)} aria-label={S.ingredients.remove(s.nameAr)} className="touch inline-flex h-12 items-center gap-2 rounded-full bg-olive-100 ps-4 pe-3 text-base font-medium text-olive">{s.nameAr}<X size={16} aria-hidden /></button></li>
                  ))}
                </ul>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <div id="basket-anchor" className="flex h-16 items-center gap-2 rounded-full bg-olive p-2 ps-2 text-cream">
        <button type="button" aria-expanded={open} aria-label={S.ingredients.basketOpen} onClick={() => setOpen((o) => !o)} className="touch flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full ps-1 text-start">
          <div className="flex shrink-0">
            {selection.slice(-3).map((s, i) => { const c = CATALOG.find((x) => x.id === s.id); return <IngredientCircle key={s.id} name={s.nameAr} image={c?.image} size={36} className={`border-2 border-olive ${i ? '-ms-3' : ''}`} />; })}
            {n === 0 && <span className="h-10 w-10 rounded-full border-2 border-dashed border-cream/40" />}
          </div>
          <span className="min-w-0 truncate text-[15px] font-bold" aria-live="polite">{n ? S.ingredients.basket(n) : S.ingredients.basketEmpty}</span>
          {n > 0 && <ChevronUp size={18} aria-hidden className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />}
        </button>
        <Button variant="golden" onClick={onDone} disabled={n === 0} className="disabled:bg-cream/20 disabled:text-cream/60">{S.common.ok}</Button>
      </div>
    </div>
    </>
  );
}

export function AddIngredient({ onAdd }: { onAdd: (name: string) => 'added' | 'duplicate' | 'empty' }) {
  const [v, setV] = useState('');
  return (
    <form className="mt-8 flex items-center gap-2 rounded-card border border-line bg-surface p-3" onSubmit={(e) => { e.preventDefault(); if (onAdd(v) !== 'empty') setV(''); }}>
      <label className="sr-only" htmlFor="add-ing">{S.ingredients.add}</label>
      <input id="add-ing" value={v} onChange={(e) => setV(e.target.value)} maxLength={40} placeholder={S.ingredients.addPlaceholder} className="h-12 min-w-0 flex-1 rounded-full bg-cream-200 px-5 text-base placeholder:text-ink-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-golden" />
      <Button type="submit" variant="olive"><Plus size={18} aria-hidden />{S.ingredients.addBtn}</Button>
    </form>
  );
}
