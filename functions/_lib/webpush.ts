// Web Push without a payload. The push message is empty; the service worker writes the words itself
// (curiosity lines from pushCopy.json, picked by Cairo day), so nothing about a dish ever travels through a push
// service and no encryption keys need to be stored. VAPID (RFC 8292) proves the sender: ES256 JWT over WebCrypto.
// The same code runs in Pages Functions (subscribe/key) and in the cron worker (send).

const enc = new TextEncoder();
export const b64u = (buf: ArrayBuffer | Uint8Array): string => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const fromB64u = (s: string): Uint8Array => {
  const p = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};

export interface VapidJwk { kty: 'EC'; crv: 'P-256'; x: string; y: string; d: string }
export const parseJwk = (raw: string | undefined): VapidJwk | null => {
  try { const j = JSON.parse(raw ?? ''); return j && j.kty === 'EC' && j.crv === 'P-256' && j.x && j.y && j.d ? j : null; } catch { return null; }
};
/** Uncompressed public key (65 bytes, base64url): what pushManager.subscribe wants as applicationServerKey. */
export const publicKeyOf = (jwk: VapidJwk): string => { const out = new Uint8Array(65); out[0] = 4; out.set(fromB64u(jwk.x), 1); out.set(fromB64u(jwk.y), 33); return b64u(out); };

export async function vapidHeader(endpoint: string, jwk: VapidJwk, subject: string, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: nowSec + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', { ...jwk, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${publicKeyOf(jwk)}`;
}

/** Only real push services may be stored or called: keeps the cron from being turned into a request cannon. */
export const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export const validEndpoint = (e: unknown): e is string => {
  if (typeof e !== 'string' || e.length > 1000) return false;
  try { const u = new URL(e); return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((r) => r.test(u.hostname)); } catch { return false; }
};

export type SendResult = 'ok' | 'gone' | 'retry' | 'error';
/** Sends one empty push. topic replaces an undelivered push with the same topic; ttl bounds how late it may arrive. */
export async function sendEmptyPush(endpoint: string, jwk: VapidJwk, subject: string, o: { ttlSec: number; topic: string }, fetchFn: typeof fetch = fetch): Promise<SendResult> {
  try {
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { authorization: await vapidHeader(endpoint, jwk, subject), ttl: String(Math.max(60, Math.floor(o.ttlSec))), urgency: 'normal', topic: o.topic, 'content-length': '0' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status >= 200 && res.status < 300) return 'ok';
    if (res.status === 404 || res.status === 410) return 'gone';
    if (res.status === 429 || res.status >= 500) return 'retry';
    return 'error';
  } catch { return 'retry'; }
}
