// POST /api/recipes/generate (Pages Function). Logic lives in _lib/handler.ts for testability.
import { handleGenerate } from '../../_lib/handler';
import { corsHeaders } from '../../_lib/http';
import type { Env } from '../../_lib/types';

interface PagesContext<E> {
  request: Request;
  env: E;
}

export const onRequestPost = ({ request, env }: PagesContext<Env>) => handleGenerate(request, env);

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
