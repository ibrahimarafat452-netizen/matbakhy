import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { OG_CARDS, OG_FALLBACK, onRequestGet } from '../../functions/d/[id]';

const shell = readFileSync('index.html', 'utf8');
const assets = { fetch: async (req: Request) => {
  const p = new URL(req.url).pathname;
  if (p === '/index.html') return new Response(shell, { headers: { 'content-type': 'text/html' } });
  if (p.startsWith('/library/dish/')) { try { return new Response(readFileSync('public' + p, 'utf8'), { headers: { 'content-type': 'application/json' } }); } catch { return new Response('no', { status: 404 }); } }
  return new Response('no', { status: 404 });
} };
const get = (id: string) => onRequestGet({ request: new Request('https://matbakhy.test/d/' + id), env: { ASSETS: assets } as never, params: { id } });

/** JPEG width/height read from the SOF marker, so the check reads the file itself and not its name. */
function jpegSize(buf: Buffer): { w: number; h: number } | null {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1]!;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    const len = buf.readUInt16BE(i + 2);
    if (len < 2) return null;
    i += 2 + len;
  }
  return null;
}

describe('share cards', () => {
  it('every id in OG_CARDS has its own 1200x630 card on disk', () => {
    expect(OG_CARDS.size).toBe(10);
    for (const id of OG_CARDS) {
      const f = `public/og/${id}.jpg`;
      expect(existsSync(f), f).toBe(true);
      expect(jpegSize(readFileSync(f)), f).toEqual({ w: 1200, h: 630 });
    }
  });
  it('the fallback card exists at the same size', () => {
    const f = 'public' + OG_FALLBACK;
    expect(existsSync(f), f).toBe(true);
    expect(jpegSize(readFileSync(f)), f).toEqual({ w: 1200, h: 630 });
  });
  it('a shared link returns an og:image that resolves to a real file', async () => {
    for (const id of OG_CARDS) {
      const res = await get(id);
      expect(res.status, id).toBe(200);
      const html = await res.text();
      const url = html.match(/<meta property="og:image" content="([^"]+)" \/>/)?.[1];
      expect(url, id).toBeTruthy();
      expect(url!.startsWith('https://matbakhy.test/'), id).toBe(true); // absolute, so WhatsApp and iMessage can fetch it
      expect(existsSync('public' + new URL(url!).pathname), `${id} -> ${url}`).toBe(true);
    }
  });
  it('a dish without a card uses the branded fallback', async () => {
    const html = await (await get('eg-999')).text();
    expect(html).toContain(`content="https://matbakhy.test${OG_FALLBACK}"`);
  });
});
