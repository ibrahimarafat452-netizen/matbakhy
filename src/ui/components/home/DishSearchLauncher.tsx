import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DishSearch } from './DishSearch';
import { HOME_COPY } from './homeCopy';

/** World home: a pill above the meal board opens the dish search on its own sheet (room for the keyboard and the results). */
export function DishSearchLauncher({ top, onToFridge }: { top: number; onToFridge?: () => void }) {
  // Ibrahim 2026-12-07: «ابحث عن أكلة» on the stove is a route here, so the sheet opens on arrival (?search=1)
  const [params] = useSearchParams();
  const [open, setOpen] = useState(params.get('search') === '1');
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  return (
    <>
      {/* Owner 2026-12-05: quieter bar, but the words are back so a person knows they can search a dish by name. The tap area is
          44dp tall and 46% wide; the visible pill inside it is 34dp, small muted 11.5px words, no fill shadow. */}
      <button type="button" onClick={() => setOpen(true)} data-testid="dish-launch" aria-haspopup="dialog" aria-label={HOME_COPY.dish.label}
        className="absolute z-[7] flex h-11 min-h-11 items-center"
        style={{ left: '5%', width: '46%', margin: 0, top }}>
        <span className="flex h-[34px] w-full items-center gap-1.5 rounded-full border border-[#7A4A1A]/20 bg-[rgba(255,248,236,0.72)] px-3 text-start backdrop-blur-[8px]">
          <Search size={16} aria-hidden className="shrink-0 text-olive/80" /><span className="flex-1 truncate text-[11.5px] font-medium text-ink-soft">{HOME_COPY.dish.label}</span>
        </span>
      </button>
      {/* QA 2026-12-08 (item 2): on a wide screen this sheet stretched to the whole viewport (~1500px) while the app is a
          430px column, and the page behind it still showed. Same shape as the stove sheet now: a dim layer over the whole
          viewport, and the sheet itself in the app's own column (mx-auto max-w-[430px], the width BottomNav and the Home
          bars already use), scrolling inside itself. */}
      {open && (
        <div role="dialog" aria-modal="true" aria-label={HOME_COPY.dish.label} className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm">
          <div className="mx-auto flex h-full w-full max-w-[430px] flex-col overflow-y-auto bg-cream p-4">
            <button type="button" aria-label={HOME_COPY.dish.close} onClick={() => setOpen(false)} className="touch mb-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#B4781F]/70 bg-surface text-olive"><X size={22} aria-hidden /></button>
            <DishSearch autoFocus onToFridge={onToFridge ? () => { setOpen(false); onToFridge(); } : undefined} />
          </div>
        </div>
      )}
    </>
  );
}
