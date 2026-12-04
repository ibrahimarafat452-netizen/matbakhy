#!/usr/bin/env node
// npm run smoke:prod -- https://matbakhy.pages.dev
// Post-deploy HTTP smoke against the LIVE site. Sends no secrets, runs no real
// generation (the tokenless generate probe must be rejected before quota is touched).
// Exit 0 only if every check passes.
const base = (process.argv[2] || '').replace(/\/+$/, '');
if (!/^https:\/\//.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
  console.error('usage: node scripts/smoke-prod.mjs https://<pages-domain>');
  process.exit(2);
}

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
};
const KEY_PATTERNS = [/AIza[0-9A-Za-z_-]{10,}/, /gsk_[0-9A-Za-z]{10,}/];
const noLeaks = (name, text) => check(`${name}: no key material in response`, !KEY_PATTERNS.some((p) => p.test(text)));

// 1. health
{
  const res = await fetch(`${base}/api/health`);
  const text = await res.text();
  let ok = false;
  try { ok = res.status === 200 && JSON.parse(text).ok === true; } catch { /* not json */ }
  check('GET /api/health -> 200 { ok: true }', ok, `status ${res.status}`);
  noLeaks('health', text);
}

// 2. quota shape + device cookie
{
  const res = await fetch(`${base}/api/quota`);
  const text = await res.text();
  let q = null;
  try { q = JSON.parse(text); } catch { /* not json */ }
  const shape = q && ['limit', 'remaining', 'used', 'resetAt'].every((k) => typeof q[k] === 'number');
  check('GET /api/quota -> QuotaInfo shape', res.status === 200 && !!shape, `status ${res.status}`);
  const cookie = res.headers.get('set-cookie') ?? '';
  check('quota sets HttpOnly device cookie', /loqma_did=/.test(cookie) && /httponly/i.test(cookie), cookie ? 'cookie present' : 'NO set-cookie');
  noLeaks('quota', text);
}

// 3. tokenless generate that needs the AI must be rejected BEFORE quota is consumed (Turnstile guards only the AI path;
//    library answers need no token). The probe uses an ingredient with no library match.
//    If Turnstile is not configured yet this returns something else; that is a FAIL
//    for a production check (the challenge must be on at launch).
{
  const res = await fetch(`${base}/api/recipes/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ingredients: [{ name: 'كيوي', role: 'main' }, { name: 'جوز الهند', role: 'main' }], // not pantry, nothing in the library: the only shape that reaches the challenge (a pantry item alone now answers 422 before it)
      mealType: 'any', servings: 2,
      preferences: { healthy: false, quick: false },
      excludedRecipeNames: [], count: 1,
    }),
  });
  const text = await res.text();
  let code = '';
  try { code = JSON.parse(text)?.error?.code ?? ''; } catch { /* not json */ }
  check('POST /api/recipes/generate without token -> 403 CHALLENGE_REQUIRED', res.status === 403 && code === 'CHALLENGE_REQUIRED', `status ${res.status}, code ${code || 'none'}`);
  noLeaks('generate', text);
}

// 4. CORS: the preflight reflects ONLY the configured origin (plain GETs carry no ACAO by design)
{
  const url = new URL(base);
  const good = await fetch(`${base}/api/recipes/generate`, { method: 'OPTIONS', headers: { origin: url.origin, 'access-control-request-method': 'POST' } });
  const goodAllow = good.headers.get('access-control-allow-origin');
  check('CORS preflight allows the app origin', good.status === 204 && goodAllow === url.origin, `status ${good.status}, ${goodAllow ?? 'no header'}`);
  const evil = await fetch(`${base}/api/recipes/generate`, { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
  const evilAllow = evil.headers.get('access-control-allow-origin');
  check('CORS does not reflect an arbitrary origin', evilAllow !== 'https://evil.example' && evilAllow !== '*', evilAllow ?? 'no header');
}

// 5. security headers on the shell
{
  const res = await fetch(`${base}/`);
  const csp = res.headers.get('content-security-policy') ?? '';
  check('CSP present on /', csp.length > 0 && /default-src/.test(csp));
  check('Turnstile origin in CSP', /challenges\.cloudflare\.com/.test(csp));
}

// 6. deployed JS bundles carry no key material
{
  const html = await (await fetch(`${base}/`)).text();
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]);
  check('shell references at least one JS bundle', srcs.length > 0, `${srcs.length} bundle(s)`);
  for (const src of srcs) {
    const js = await (await fetch(new URL(src, base))).text();
    noLeaks(`bundle ${src.split('/').pop()}`, js);
  }
}

console.log(failures === 0 ? '\nall smoke checks passed' : `\n${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
