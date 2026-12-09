// GET /api/quota: the visible per-phone daily counter ({ limit, remaining, used, resetAt }).
// Mints the signed device cookie on first contact. Read-only: never increments.
import { corsHeaders, json } from '../_lib/http';
import { ensureDevice, deviceCookie, signDevice, quotaInfo } from '../_lib/quota';
import type { Env } from '../_lib/types';

interface PagesContext<E> {
  request: Request;
  env: E;
}

export const onRequestGet = async ({ request, env }: PagesContext<Env>) => {
  const device = await ensureDevice(request, env);
  const quota = await quotaInfo((globalThis as any).__wrapKV(env.QUOTA_KV), device.id, env);
  return json(quota, 200, {
    ...corsHeaders(env, request),
    ...(device.isNew ? { 'set-cookie': deviceCookie(device, env, await signDevice(device.id, env)) } : {}),
  });
};

export const onRequestOptions = ({ request, env }: PagesContext<Env>) =>
  new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders(env, request),
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
    },
  });
