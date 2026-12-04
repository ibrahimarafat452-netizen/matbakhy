// GET /api/health. No secrets, no provider calls. Reports which providers the chain would use (names only), so a deploy preflight can see a missing key.
import { buildProviders } from '../_lib/providers';
import type { Env } from '../_lib/types';

export const onRequestGet = ({ env }: { env: Env }) => {
  const providers = buildProviders(env).map((p) => p.name);
  // mock = a mock provider is actually in the chain (never outside test/dev); libraryOnly = no provider at all, so
  // answers come from the reviewed library only. Reporting them separately stops a library-only deploy from looking
  // like a mock one, and stops a mock from hiding behind a non-empty chain.
  return new Response(JSON.stringify({ ok: true, env: env.APP_ENV ?? 'unknown', providers, mock: providers.some((n) => n === 'mock' || n.startsWith('sim-')), libraryOnly: providers.length === 0 }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
};
