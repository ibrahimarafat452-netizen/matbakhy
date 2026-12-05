// Build-time prerender of the app shell (Home route). Rendered to static HTML by
// scripts/prerender.mjs and hydrated on the client (hydrateRoot), so the LCP hero
// paints from HTML and is never replaced by a client render.
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { App } from '@/ui/app/App';
import { StoreProvider } from '@/ui/app/store';

export function render(url = '/'): string {
  // The app reads the address the tab opened on to decide whether the splash belongs (never on a 404 address). In the
  // browser that is window.location; while prerendering there is no window, so the address being rendered is handed
  // over here - otherwise dist/404.html would ship the splash on top of the not-found screen.
  (globalThis as { __SSR_ENTRY_PATH__?: string }).__SSR_ENTRY_PATH__ = url;
  return renderToString(
    <StaticRouter location={url}>
      <StoreProvider>
        <App />
      </StoreProvider>
    </StaticRouter>,
  );
}
