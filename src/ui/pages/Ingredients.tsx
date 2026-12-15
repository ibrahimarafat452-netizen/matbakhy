import { Search, SearchX, TriangleAlert, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AddIngredient, BasketTray, FlightLayer, IngredientTile, type Flight } from '../components/ingredients/parts';
import { TopBar } from '../components/layout/TopBar';
import { Skeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { ev } from '@/lib/ev';
import { armTurnstile } from '@/lib/turnstile';
import { useIngredients } from '../hooks/useIngredients';
import { normalizeText } from '../../lib/ingredients/normalize';
import { getById } from '../../lib/ingredients/taxonomy';
import { TINT_FOR } from '../mock/ingredients';
import { S } from '../strings/ar';

export default function Ingredients() {
  const nav = useNavigate();
  const ing = useIngredients();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(ing.categories[0]!);
  const [flights, setFlights] = useState<Flight[]>([]);
  const fk = useRef(0);
  const refs = useRef<Record<string, HTMLElement | null>>({});
  // Owner 2026-12-02: tolerant Arabic matching — any spelling (رز/أرز/ارز) finds the same ingredient; aliases searched too.
  const query = normalizeText(q);
  const filtered = useMemo(
    () =>
      ing.catalog.filter((c) => {
        if (!query) return true;
        const t = getById(c.id);
        return [c.nameAr, ...(t?.aliases ?? [])].some((n) => normalizeText(n).includes(query));
      }),
    [ing.catalog, query],
  );
  const customs = ing.selection.filter((s) => s.custom && (!query || normalizeText(s.nameAr).includes(query)));

  // main 2026-12-15 (chatevent-01M9XF2QWT0000000000000000): start the robot check while the person is still choosing
  // ingredients, so «يلا نشوف» finds a token ready instead of waiting after the tap.
  useEffect(() => { armTurnstile(); }, []);

  useEffect(() => {
    if (query) return;
    const onScroll = () => {
      let cur: string | null = null;
      for (const c of ing.categories) { const el = refs.current[c]; if (el && el.getBoundingClientRect().top <= 230) cur = c; }
      if (cur) setCat(cur as typeof cat);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [query, ing.state, filtered.length]);

  const onToggle = (id: string, el: HTMLElement | null) => {
    const wasSelected = ing.has(id);
    ing.toggle(id);
    if ('vibrate' in navigator) navigator.vibrate(10);
    const anchor = document.getElementById('basket-anchor');
    if (!wasSelected && el && anchor) {
      const c = ing.catalog.find((x) => x.id === id)!;
      const from = el.getBoundingClientRect(); const a = anchor.getBoundingClientRect();
      const to = new DOMRect(a.left + 32, a.top + 12, 40, 40);
      setFlights((f) => [...f, { key: fk.current++, src: c.image, name: c.nameAr, tint: c.tint, from, to }]);
    }
  };
  const jump = (c: typeof cat) => { setCat(c); const el = refs.current[c]; if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 200, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const done = () => { ev('ingredients_pick'); ing.commit(); nav('/', { state: { homeTo: 'serv' } }); };

  let body;
  if (ing.state === 'loading') body = <div className="grid grid-cols-3 gap-x-3 gap-y-6 px-6 pt-6">{Array.from({ length: 12 }, (_, i) => <div key={i} className="flex flex-col items-center gap-2"><Skeleton className="h-[88px] w-[88px] rounded-full" /><Skeleton className="h-4 w-14 rounded-full" /></div>)}</div>;
  else if (ing.state === 'error') body = <StateView icon={TriangleAlert} tone="tomato" title={S.errors.generic.title} text={S.errors.generic.text} action={S.errors.generic.action} onAction={() => window.location.reload()} />;
  else if (ing.state === 'empty' || (filtered.length === 0 && customs.length === 0)) body = <StateView icon={SearchX} title={query ? S.ingredients.noResults : S.states.emptyTitle} text={query ? S.ingredients.noResultsHint : undefined} />;
  else body = (
    <div className="px-6 pb-4">
      {ing.categories.map((c) => {
        const items = filtered.filter((x) => x.category === c); if (!items.length) return null;
        return (
          <section key={c} data-cat={c} ref={(el) => { refs.current[c] = el; }} aria-labelledby={`cat-${c}`} className="pt-6">
            <h2 id={`cat-${c}`} className="mb-3 scroll-mt-[200px] text-lg font-bold text-olive">{S.ingredients.categories[c]}</h2>
            <div className="grid grid-cols-3 gap-x-3 gap-y-4">
              {items.map((it, i) => <motion.div key={it.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }}><IngredientTile item={it} selected={ing.has(it.id)} onToggle={onToggle} /></motion.div>)}
            </div>
          </section>
        );
      })}
      {customs.length > 0 && (
        <section className="pt-6"><h2 className="mb-3 text-lg font-bold text-olive">{S.ingredients.add}</h2>
          <div className="grid grid-cols-3 gap-x-3 gap-y-4">{customs.map((c) => <IngredientTile key={c.id} item={{ id: c.id, nameAr: c.nameAr, tint: TINT_FOR(c.nameAr) }} selected onToggle={() => ing.remove(c.id)} />)}</div>
        </section>
      )}
      <AddIngredient onAdd={ing.addCustom} />
    </div>
  );

  return (
    <div className="min-h-dvh pb-[120px]">
      <TopBar title={S.ingredients.title} onBack={() => nav('/')} />
      <div className="sticky top-0 z-30 bg-cream/95 pb-2 backdrop-blur-md">
        <div className="px-6 pt-1">
          <div className="relative">
            <Search size={20} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-soft" />
            <label className="sr-only" htmlFor="ing-search">{S.ingredients.search}</label>
            <input id="ing-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={S.ingredients.search} className="h-12 w-full rounded-full border border-line bg-surface ps-12 pe-12 text-base placeholder:text-ink-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-golden" />
            {q && <button type="button" aria-label={S.common.close} onClick={() => setQ('')} className="touch absolute end-0 top-0 flex h-12 w-12 items-center justify-center text-ink-soft"><X size={18} aria-hidden /></button>}
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={ing.addUsual} className="touch inline-flex h-12 items-center rounded-full bg-olive-100 px-4 text-[15px] font-bold text-olive">{S.ingredients.usual}</button>
            <button type="button" onClick={ing.restoreLast} className="touch inline-flex h-12 items-center rounded-full border border-line bg-surface px-4 text-[15px] font-bold text-olive">{S.ingredients.restore}</button>
          </div>
        </div>
        {!query && (
          <div role="tablist" aria-label="التصنيفات" className="scrollbar-none relative mt-2 flex gap-1 overflow-x-auto border-b border-line px-4 [mask-image:linear-gradient(to_right,transparent,black_28px)]">
            {ing.categories.map((c) => (
              <button key={c} role="tab" aria-selected={cat === c} type="button" onClick={() => jump(c)} className={`touch relative shrink-0 px-4 text-base ${cat === c ? 'font-bold text-olive' : 'text-ink-soft'}`}>
                {S.ingredients.categories[c]}
                {cat === c && <motion.span layoutId="cat-underline" className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-golden" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              </button>
            ))}
          </div>
        )}
      </div>
      {body}
      <FlightLayer flights={flights} onDone={(k) => setFlights((f) => f.filter((x) => x.key !== k))} />
      <BasketTray selection={ing.selection} onRemove={ing.remove} onClear={ing.clear} onDone={done} />
    </div>
  );
}
