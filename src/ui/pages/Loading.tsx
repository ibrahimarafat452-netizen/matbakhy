import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { TilePattern } from '../components/ui/TilePattern';
import { IngredientCircle } from '../components/ui/IngredientCircle';
import { Button } from '../components/ui/Button';
import { useIngredients } from '../hooks/useIngredients';
import { useRecipes } from '../hooks/useRecipes';
import { CATALOG } from '../mock/ingredients';
import { S } from '../strings/ar';

export default function Loading() {
  const nav = useNavigate();
  const { selection } = useIngredients();
  const { generate, cancel } = useRecipes();
  const started = useRef(false);
  const mounted = useRef(true);
  const [m, setM] = useState(0);
  const items = useMemo(() => selection.slice(0, 8), [selection]);
  useEffect(() => { const t = setInterval(() => setM((x) => (x + 1) % S.loading.msgs.length), 1200); return () => clearInterval(t); }, []);
  useEffect(() => {
    mounted.current = true;
    if (!selection.length) { nav('/', { replace: true }); return; }
    if (!started.current) {
      started.current = true;
      // the real request: Results renders either the recipes or the matching error state
      void generate(true).then((o) => { if (mounted.current && (o.ok || o.error !== 'ABORTED')) nav('/results', { replace: true }); });
    }
    return () => { mounted.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const R = 118;
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-olive text-cream" role="status" aria-live="polite">
      <TilePattern id="load-tile" opacity={0.04} />
      <div className="relative h-[300px] w-[300px]">
        {items.map((s, i) => {
          const a = (i / items.length) * Math.PI * 2 - Math.PI / 2; const c = CATALOG.find((x) => x.id === s.id);
          return (
            <motion.div key={s.id} className="absolute start-1/2 top-1/2 -ms-6 -mt-6" initial={{ x: Math.cos(a) * (R + 26), y: Math.sin(a) * (R + 26), opacity: 0 }}
              animate={{ x: [Math.cos(a) * (R + 26), Math.cos(a) * 62, Math.cos(a) * (R + 26)], y: [Math.sin(a) * (R + 26), Math.sin(a) * 62, Math.sin(a) * (R + 26)], opacity: [0.9, 1, 0.9], scale: [1, 0.85, 1] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', delay: i * 0.05 }}>
              <IngredientCircle name={s.nameAr} image={c?.image} size={48} className="border-2 border-cream/80" />
            </motion.div>
          );
        })}
        <div className="absolute start-1/2 top-1/2 -ms-[44px] -mt-[44px] h-[88px] w-[88px] rounded-full bg-cream p-2"><div className="h-full w-full rounded-full border-2 border-line bg-cream-200" /></div>
        <div className="absolute start-1/2 top-[calc(50%-96px)] -ms-[22px] flex gap-3" aria-hidden>
          {[0, 1, 2].map((i) => <span key={i} className="h-10 w-1 animate-steam rounded-full bg-cream/60" style={{ animationDelay: `${i * 0.5}s` }} />)}
        </div>
      </div>
      <div className="relative mt-12 h-8 text-xl font-medium"><motion.p key={m} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{S.loading.msgs[m]}</motion.p></div>
      <Button variant="outlineLight" className="mt-12" onClick={() => { cancel(); nav('/', { replace: true }); }}>{S.loading.cancel}</Button>
    </div>
  );
}
