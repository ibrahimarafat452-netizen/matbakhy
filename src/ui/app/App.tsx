import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { markSplashSeen } from '../lib/splashFlag';
import Home from '../pages/Home';
import Fridge from '../pages/Fridge';
import Fageny from '../pages/Fageny';
import World from '../pages/World';
import { UX2, WORLD } from '../components/world/worldFlag';
import { GearFab } from '../components/ux2/GearFab';
import { initSfx } from '../components/ux2/sfx';
import { InstallPill } from '../components/ux2/InstallPill';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { UpdateBanner } from '../components/layout/UpdateBanner';
import { OfflineBanner } from '../components/layout/OfflineBanner';
import { Welcome } from '../components/home/Welcome';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useRecipes } from '../hooks/useRecipes';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';
import { libraryRecipeById } from '../components/ux2/pickDish';
import { isDishLinkId } from '../pages/dishLinkId';
import { BottomNav } from '../components/layout/BottomNav';
import { LiveBackdrop } from '../components/ui/LiveBackdrop';
import { Toaster } from '../components/ui/Toaster';
import { Splash } from '../pages/Splash';
import { useStore } from './store';
import { initMotion } from '../motion/reduced';
import { HIDE_NAV } from '../components/layout/BottomNav';

const FoodMapWorld = lazy(() => import('../components/ux2/foodmap/FoodMapWorld'));
const Ingredients = lazy(() => import('../pages/Ingredients'));
const Stove = lazy(() => import('../pages/Stove'));
const Loading = lazy(() => import('../pages/Loading'));
const Results = lazy(() => import('../pages/Results'));
const RecipeDetail = lazy(() => import('../pages/RecipeDetail'));
const Cooking = lazy(() => import('../pages/Cooking'));
const Favorites = lazy(() => import('../pages/Favorites'));
const History = lazy(() => import('../pages/History'));
const Daftar = lazy(() => import('../pages/Daftar'));
const Settings = lazy(() => import('../pages/Settings'));
const Credits = lazy(() => import('../pages/Credits'));
const DishLink = lazy(() => import('../pages/DishLink'));
// eager, not lazy: an unknown address must show the 404 screen from the HTML that arrives (no blank shell while a
// chunk loads), and scripts/prerender.mjs bakes this screen into dist/404.html
import NotFound from '../pages/NotFound';
/** The address this tab was opened on, read once: a /cook/ link is a dish check, not a scene change, and the miss
 *  redirect to /not-found must not hand the 3 s splash back to a dish that does not exist (main 2026-12-05). */
// Read when the app mounts, not when the module loads: the prerenderer sets the address it is rendering just before it
// renders, so a module-level read would still see '/' and bake the splash into dist/404.html.
const entryPath = (): string => (typeof window === 'undefined' ? (globalThis as { __SSR_ENTRY_PATH__?: string }).__SSR_ENTRY_PATH__ ?? '/' : window.location.pathname);
/** The routes the app really owns. Anything else is a 404 address: it gets the 404 screen and no splash. */
const KNOWN_ENTRY = /^\/($|fridge|fageny|stove|daftar|loading|results|recipe\/|cook\/|d\/|favorites|history|settings|credits|ingredients|map)/;
const isUnknownEntry = (p: string) => !KNOWN_ENTRY.test(p);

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
/** UX2: there is no recipe page any more; any link to a dish goes straight into the steps screen */
function RecipeToCook() {
  // Ibrahim via main 2026-12-07: a link to a dish opens it on its own count, so nothing is written into the dish's slot here.
  // It used to save the app-wide count first, and that write beat the recipe's own servings on the steps screen.
  const { id = '' } = useParams(); const nav = useNavigate();
  useEffect(() => { nav(`/cook/${id}`, { replace: true }); }, [id, nav]);
  return null;
}
/** /cook/<id> on a cold load (typed address, reload, or a share link's landing): the recipe may not be in this
 *  device's stores yet. Resolve it from the static library first - the same source as /d/<id> - cache it, then
 *  render the steps screen. Only an id the library does not have shows not-found (QA 2026-12-04: «الوصفة مش موجودة»
 *  on direct load of /cook/eg-028, and on reload after a share link). */
