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
  const res = await ctx.next();
  const out = new Response(res.body, res);
  out.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  return out;
};
