// GET /internal/notes?key=... : hidden owner view of the rating-screen notes (nt: KV entries).
// Dark by default: 404 unless NOTES_VIEW_KEY is set as a Pages secret AND matches. HTML, RTL, escaped.
// main 2026-12-16 (Ibrahim via main): the view reads the nt:idx index with one get instead of listing the whole nt: prefix
// on every visit (each visit used to spend one of the 1,000/day free list operations). A missing index is rebuilt once.
import type { Env } from '../_lib/types';

interface PagesContext<E> {
  request: Request;
  env: E;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export const NOTE_INDEX_KEY = 'nt:idx';
/** The note keys to show, newest first: one get in the normal case, one list only when the index is missing (then it is rebuilt). */
async function noteKeys(env: Env): Promise<string[]> {
  const kv = env.QUOTA_KV!;
  try {
    const raw = await kv.get(NOTE_INDEX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed.filter((k): k is string => typeof k === 'string');
    }
  } catch { /* fall through to the one-time rebuild */ }
  const all = await kv.list!({ prefix: 'nt:' });
  const keys = all.keys.map((k) => k.name).filter((n) => !n.startsWith('nt:c:') && n !== NOTE_INDEX_KEY).sort().reverse();
  try { await kv.put(NOTE_INDEX_KEY, JSON.stringify(keys.slice(0, 200)), { expirationTtl: 90 * 86400 }); } catch { /* view still works */ }
  return keys;
}

export const onRequestGet = async ({ request, env }: PagesContext<Env>) => {
  const key = new URL(request.url).searchParams.get('key') ?? '';
  if (!env.NOTES_VIEW_KEY || key !== env.NOTES_VIEW_KEY || !env.QUOTA_KV?.list) return new Response('Not found', { status: 404 });

  const list = await noteKeys(env);
  const names = list.filter((n) => !n.startsWith('nt:c:')).slice(0, 200);
  const rows: string[] = [];
  for (const name of names) {
    try {
      const v = await env.QUOTA_KV.get(name);
      if (!v) continue;
      const e = JSON.parse(v) as { stars?: number; text?: string; ts?: string; dishId?: string; dishName?: string; kind?: string };
      rows.push(`<tr><td>${esc(e.ts ?? '')}</td><td>${e.kind === 'suggestion' ? 'اقتراح' : typeof e.stars === 'number' ? `${e.stars}/5` : ''}</td><td>${esc(e.dishName ?? e.dishId ?? '')}</td><td>${esc(e.text ?? '')}</td></tr>`);
    } catch { /* skip a malformed entry */ }
  }
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ملاحظات مطبخي</title>
<style>body{font-family:'Segoe UI',Tahoma,sans-serif;background:#FFF8EC;color:#5a3410;margin:0;padding:20px}h1{color:#7a3d12;font-size:22px}table{width:100%;border-collapse:collapse;background:#fffdf7}td,th{border:1px solid #E3B96B;padding:8px 10px;text-align:right;font-size:14px;vertical-align:top}th{background:#f3e3c2;color:#7a3d12}td:first-child{white-space:nowrap;direction:ltr;text-align:left}</style></head>
<body><h1>ملاحظات شاشة التقييم (${rows.length})</h1><table><thead><tr><th>التاريخ</th><th>النجوم</th><th>الأكلة</th><th>الملاحظة</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="4">لسه مفيش ملاحظات</td></tr>'}</tbody></table></body></html>`;
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
};
