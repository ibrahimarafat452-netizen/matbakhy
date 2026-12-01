import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { ToastProvider, Skeleton } from '@/components/ui';
import Home from '@/pages/Home';
import { RequestProvider } from '@/features/recipe-generation/requestStore';
import { GenerationProvider } from '@/features/recipe-generation/generationStore';
const Ingredients = lazy(() => import('@/pages/Ingredients'));
const Results = lazy(() => import('@/pages/Results'));
const Recipe = lazy(() => import('@/pages/Recipe'));
const Cook = lazy(() => import('@/pages/Cook'));
const Favorites = lazy(() => import('@/pages/Favorites'));
const History = lazy(() => import('@/pages/History'));
const Settings = lazy(() => import('@/pages/Settings'));
const Privacy = lazy(() => import('@/pages/Privacy'));
const NotFound = lazy(() => import('@/pages/NotFound'));
export default function App() {
  return (
    <ToastProvider>
      <RequestProvider>
        <GenerationProvider>
          <BrowserRouter>
          <Suspense
            fallback={
              <div className="p-4">
                <Skeleton className="h-8 w-40" />
              </div>
            }
          >
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="ingredients" element={<Ingredients />} />
                <Route path="results" element={<Results />} />
                <Route path="recipe/:id" element={<Recipe />} />
                <Route path="cook/:id" element={<Cook />} />
                <Route path="favorites" element={<Favorites />} />
                <Route path="history" element={<History />} />
                <Route path="settings" element={<Settings />} />
                <Route path="privacy" element={<Privacy />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
          </BrowserRouter>
        </GenerationProvider>
      </RequestProvider>
    </ToastProvider>
  );
}
