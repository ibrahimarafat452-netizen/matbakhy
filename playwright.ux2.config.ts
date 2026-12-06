import { defineConfig } from '@playwright/test';
// a fresh port per run: a leftover preview on the old port served a stale build and the shots looked current
const PORT = Number(process.env.UX2_PORT || 4176);
// UX2 + world build only: the /map route and the sheet state machine exist only when both flags are on (staging shape).
// Kept separate so this suite does not need the production and demo builds.
export default defineConfig({
  testDir: 'tests/e2e-ui',
  timeout: 45_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { channel: 'chrome', viewport: { width: 390, height: 780 }, locale: 'ar-EG', launchOptions: { args: ['--no-sandbox'] } },
  projects: [{ name: 'ux2', testMatch: /ux2-.*\.spec\.ts/, use: { baseURL: `http://127.0.0.1:${PORT}` } }],
  webServer: [{
    command: `VITE_DISH_SEARCH=1 VITE_DISH_AI=1 VITE_UX2=1 VITE_WORLD=1 VITE_STOVE_SCENE=1 VITE_OPENING_SCENE=1 VITE_FAGENY=1 VITE_EV=1 VITE_DAFTAR=1 VITE_RATING=1 npx vite build --outDir dist-ui-ux2 && npx vite preview --outDir dist-ui-ux2 --port ${PORT} --strictPort --host 127.0.0.1 --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`, reuseExistingServer: !!process.env.REUSE, timeout: 240_000,
  }],
});
