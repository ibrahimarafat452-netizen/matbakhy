import { defineConfig } from '@playwright/test';
// Real Chrome with a real FCM subscription. Needs `npm run build` output in dist/ (the service worker is written by build-sw).
// ignoreDefaultArgs: Playwright's default flags make Chrome refuse push registration ("permission denied").
export default defineConfig({
  testDir: 'tests/e2e-ui',
  testMatch: /push-real\.spec\.ts/,
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4177', viewport: { width: 390, height: 780 }, locale: 'ar-EG', launchOptions: { executablePath: '/usr/bin/google-chrome', ignoreDefaultArgs: true, args: ['--no-sandbox', '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--password-store=basic'] } },
  webServer: [{ command: 'npx vite preview --outDir dist --port 4177 --strictPort --host 127.0.0.1 --bypass-lock', url: 'http://127.0.0.1:4177', reuseExistingServer: true, timeout: 60_000 }],
});
