// POST /api/recipes/generate (Pages Function). Logic lives in _lib/handler.ts for testability.
import { handleGenerate } from '../../_lib/handler';
import { corsHeaders, json, newRequestId } from '../../_lib/http';
import { t } from '../../../src/lib/strings';
import type { Env } from '../../_lib/types';

interface PagesContext<E> {
  request: Request;
  env: E;
}

export const onRequestPost = ({ request, env }: PagesContext<Env>) => handleGenerate(request, env);

// GET on the generate endpoint is a client mistake, not a page: answer 405 JSON with the allowed methods (QA round 9).
export const onRequestGet = ({ request, env }: PagesContext<Env>) =>
  json({ error: { code: 'METHOD_NOT_ALLOWED', message: t.api.methodNotAllowed, requestId: newRequestId() } }, 405, { ...corsHeaders(env, request), allow: 'POST, OPTIONS' });

export const onRequestOptions = ({ request, env }: PagesContext<Env>) =>
  new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders(env, request),
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type, x-turnstile-token',
      'access-control-max-age': '86400',
    },
  });
