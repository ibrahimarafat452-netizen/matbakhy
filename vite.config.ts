/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { appConfig } from './src/app/config.ts';

// Page title and PWA manifest name come from src/app/config.ts (single source of the app name).
const fromConfig = () => ({
  name: 'app-name-from-config',
  transformIndexHtml: (html: string) => html.replace('%APP_NAME%', appConfig.name),
  generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => void }) {
    this.emitFile({
      type: 'asset',
      fileName: 'manifest.webmanifest',
      source: JSON.stringify({ name: appConfig.name, short_name: appConfig.name, lang: 'ar-EG', dir: 'rtl', display: 'standalone', start_url: '/', background_color: '#f8f5ec', theme_color: '#f8f5ec' }),
    });
  },
});
export default defineConfig({
  plugins: [react(), tailwindcss(), fromConfig()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'] },
});
