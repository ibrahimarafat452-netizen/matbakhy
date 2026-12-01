// POST /api/recipes/generate: implemented in Phase 3. Until then it answers honestly that it is not ready.
export const onRequestPost = () => new Response(JSON.stringify({ error: 'not_implemented' }), { status: 501, headers: { 'content-type': 'application/json' } });
