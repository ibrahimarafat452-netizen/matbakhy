import { defineConfig } from '@playwright/test';
// E2E for the new UI (src/ui) against the real function handler + mock provider (APP_ENV=test).
// Two builds: production (badge hidden, port 4174) and demo (VITE_DEMO_MODE=true, port 4175).
export default defineConfig({
  testDir: 'tests/e2e-ui',
  timeout: 45_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { channel: 'chrome', viewport: { width: 390, height: 780 }, locale: 'ar-EG', launchOptions: { args: ['--no-sandbox'] } },
  projects: [
    { name: 'prod', testMatch: /ui\.spec\.ts/, use: { baseURL: 'http://127.0.0.1:4174' } },
    { name: 'demo', testMatch: /badge\.spec\.ts/, use: { baseURL: 'http://127.0.0.1:4175' } },
  ],
  webServer: [
    {
      command: 'VITE_NEW_UI=true npx vite build --outDir dist-ui-prod && npx vite preview --outDir dist-ui-prod --port 4174 --strictPort --host 127.0.0.1 --bypass-lock',
      url: 'http://127.0.0.1:4174', reuseExistingServer: !!process.env.REUSE, timeout: 120_000,
    },
    {
      command: 'VITE_NEW_UI=true npx vite build --mode demo --outDir dist-ui-demo && npx vite preview --outDir dist-ui-demo --port 4175 --strictPort --host 127.0.0.1 --bypass-lock',
      url: 'http://127.0.0.1:4175', reuseExistingServer: !!process.env.REUSE, timeout: 120_000,
    },
  ],
});
