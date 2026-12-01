import { defineConfig } from '@playwright/test';
// Uses the system Chrome (channel "chrome") so no browser download is needed. Runs against the production build.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome',
    viewport: { width: 360, height: 740 },
    locale: 'ar-EG',
    launchOptions: { args: ['--no-sandbox'] },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort --host 127.0.0.1 --bypass-lock',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
