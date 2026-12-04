// Edge middleware for every request. Two things the static headers file cannot do per request (QA round 9):
//  1. Every API path in this app answers GET or POST only (OPTIONS for CORS). Pages would otherwise answer a
//     PUT/PATCH/DELETE with an empty 405 body, which reads to the app as a broken server. A typed JSON 405 with a
//     requestId and an Arabic message is what the client's error handling already understands.
//  2. HSTS on every response, including the JSON ones, which the /public headers file does not cover.
import { json, newRequestId } from './_lib/http';
import { t } from '../src/lib/strings';
import type { Env } from './_lib/types';

const ALLOWED = new Set(['GET', 'POST', 'OPTIONS', 'HEAD']);

export const onRequest = async (ctx: { request: Request; env: Env; next: () => Promise<Response> }): Promise<Response> => {
  const url = new URL(ctx.request.url);
  if (url.pathname.startsWith('/api/') && !ALLOWED.has(ctx.request.method)) {
    const res = json(
      { error: { code: 'METHOD_NOT_ALLOWED', message: t.api.methodNotAllowed, requestId: newRequestId() } },
      405,
      { allow: 'GET, POST, OPTIONS' },
    );
    res.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
    return res;
  }
  // Files that do not exist must answer 404, not the app shell with a 200 (QA 3 2026-12-04): a scanner or crawler reading
  // /.env or /package.json would otherwise see a "success".
  if (/^\/(sitemap\.xml|\.env(\..*)?|package(-lock)?\.json|\.git(\/.*)?|.*\.php|.*\.map)$/.test(url.pathname)) {
    return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'strict-transport-security': 'max-age=31536000; includeSubDomains' } });
  }
  const res = await ctx.next();
  const out = new Response(res.body, res);
  out.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  return out;
};
