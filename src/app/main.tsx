import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/index.css';
import App from './App';
import { registerSW } from '@/lib/pwa';
import { installGlobalErrorReporting } from '@/lib/reportError';
installGlobalErrorReporting();
registerSW();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
