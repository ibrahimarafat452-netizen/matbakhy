import { describe, expect, it } from 'vitest';
import { onRequest } from '../../functions/_middleware';
import { onRequestGet as catchAll } from '../../functions/api/[[path]]';
import { onRequestGet as generateGet } from '../../functions/api/recipes/generate';
import type { Env } from '../../functions/_lib/types';

const env = { APP_ENV: 'test', ALLOWED_ORIGIN: 'https://loqma.pages.dev' } as unknown as Env;
const run = (method: string, path: string, inner?: Response) =>
  onRequest({
    request: new Request(`https://s.test${path}`, { method }),
    env,
    next: async () => inner ?? new Response('inner', { status: 200 }),
  });

describe('edge middleware (R9)', () => {
  it('a method the API never uses gets a typed 405 with a requestId and Arabic text', async () => {
    const res = await run('PUT', '/api/recipes/generate');
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, POST, OPTIONS');
    const body = (await res.json()) as { error: { code: string; message: string; requestId: string } };
    expect(body.error.code).toBe('METHOD_NOT_ALLOWED');
    expect(body.error.requestId).toMatch(/^[0-9a-f]{8}$/);
    expect(body.error.message).toMatch(/[\u0600-\u06FF]/);
    expect(res.headers.get('strict-transport-security')).toContain('max-age=31536000');
  });
  it('GET and POST pass through, and every response carries HSTS', async () => {
    for (const m of ['GET', 'POST']) {
      const res = await run(m, '/api/health');
      expect(res.status).toBe(200);
      expect(res.headers.get('strict-transport-security')).toContain('max-age=31536000');
      expect(await res.text()).toBe('inner');
    }
  });
  it('an unknown API path is a 404 with a requestId, not the HTML shell', async () => {
    const res = await catchAll({ request: new Request('https://s.test/api/nope'), env });
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.requestId).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('generate endpoint GET (R9)', () => {
  it('a GET on the generate endpoint is a typed 405 in Arabic with a requestId, not a bare English line', async () => {
    const res = await generateGet({ request: new Request('https://s.test/api/recipes/generate'), env });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST, OPTIONS');
    const body = (await res.json()) as { error: { code: string; message: string; requestId: string } };
    expect(body.error.code).toBe('METHOD_NOT_ALLOWED');
    expect(body.error.requestId).toMatch(/^[0-9a-f]{8}$/);
    expect(body.error.message).toMatch(/[\u0600-\u06FF]/);
    expect(body.error.message).not.toContain('use POST');
  });
});

describe('files that do not exist answer 404 (QA 3 2026-12-04)', () => {
  for (const path of ['/sitemap.xml', '/.env', '/.env.production', '/package.json', '/wp-login.php'])
    it(`${path} is a 404, not the app shell`, async () => expect((await run('GET', path)).status).toBe(404));
  it('real app paths still pass through', async () => expect((await run('GET', '/cook/eg-001')).status).toBe(200));
});
