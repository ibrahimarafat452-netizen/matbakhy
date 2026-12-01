import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { registerSW } from '@/lib/pwa';
import { installGlobalErrorReporting } from '@/lib/reportError';
import { App } from '@/ui/app/App';
import { StoreProvider } from '@/ui/app/store';
import '@/ui/styles/index.css';

installGlobalErrorReporting();
registerSW();

createRoot(document.getElementById('root')!).render(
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
