// GET /api/health. No secrets, no provider calls.
export const onRequestGet = () => new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
