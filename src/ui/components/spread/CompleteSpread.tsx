import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATALOG } from '@/lib/ingredients/taxonomy';
import { companionsFor, loadSides, sidesFor, spreadFor, type LibEntry, type SidesData } from '@/lib/sides';
import { cairoNow } from '@/lib/reminder';
import { dayIndex } from '@/lib/reminderCopy';
import { useStore } from '../../app/store';
import { libraryRecipeById } from '../ux2/pickDish';
import { goCook } from '../ux2/goCook';
import { SP } from './copy';
import './spread.css';

const PANTRY = CATALOG.filter((i) => i.role === 'pantry').map((i) => i.id);

/** «كمّل سفرتك» for one dish: what goes with it, marked have/missing against the fridge picks (pantry staples count as there). compact = one line for the results page. */
export function CompleteSpread({ dish, compact, full }: { dish: { id?: string; name?: string; dishType?: string }; compact?: boolean; full?: boolean }) {
  const st = useStore();
  const nav = useNavigate();
  const [data, setData] = useState<SidesData | null>(null);
  const [lib, setLib] = useState<LibEntry[] | null>(null);
  useEffect(() => { let on = true; void loadSides().then((d) => { if (on) setData(d); }); return () => { on = false; }; }, []);
  // The companion pool is the library (approved 2026-12-03): what the cook can actually make beside the anchor.
  useEffect(() => {
    let on = true;
    void fetch('/library/index.json').then((r) => (r.ok ? r.json() : [])).then((j) => { if (on) setLib(j as LibEntry[]); }).catch(() => { /* offline: fixed sides only */ });
    return () => { on = false; };
  }, []);
  const items = useMemo(() => {
    if (!data) return [];
    const have = new Set<string>([...st.selection.map((s) => s.id), ...PANTRY]);
    // the sides are chosen to fit the dish (lib/sides/fit.ts); the day seed only rotates which library companion is offered
    const seed = dayIndex(`${cairoNow().day}:${dish.id ?? dish.name ?? ''}`, 1_000_000);
    // breakfast and dinner build a real spread (companion + sides / salad + optional soup); the one-line results hint and lunch keep the family list
    if (full && (st.mealType === 'breakfast' || st.mealType === 'dinner')) {
      // One missing ingredient is only offered when the anchor itself is fully covered, and the rotation is
      // seeded by the Cairo day plus the anchor, so the same fridge gives a different spread tomorrow.
      const anchor = lib?.find((d) => d.id === dish.id);
      const allowMissing = !!anchor && anchor.coreIds.every((i) => have.has(i));
      const companions = lib ? companionsFor(lib, st.mealType, { id: dish.id, dishType: dish.dishType }, have, seed, allowMissing) : [];
      return spreadFor(data, dish, st.mealType, have, companions);
    }
    return sidesFor(data, dish, have, compact ? 3 : 4);
  }, [data, lib, dish, st.selection, st.mealType, compact, full]);
  // Every dish in a spread that needs cooking opens its own ingredients and steps (main 2026-12-03); something
  // served as it is (bread, pickles, tahini, a cold salad, yogurt) is not a step screen, it carries the servedAsIs
  // data flag and shows «تتقدّم زي ما هي» instead of a tap (Ibrahim via main 2026-12-03).
  const { openable, served } = useMemo(() => {
    const entries = lib ?? [];
    const withContent = new Set(entries.filter((d) => d.hasContent !== false).map((d) => d.id));
    const asis = new Set(entries.filter((d) => d.servedAsIs).map((d) => d.id));
    const real = (id: string) => (id.startsWith('lib:') ? id.slice(4) : id);
    return {
      // Ibrahim via main 2026-12-15: a dish that has real steps always opens. «servedAsIs» only says it needs no cooking;
      // it must never hide a recipe the library already has (12 sides and companion dishes were unreachable that way).
      openable: (id: string): string | null => {
        const r = real(id);
        return withContent.has(r) ? r : null;
      },
      served: (id: string, sideServed?: boolean): boolean => sideServed === true || asis.has(real(id)),
    };
  }, [lib]);
  // Tapping a spread dish loads that dish and opens its steps. A bare route change is not enough: the steps screen
  // reads the recipe from the cache, so the dish is fetched and cached first (the same path the map uses).
  const openDish = async (id: string) => {
    if (id === dish.id) return;
    const r = await libraryRecipeById(id);
    if (!r) return;
    // never touch st.results here: the stove list (and the pot index kept in the history entry) must still be what it was
    // when the cook comes back (owner bug 2026-12-05: back from a spread dish showed zero or one frozen pot). goCook caches the dish and the cook route reads it from the cache.
    goCook(nav, r, st.servings || r.servings || 4);
  };
  if (!items.length) return null;
  // Ibrahim 2026-12-06 (via main): the one-line preview under «سفرة كاملة» is gone. The spread is obvious from the row
  // and the row opens it, so a collapsed spread says nothing at all.
  if (compact) return null;
  // Ibrahim 2026-12-06 (via main): what the cook still lacks reads as separate chips, not as a run-on sentence.
  const lacking = items.filter((i) => i.status === 'missing').map((i) => i.side.name);
  return (
    <section className={`spread${full ? ' full' : ''}`} aria-label={SP.title}>
      <h2>{SP.title}</h2>
      {lacking.length > 0 && (
        <div className="spread-chips" data-testid="spread-chips" aria-label="ناقصك">
          <span className="spread-chips-label">ناقصك</span>
          {lacking.map((n) => <span key={n} className="spread-chip">{n}</span>)}
        </div>
      )}
      <ul>
        {full && dish.name && (() => {
          const target = dish.id ? openable(dish.id) : null;
          const body = <><span className="nm">{dish.name}</span><span className="stg">الطبق الرئيسي</span></>;
          return <li className="main">{target ? <button type="button" className="open" onClick={() => openDish(target)} aria-label={`${dish.name} - ${SP.open}`}>{body}</button> : body}</li>;
        })()}
        {items.map((i) => {
          // a cooked side that is a real library dish (opens) opens that dish's steps; the others stay plain names
          // opens first, then the dish record the data links to (dishId), then the side's own id
          const target = openable(i.side.opens ?? i.side.dishId ?? i.side.id);
          const asis = served(i.side.id, i.side.servedAsIs);
          // Ibrahim 2026-12-05 (via main): no «عندك» / «ناقص عندك» / «معاها» / «تتقدّم زي ما هي» beside any row, names only
          const body = <span className="nm">{i.side.name}</span>;
          return (
            <li key={i.side.id} className={`${i.status}${asis ? ' asis' : ''}`}>
              {target ? <button type="button" className="open" onClick={() => openDish(target)} aria-label={`${i.side.name} - ${SP.open}`}>{body}</button> : body}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
