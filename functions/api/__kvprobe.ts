export const onRequestGet = async ({ env }: { env: any }) =>
  new Response(JSON.stringify({ wrapped: !!env?.QUOTA_KV?.__kvwrapped }), { headers: { 'content-type': 'application/json' } });
