// Catch-all for /api/* paths with no handler of their own. Pages would otherwise answer an unknown API path with a
// 200 and the app's HTML shell, which reads as success to any client (QA round 9). Typed 404 JSON instead.
import { corsHeaders, json, newRequestId } from '../_lib/http';
import { t } from '../../src/lib/strings';
import type { Env } from '../_lib/types';

const notFound = ({ request, env }: { request: Request; env: Env }) =>
  json({ error: { code: 'NOT_FOUND', message: t.api.errors.INVALID_REQUEST, requestId: newRequestId() } }, 404, corsHeaders(env, request));

export const onRequest = notFound;
export const onRequestGet = notFound;
export const onRequestPost = notFound;
export const onRequestPut = notFound;
export const onRequestPatch = notFound;
export const onRequestDelete = notFound;
