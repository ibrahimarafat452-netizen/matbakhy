import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DishSearch } from './DishSearch';
import { HOME_COPY } from './homeCopy';

/** World home: a pill above the meal board opens the dish search on its own sheet (room for the keyboard and the results). */
export function DishSearchLauncher({ top }: { top: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  return (
    <>
      {/* Owner review 2026-12-04: the old pill was a full-width cream slab across the middle of the artwork and cut the
          window and door in half. Now: 86% wide and centred (24px clear at 360), 44dp tall, 10px above the meal board
          title, warm thin border, soft shadow and slightly translucent so the kitchen shows through. */}
      <button type="button" onClick={() => setOpen(true)} data-testid="dish-launch" aria-haspopup="dialog"
        className="touch absolute z-[7] flex h-11 items-center gap-2 rounded-full border border-[#B4781F]/45 bg-cream/80 px-3.5 text-start text-[15px] font-bold text-olive shadow-[0_2px_8px_rgba(60,40,10,0.16)] backdrop-blur-[2px]"
        style={{ left: '7%', width: '86%', margin: 0, top }}>
        <Search size={18} aria-hidden /><span className="flex-1 truncate">{HOME_COPY.dish.label}</span><span className="text-[13px] font-medium text-ink-soft">{HOME_COPY.dish.placeholder}</span>
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={HOME_COPY.dish.label} className="fixed inset-0 z-50 overflow-y-auto bg-cream/95 p-4 backdrop-blur-sm">
          <button type="button" aria-label={HOME_COPY.dish.close} onClick={() => setOpen(false)} className="touch mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#B4781F]/70 bg-surface text-olive"><X size={22} aria-hidden /></button>
          <DishSearch autoFocus />
        </div>
      )}
    </>
  );
}
