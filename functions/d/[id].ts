// GET /d/<id>: the public page of one library dish, for a link pasted into WhatsApp (main 2026-12-04).
// It returns the app's own index.html with this dish's title, description and preview image in the head, so the
// link preview is right and the app opens on the dish. Read-only: no KV, no counters, no writes. A removed or unknown id
// answers the same app shell with a plain «not available» head and status 404, never a blank page.
import type { Env } from '../_lib/types';

/** Dishes that have a dedicated 1200x630 preview card under /og/<id>.jpg. Every other dish uses the one branded card. */
export const OG_CARDS: ReadonlySet<string> = new Set<string>([
  // the ten launch dishes, each with its own 1200x630 card under public/og/ (art: dish art agent, 2026-12-04)
  'eg-001', 'eg-057', 'eg-011', 'eg-067', 'eg-045', 'eg-063', 'eg-060', 'eg-014', 'eg-015', 'mt-005',
]);
export const OG_FALLBACK = '/og/default.jpg';
const ID_RE = /^[a-z]{2}-\d{3}$/;

export const escapeAttr = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clip = (s: string, n: number): string => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…');

export type DishHead = { id: string; name: string; description: string } | null;

/** Pure: put one dish's head tags into the app shell. Exported for tests. */
export function renderDishShell(html: string, dish: DishHead, origin: string, id: string): string {
  const title = dish ? `${dish.name} | مطبخ سندس` : 'مطبخ سندس';
  const desc = dish ? clip(dish.description || `${dish.name}، بخطوات واضحة من مطبخ سندس`, 160) : 'الأكلة دي مش موجودة دلوقتي. افتح مطبخ سندس واختار من الأكلات.';
  const card = dish && OG_CARDS.has(dish.id) ? `/og/${dish.id}.jpg` : OG_FALLBACK;
  const url = `${origin}/d/${encodeURIComponent(id)}`;
  const set = (h: string, re: RegExp, tag: string): string => (re.test(h) ? h.replace(re, tag) : h.replace('</head>', `${tag}\n</head>`));
  let h = html;
  h = set(h, /<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(title)}</title>`);
  h = set(h, /<meta name="description"[^>]*>/, `<meta name="description" content="${escapeAttr(desc)}" />`);
  h = set(h, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${escapeAttr(title)}" />`);
  h = set(h, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${escapeAttr(desc)}" />`);
  h = set(h, /<meta property="og:type"[^>]*>/, `<meta property="og:type" content="article" />`);
  h = set(h, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${escapeAttr(origin + card)}" />`);
  h = set(h, /<meta property="og:image:width"[^>]*>/, `<meta property="og:image:width" content="1200" />`);
  h = set(h, /<meta property="og:image:height"[^>]*>/, `<meta property="og:image:height" content="630" />`);
  h = set(h, /<meta name="twitter:card"[^>]*>/, `<meta name="twitter:card" content="summary_large_image" />`);
  h = h.replace('</head>', `<meta property="og:url" content="${escapeAttr(url)}" />\n</head>`);
  return h;
}

export const onRequestGet = async ({ request, env, params }: { request: Request; env: Env; params: { id?: string | string[] } }): Promise<Response> => {
  const origin = new URL(request.url).origin;
  const id = String(Array.isArray(params.id) ? params.id[0] : params.id ?? '');
  const shellRes = env.ASSETS ? await env.ASSETS.fetch(new Request(`${origin}/index.html`)) : null;
  if (!shellRes || !shellRes.ok) return new Response('not available', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  const shell = await shellRes.text();
  let dish: DishHead = null;
  if (ID_RE.test(id)) {
    try {
      const r = await env.ASSETS!.fetch(new Request(`${origin}/library/dish/${id}.json`));
      if (r.ok) { const d = (await r.json()) as { id?: string; name?: string; recipe?: { name?: string; description?: string } }; const name = d.recipe?.name ?? d.name; if (name) dish = { id, name, description: d.recipe?.description ?? '' }; }
    } catch { /* unreadable dish file: the not-available head */ }
  }
  return new Response(renderDishShell(shell, dish, origin, ID_RE.test(id) ? id : ''), {
    status: dish ? 200 : 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': dish ? 'public, max-age=300' : 'no-store' },
  });
};
