/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { appConfig } from './src/app/config.ts';
import { handleGenerate } from './functions/_lib/handler.ts';
import { onRequestGet as quotaGet } from './functions/api/quota.ts';
import { onRequestGet as healthGet } from './functions/api/health.ts';

// Serves the real Pages Function handlers (functions/) with the mock provider during `vite dev` and
// `vite preview`, so the frontend and Playwright run against the actual pipeline without Cloudflare.
// Test-only knobs (never available in production): header x-mock-scenario switches the mock scenario
// (valid | forbidden-main | duplicate | malformed | timeout | empty); budgets are shortened.
function apiDevPlugin(): Plugin {
  const kv = new Map<string, string>();
  const STATE = {
    get: async (k: string) => kv.get(k) ?? null,
    put: async (k: string, v: string) => void kv.set(k, v),
    delete: async (k: string) => void kv.delete(k),
  };
  const baseEnv = {
    APP_ENV: 'test',
    DEVICE_SECRET: 'e2e-dev-secret',
    IP_SALT: 'e2e-dev-salt',
    ALLOWED_ORIGIN: 'http://localhost:4173',
    PROVIDER_TIMEOUT_MS: '1500',
    OVERALL_TIMEOUT_MS: '3000',
    MOCK_DELAY_MS: '200', // deterministic mock latency so e2e can assert loading/skeleton states
    FAIRSHARE_FIXED_ALLOWANCE: '2', // deterministic e2e: 3 guaranteed + 2 extra = 5/day, no capacity math
    BURST_10MIN: '60', // e2e drains the daily quota in one sitting; burst limits are tested separately
    IP_PER_MIN: '60',
    QUOTA_KV: STATE, // handlers read env.QUOTA_KV; STATE is the in-memory KV shim
  };
  const handle = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? '';
    if (!url.startsWith('/api/')) return next();
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
      headers.set('origin', baseEnv.ALLOWED_ORIGIN);
      const webReq = new Request(`http://localhost${url}`, {
        method: req.method,
        headers,
        body: chunks.length && req.method !== 'GET' && req.method !== 'HEAD' ? Buffer.concat(chunks) : undefined,
      });
      const scenario = req.headers['x-mock-scenario'];
      const env = { ...baseEnv, MOCK_SCENARIO: typeof scenario === 'string' ? scenario : 'valid' };
      let out: Response;
      // Test-only: wipes quota and provider-health (breaker) state so e2e tests are isolated.
      if (url.startsWith('/api/__test-reset')) {
        kv.clear();
        out = new Response(null, { status: 204 });
      } else if (url.startsWith('/api/quota')) out = await quotaGet({ request: webReq, env });
      else if (url.startsWith('/api/health')) out = healthGet();
      else if (url.startsWith('/api/recipes/generate')) out = await handleGenerate(webReq, env);
      else return next();
      res.statusCode = out.status;
      out.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (e) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: { code: 'AI_UNAVAILABLE', message: String(e) } }));
    }
  };
  return {
    name: 'loqma-api-dev',
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  };
}

// Page title and PWA manifest name come from src/app/config.ts (single source of the app name).
const fromConfig = () => ({
  name: 'app-name-from-config',
  transformIndexHtml: {
    order: 'pre' as const,
    handler: (html: string) => html.replace(/%APP_NAME%/g, appConfig.name),
  },
  generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => void }) {
    this.emitFile({
      type: 'asset',
      fileName: 'manifest.webmanifest',
      source: JSON.stringify({
        name: appConfig.name,
        short_name: appConfig.name,
        lang: 'ar-EG',
        dir: 'rtl',
        display: 'standalone',
        start_url: '/',
        background_color: '#f8f5ec',
        theme_color: '#f8f5ec',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      }),
    });
  },
});
export default defineConfig({
  plugins: [react(), tailwindcss(), fromConfig(), apiDevPlugin()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rollupOptions: {
      output: {
        // Split heavy vendors into parallel-loaded chunks: lower TBT (smaller parse/execute tasks)
        // without lengthening the module chain (static chunks are modulepreloaded in parallel).
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'motion';
          if (id.includes('react')) return 'react';
          return undefined;
        },
      },
    },
  },
  test: { include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'] },
});
