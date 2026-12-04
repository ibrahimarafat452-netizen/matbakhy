// Prints a fresh VAPID key pair. Run once, put the JWK into BOTH projects as the secret VAPID_PRIVATE_JWK:
//   wrangler pages secret put VAPID_PRIVATE_JWK --project-name matbakhy   and   (cd push-worker && wrangler secret put VAPID_PRIVATE_JWK)
// The public key is derived by the app from the JWK, so nothing else needs configuring. Never commit the output.
import { webcrypto as c } from 'node:crypto';
const k = await c.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const j = await c.subtle.exportKey('jwk', k.privateKey);
console.log(JSON.stringify({ kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }));
