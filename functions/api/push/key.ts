// GET /api/push/key: tells the app whether push reminders are live and gives it the public VAPID key.
import { corsHeaders, json } from '../../_lib/http';
import { parseJwk, publicKeyOf } from '../../_lib/webpush';
import type { Env } from '../../_lib/types';

export const onRequestGet = ({ request, env }: { request: Request; env: Env }) => {
  const headers = corsHeaders(env, request);
  const jwk = parseJwk(env.VAPID_PRIVATE_JWK);
  if (env.REMINDERS_PUSH !== '1' || !jwk || !(globalThis as any).__wrapKV(env.QUOTA_KV)) return json({ enabled: false }, 200, headers);
  return json({ enabled: true, key: publicKeyOf(jwk) }, 200, headers);
};
