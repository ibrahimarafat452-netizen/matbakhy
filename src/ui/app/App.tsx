import { lazy, Suspense, useEffect } from 'react';
import Home from '../pages/Home';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Route, Routes, useLocation } from 'react-router-dom';
import { BottomNav } from '../components/layout/BottomNav';
import { Toaster } from '../components/ui/Toaster';
import { Splash } from '../pages/Splash';
import { useStore } from './store';
import { HIDE_NAV } from '../components/layout/BottomNav';

const Ingredients = lazy(() => import('../pages/Ingredients'));
const Loading = lazy(() => import('../pages/Loading'));
const Results = lazy(() => import('../pages/Results'));
const RecipeDetail = lazy(() => import('../pages/RecipeDetail'));
const Cooking = lazy(() => import('../pages/Cooking'));
const Favorites = lazy(() => import('../pages/Favorites'));
const History = lazy(() => import('../pages/History'));
const Settings = lazy(() => import('../pages/Settings'));
const Credits = lazy(() => import('../pages/Credits'));
const NotFound = lazy(() => import('../pages/NotFound'));

function Page({ children, plain }: { children: React.ReactNode; plain?: boolean }) {
  const reduce = useReducedMotion();
  // The very first page mounts already visible (the HTML may be prerendered): skip the
  // entrance fade when this is the app's initial location (StaticRouter has no key, and
  // the browser history's initial entry key is "default"). Later route changes fade in.
  const locKey = useLocation().key;
  const isFirst = !locKey || locKey === 'default';
  return (
    <motion.div initial={isFirst ? false : { opacity: 0, y: reduce || plain ? 0 : 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={{ duration: 0.24, ease: 'easeOut' }}>
      {children}
    </motion.div>
  );
}
export function App() {
  const loc = useLocation();
  const { splashSeen, set } = useStore();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const key = loc.pathname.startsWith('/recipe/') ? loc.pathname : loc.pathname.startsWith('/results') ? '/results' : loc.pathname;
  const plain = /^\/(recipe|results)/.test(loc.pathname);
  const navShown = !HIDE_NAV.some((r) => r.test(loc.pathname));
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[430px] overflow-x-clip bg-cream md:border-x md:border-line" dir="rtl">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:bg-golden focus:p-3">تخطي للمحتوى</a>
      <main id="main">
        <Suspense fallback={<div className="min-h-dvh bg-cream" aria-busy />}>
          <AnimatePresence mode="popLayout" initial={false}>
            <Page key={key} plain={plain}>
              <Routes location={loc}>
                <Route path="/" element={<Home />} />
                <Route path="/ingredients" element={<Ingredients />} />
                <Route path="/loading" element={<Loading />} />
                <Route path="/results" element={<Results />} />
                <Route path="/recipe/:id" element={<RecipeDetail />} />
                <Route path="/cook/:id" element={<Cooking />} />
                <Route path="/favorites" element={<Favorites />} />
                <Route path="/history" element={<History />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/credits" element={<Credits />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Page>
          </AnimatePresence>
        </Suspense>
      </main>
      <BottomNav />
      <Toaster bottom={navShown ? (loc.pathname === '/' ? 160 : 96) : 96} />
      <AnimatePresence>{!splashSeen && <Splash onDone={() => set({ splashSeen: true })} />}</AnimatePresence>
    </div>
  );
}
