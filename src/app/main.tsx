import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { registerSW } from '@/lib/pwa';
import { initEv } from '@/lib/ev';
import { initAnalytics } from '@/lib/analytics';
import { installGlobalErrorReporting } from '@/lib/reportError';
import { App } from '@/ui/app/App';
import { PrepGate } from '@/ui/app/PrepGate';
import { StoreProvider } from '@/ui/app/store';
import { UX2 } from '@/ui/components/world/worldFlag';
import { applyPrefs, usePrefs } from '@/ui/components/ux2/prefs';
import '@/ui/styles/index.css';

if (UX2) applyPrefs();
installGlobalErrorReporting();
initAnalytics(); // a no-op until a Cloudflare beacon token or a Clarity project id is set in src/lib/analytics.ts
initEv();
registerSW();
void import('@/lib/reminder').then((m) => (m.readReminder().enabled ? import('@/lib/pushClient').then((p) => p.refreshPushIfDue()) : undefined)).catch(() => {}); // keeps a push subscription fresh; no-op while the server flag is off
// main 2026-12-16 (Ibrahim via main): the library belongs on the phone. One bundle is fetched and kept in IndexedDB after
// the first paint, so «يلا نشوف» matches on the device instead of waiting on a request.
setTimeout(() => { void import('@/lib/library/localStore').then((m) => m.hydrateLibrary()).catch(() => {}); }, 1200);

/** UX2: the visitor's own «reduce motion» switch also reaches the framer-motion animations (the system setting keeps working too) */
function Motion({ children }: { children: React.ReactNode }) {
  const p = usePrefs();
  return <MotionConfig reducedMotion={UX2 && p.reduceMotion ? 'always' : 'user'}>{children}</MotionConfig>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Motion>
      <StoreProvider>
        <BrowserRouter>
          <PrepGate>
            <App />
          </PrepGate>
        </BrowserRouter>
      </StoreProvider>
    </Motion>
  </StrictMode>,
);
