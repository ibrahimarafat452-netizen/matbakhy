import { defineConfig } from '@playwright/test';
// Offline precache verification against the real production build (`npm run build` -> dist + sw.js).
// The service worker precaches the whole app shell, so the app must open with the network switched off.
export default defineConfig({
  testDir: 'tests/e2e-ui',
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { channel: 'chrome', viewport: { width: 390, height: 780 }, locale: 'ar-EG', launchOptions: { args: ['--no-sandbox'] } },
  projects: [{ name: 'precache', testMatch: /precache\.spec\.ts/, use: { baseURL: 'http://127.0.0.1:4177' } }],
  webServer: [{
    command: 'npx vite preview --outDir dist --port 4177 --strictPort --host 127.0.0.1 --bypass-lock',
    url: 'http://127.0.0.1:4177', reuseExistingServer: !!process.env.REUSE, timeout: 120_000,
  }],
});
