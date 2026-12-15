import { Mascot } from '../components/mascot/Mascot';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { SoulLayer } from '../components/home/SoulLayer';
import { STOVE_SCENE } from '../components/stove/stoveFlag';
import { Button } from '../components/ui/Button';
import { useIngredients } from '../hooks/useIngredients';
import { useRecipes } from '../hooks/useRecipes';
import { useStore } from '../app/store';
import { S } from '../strings/ar';
import { UX2 } from '../components/world/worldFlag';
import { goCook } from '../components/ux2/goCook';
import { PotLoader } from '../components/ux2/PotLoader';
import { isTurnstileChallengeLive } from '../../lib/turnstile';

/** If the request has not settled after 25s, stop waiting and show the honest error state. */
const TIMEOUT_MS = 25_000;

export default function Loading() {
  const nav = useNavigate();
  const { selection } = useIngredients();
  const { generate, cancel } = useRecipes();
  const { set, servings: srv } = useStore();
  const started = useRef(false);
  const mounted = useRef(true);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [m, setM] = useState(0);
  // While Cloudflare's robot-check card is on screen the person is the one acting, so the loader says so instead of
  // pretending to cook (main 2026-12-15, chatevent-01M9XF2QWT0000000000000000).
  const [challenge, setChallenge] = useState(false);
  useEffect(() => { const t = setInterval(() => setChallenge(isTurnstileChallengeLive()), 400); return () => clearInterval(t); }, []);
  useEffect(() => { const t = setInterval(() => setM((x) => (x + 1) % S.loading.msgs.length), 3000); return () => clearInterval(t); }, []);
  useEffect(() => {
    mounted.current = true;
    if (!selection.length) { nav('/', { replace: true }); return; }
    if (!started.current) {
      started.current = true;
      // honest timeout: abort the hung request and land on the generic error state (with retry)
      // item 3: a live robot-check card is the person's own 90s window; the 25s clock waits until it is gone
      const arm = (ms: number) => {
        timeoutRef.current = setTimeout(() => {
          if (isTurnstileChallengeLive()) { arm(2_000); return; }
          cancel();
          set({ genError: 'UNAVAILABLE' });
          nav('/results', { replace: true });
        }, ms);
      };
      arm(TIMEOUT_MS);
      // the real request: Results renders either the recipes or the matching error state
      void generate(true).then((o) => {
        if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
        if (!mounted.current) return;
        if (STOVE_SCENE && o.ok && o.recipes.length) nav('/stove', { replace: true });
        else if (o.ok && o.recipes.length === 1) { if (UX2) goCook(nav, o.recipes[0]!, srv, true); else nav(`/recipe/${o.recipes[0]!.id}`, { replace: true }); }
        else if (o.ok || o.error !== 'ABORTED') nav('/results', { replace: true });
      });
    }
    return () => { mounted.current = false; if (timeoutRef.current) clearTimeout(timeoutRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (UX2) {
    // UX2: the loading screen lives inside the kitchen world (same scene art, wood and cream materials), never a flat colour field
    return (
      <div className="loadworld" role="status" aria-live="polite"><h1 className="sr-only">{S.loading.title}</h1>
        <img className="lw-bg" src="/art/scene/kitchen-blur.webp" alt="" draggable={false} />
        <div className="lw-wash" aria-hidden />
        <div className="lw-center">
          <div className="lw-plank"><PotLoader /></div>
          <div className="lw-bubble"><AnimatePresence mode="wait"><motion.p key={challenge ? 'verify' : m} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6, transition: { duration: 0.18 } }}>{challenge ? S.loading.verify : S.loading.msgs[m]}</motion.p></AnimatePresence></div>
          <button type="button" className="lw-cancel" onClick={() => { cancel(); nav('/', { replace: true }); }}>{S.loading.cancel}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-olive text-cream" role="status" aria-live="polite"><h1 className="sr-only">{S.loading.title}</h1>
      <SoulLayer src="/art/bg/kitchen-pattern.svg" className="inset-0" />
      {UX2 ? <div className="relative mb-2"><PotLoader /></div> : <div className="relative mb-3"><Mascot pose="spoon" width={115} /></div>}
      <div className="relative h-8 text-xl font-medium"><AnimatePresence mode="wait"><motion.p key={challenge ? 'verify' : m} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.18 } }}>{challenge ? S.loading.verify : S.loading.msgs[m]}</motion.p></AnimatePresence></div>
      <div className="relative mt-3 flex gap-3" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className={`h-2.5 w-2.5 rounded-full transition-colors ${i === m % 3 ? 'bg-golden' : 'bg-cream/30'}`} />)}</div>
      <Button variant="outlineLight" className="mt-6" onClick={() => { cancel(); nav('/', { replace: true }); }}>{S.loading.cancel}</Button>
    </div>
  );
}
