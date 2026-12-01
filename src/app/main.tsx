import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from '@/lib/pwa';
import { installGlobalErrorReporting } from '@/lib/reportError';
installGlobalErrorReporting();
registerSW();

// Phase 8 integration: VITE_NEW_UI=true boots the loqma-ui app (src/ui). Default keeps the
// Phase 4-7 UI until the wiring is verified and the old UI is deleted (reviewer gate).
async function boot() {
  const root = createRoot(document.getElementById('root')!);
  if (import.meta.env.VITE_NEW_UI === 'true') {
    const [{ BrowserRouter }, { MotionConfig }, { App }, { StoreProvider }] = await Promise.all([
      import('react-router-dom'),
      import('framer-motion'),
      import('@/ui/app/App'),
      import('@/ui/app/store'),
      import('@/ui/styles/index.css'),
    ]);
    root.render(
      <StrictMode>
        <MotionConfig reducedMotion="user">
          <StoreProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </StoreProvider>
        </MotionConfig>
      </StrictMode>,
    );
    return;
  }
  const { default: App } = await import('./App');
  await import('@/styles/index.css');
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
void boot();
