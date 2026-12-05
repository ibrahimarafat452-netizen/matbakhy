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
      openable: (id: string): string | null => {
        const r = real(id);
        if (asis.has(r)) return null;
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
  if (compact) {
    // Names alone are half the information: say what is actually missing (main 2026-12-03).
    // each name once (QA 3: the same items were printed twice, «A، B — ناقص: A، B»): a missing one carries «(ناقص)», or one note when all of them are missing
    const miss = items.filter((i) => i.status === 'missing').length;
    const allMissing = miss === items.length;
    return (
      <div className="spread-line"><b>{SP.title}:</b> {items.map((i) => (i.status === 'missing' && !allMissing ? `${i.side.name} (${SP.missingShort.replace(':', '')})` : i.side.name)).join('، ')}
        {allMissing ? <>، {SP.allMissing}</> : null}
      </div>
    );
  }
  return (
    <section className={`spread${full ? ' full' : ''}`} aria-label={SP.title}>
      <h2>{SP.title}</h2>
      <ul>
        {full && dish.name && (() => {
          const target = dish.id ? openable(dish.id) : null;
          const body = <><span className="nm">{dish.name}</span><span className="stg">الطبق الرئيسي</span></>;
          return <li className="main">{target ? <button type="button" className="open" onClick={() => openDish(target)} aria-label={`${dish.name} - ${SP.open}`}>{body}</button> : body}</li>;
        })()}
        {items.map((i) => {
          const target = openable(i.side.id);
          const asis = served(i.side.id, i.side.servedAsIs);
          // a side is a suggestion («معاها»), never «ناقص عندك»: the dish is complete without it (main 2026-12-03)
          const isSide = 'role' in i;
          const status = isSide
            ? (i.role === 'optional' ? SP.optional + '، ' : '') + (i.status === 'have' ? SP.have : SP.with)
            : (i.status === 'have' ? SP.have : SP.missing);
          // Ibrahim 2026-12-05 (circled on the screenshot): no «معاها» chip and no «تتقدّم زي ما هي» line on a side row, the name is enough
          const quiet = isSide && i.status !== 'have';
          const body = <><span className="nm">{i.side.name}</span>{quiet ? null : <span className="stg">{status}</span>}</>;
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