function CookRoute() {
  const { id = '' } = useParams();
  const { getById } = useRecipes();
  const [lib, setLib] = useState<{ id: string; ok: boolean } | null>(null);
  const inStore = !!getById(id);
  const badId = !isDishLinkId(id);
  useEffect(() => {
    if (inStore || badId) return;
    let alive = true;
    void libraryRecipeById(id).then((r) => {
      if (!alive) return;
      if (r && r.id) {
        cacheRecipes([{ ...r, matchStatus: 'unknown' } as unknown as StoredRecipe]); // same shape the server stamps
        // Ibrahim via main 2026-12-07: a cold dish load opens on the dish's own count. The app-wide default used to be saved
        // here first (QA 3 item 5), which is exactly why a dish written for six opened on «فردين».
      }
      setLib({ id, ok: !!(r && r.id) });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inStore, badId, id]);
  const ready = inStore || (lib?.id === id && lib.ok);
  // a stored recipe (an AI dish, uuid id) always wins over the library-id check: B2, QA 3 2026-12-04
  const miss = !inStore && (badId || (lib?.id === id && !lib.ok));
  // main 2026-12-05: a dish that does not exist must land on the SAME screen as any unknown address, in the same shell
  // (the cream paper card), not in the cook chrome. The catch-all route renders exactly that, so a miss goes there.
  if (miss) return <Navigate to="/not-found" replace />;
  if (!ready) return <div className="min-h-dvh" aria-busy />;
  return <Cooking />;
}
export function App() {
  const loc = useLocation();
  const { splashSeen, set } = useStore();
  // the address this tab was opened on: a /cook/ link is a dish check and an unknown address is a 404, so neither gets
  // the 3 s splash (main 2026-12-05)
  const entry = useMemo(entryPath, []);
  const unknownEntry = isUnknownEntry(entry);
  useEffect(() => { initMotion(); }, []);
  useEffect(() => (UX2 ? initSfx() : undefined), []);
  // a targeted scroll (location.state.homeTo) is handled by the page itself; otherwise start at the top
  useEffect(() => { if (!(loc.state as { homeTo?: string } | null)?.homeTo) window.scrollTo(0, 0); }, [loc.pathname]);
  const key = loc.pathname.startsWith('/recipe/') ? loc.pathname : loc.pathname.startsWith('/results') ? '/results' : loc.pathname;
  const plain = /^\/(recipe|results)/.test(loc.pathname);
  // UX2: pages outside the camera scenes sit on a cream paper card over the blurred kitchen, never on a flat screen
  const KNOWN = /^\/(|fridge|fageny|stove|daftar|loading|cook\/[^/]+)$/;
  // paper pages, plus any unknown address (the not-found page), so nothing falls outside the kitchen world
  const paper = UX2 && (/^\/(recipe|results|favorites|history|settings|credits|ingredients|map)/.test(loc.pathname) || (!KNOWN.test(loc.pathname) && loc.pathname !== '/'));
  const warm = UX2 && /^\/cook/.test(loc.pathname);
  const navShown = !WORLD && !HIDE_NAV.some((r) => r.test(loc.pathname));
  return (
    <div className={`isolate mx-auto min-h-dvh w-full max-w-[430px] overflow-x-clip bg-cream md:border-x md:border-line${UX2 ? ' ux2' : ''}${paper ? ' ux2paper' : ''}${warm ? ' ux2warm' : ''}`} dir="rtl">
      <LiveBackdrop />
      {paper && <div className="uxbg" aria-hidden><img src="/art/scene/kitchen-noor-2x.webp" alt="" draggable={false} /></div>}
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:bg-golden focus:p-3">تخطي للمحتوى</a>
      <main id="main" className={paper ? 'paper' : undefined}>
        <Suspense fallback={<div className="min-h-dvh bg-cream" aria-busy />}>
          <AnimatePresence mode="popLayout" initial={false}>
            <Page key={key} plain={plain}>
              <Routes location={loc}>
                <Route path="/" element={WORLD ? <World /> : <Home />} />
                <Route path="/ingredients" element={UX2 ? <Navigate to="/fridge" replace state={{ from: 'world' }} /> : <Ingredients />} />
                <Route path="/fridge" element={<Fridge />} />
                <Route path="/fageny" element={<Fageny />} />
                <Route path="/stove" element={<Stove />} />
                <Route path="/daftar" element={<Daftar />} />
                <Route path="/map" element={UX2 ? <FoodMapWorld /> : <NotFound />} />
                <Route path="/loading" element={<Loading />} />
                <Route path="/results" element={<Results />} />
                <Route path="/recipe/:id" element={UX2 ? <RecipeToCook /> : <RecipeDetail />} />
                <Route path="/d/:id" element={<DishLink />} />
                <Route path="/cook/:id" element={<CookRoute />} />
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
      {!WORLD && <BottomNav />}
      <GearFab />
      <InstallPill />
      <Toaster bottom={navShown ? (loc.pathname === '/' ? 160 : 96) : 96} />
      <OfflineBanner />
      <UpdateBanner />
      {!WORLD && <Welcome ready={splashSeen} />}
      {/* the 3 s splash belongs to a real dish: on a /cook/ address the dish check runs first and a miss goes straight to
          the 404 card (main 2026-12-05). Keyed to the address the tab was opened on, because the miss redirects to
          /not-found and the splash must not come back on top of the card. */}
      <AnimatePresence>{!splashSeen && !unknownEntry && !entry.startsWith('/cook/') && <Splash onDone={() => { markSplashSeen(); set({ splashSeen: true }); }} />}</AnimatePresence>
    </div>
  );
}
