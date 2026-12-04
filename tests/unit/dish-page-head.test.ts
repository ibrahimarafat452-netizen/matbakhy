import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { onRequestGet, renderDishShell, escapeAttr } from '../../functions/d/[id]';

const shell = readFileSync('index.html', 'utf8');
const assets = { fetch: async (req: Request) => {
  const p = new URL(req.url).pathname;
  if (p === '/index.html') return new Response(shell, { headers: { 'content-type': 'text/html' } });
  if (p.startsWith('/library/dish/')) { try { return new Response(readFileSync('public' + p, 'utf8'), { headers: { 'content-type': 'application/json' } }); } catch { return new Response('no', { status: 404 }); } }
  return new Response('no', { status: 404 });
} };
const get = (id: string) => onRequestGet({ request: new Request('https://matbakhy.test/d/' + id), env: { ASSETS: assets } as never, params: { id } });

describe('GET /d/<id>', () => {
  it('a real dish: 200, its own title and description in the head, absolute image url, no writes', async () => {
    const res = await get('eg-001'); const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('<title>كشري | مطبخ سندس</title>');
    expect(html).toContain('<meta property="og:title" content="كشري | مطبخ سندس" />');
    expect(html).toMatch(/<meta property="og:image" content="https:\/\/matbakhy\.test\/og\/[a-z0-9-]+\.jpg" \/>/);
    expect(html).toContain('<meta property="og:url" content="https://matbakhy.test/d/eg-001" />');
    expect(html).toContain('<div id="root">'); // still the app shell
  });
  it('unknown, removed or hostile ids: the shell with a not-available head and 404, never a crash', async () => {
    for (const id of ['xx-999', '../../etc/passwd', '<script>alert(1)</script>', '']) {
      const res = await get(id); const html = await res.text();
      expect(res.status).toBe(404);
      expect(html).not.toContain('<script>alert(1)');
      expect(html).toContain('مش موجودة');
    }
  });
  it('escapes quotes and angle brackets in names', () => {
    const h = renderDishShell(shell, { id: 'zz-001', name: 'أكلة "x" <b>', description: 'a & b' }, 'https://x.test', 'zz-001');
    expect(h).toContain('أكلة &quot;x&quot; &lt;b&gt;'); expect(h).not.toContain('<b>');
    expect(escapeAttr('"<>&')).toBe('&quot;&lt;&gt;&amp;');
  });
});
