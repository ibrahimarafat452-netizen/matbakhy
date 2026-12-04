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
    // UX2 + world build: the /map route and the sheet state machine only exist when both flags are on (staging shape).
    { name: 'ux2', testMatch: /ux2-.*\.spec\.ts/, use: { baseURL: 'http://127.0.0.1:4176' } },
  ],
  webServer: [
    {
      command: 'npx vite build --outDir dist-ui-prod && npx vite preview --outDir dist-ui-prod --port 4174 --strictPort --host 127.0.0.1 --bypass-lock',
      url: 'http://127.0.0.1:4174', reuseExistingServer: !!process.env.REUSE, timeout: 120_000,
    },
    {
      command: 'npx vite build --mode demo --outDir dist-ui-demo && npx vite preview --outDir dist-ui-demo --port 4175 --strictPort --host 127.0.0.1 --bypass-lock',
      url: 'http://127.0.0.1:4175', reuseExistingServer: !!process.env.REUSE, timeout: 120_000,
    },
    {
      command: 'VITE_UX2=1 VITE_WORLD=1 VITE_OPENING_SCENE=1 VITE_STOVE_SCENE=1 VITE_FAGENY=1 VITE_DAFTAR=1 VITE_RATING=1 VITE_DISH_SEARCH=1 VITE_DISH_AI=1 VITE_EV=1 npx vite build --outDir dist-ui-ux2 && npx vite preview --outDir dist-ui-ux2 --port 4176 --strictPort --host 127.0.0.1 --bypass-lock',
      url: 'http://127.0.0.1:4176', reuseExistingServer: !!process.env.REUSE, timeout: 120_000,
    },
  ],
});
