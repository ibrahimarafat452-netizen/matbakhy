// Page analytics (main 2026-12-16, Ibrahim via main). Two ids, both empty until the account has them:
//   CLOUDFLARE_ANALYTICS_TOKEN - Cloudflare dashboard > Web Analytics > matbakhy.pages.dev > the beacon token.
//     The API token this repo deploys with cannot create the Web Analytics site (Authentication error), so the token is
//     copied here once, or the Pages project's own Web Analytics switch is turned on in the dashboard.
//   CLARITY_PROJECT_ID - Microsoft Clarity > Settings > Project ID (Ibrahim has no account yet).
// Empty means nothing is loaded at all: no beacon, no third-party request, no cookie.
export const CLOUDFLARE_ANALYTICS_TOKEN = '';
export const CLARITY_PROJECT_ID = 'zu1h3ui7i8'; // Ibrahim's project, given 2026-12-16

function inject(src: string, attrs: Record<string, string> = {}): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement('script');
  s.src = src;
  s.defer = true;
  s.async = true;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.head.appendChild(s);
}

/** Loads whatever analytics is configured. Called once from the entry point; a no-op while both ids are empty. */
export function initAnalytics(): void {
  if (CLOUDFLARE_ANALYTICS_TOKEN) {
    inject('https://static.cloudflareinsights.com/beacon.min.js', { 'data-cf-beacon': JSON.stringify({ token: CLOUDFLARE_ANALYTICS_TOKEN }) });
  }
  if (CLARITY_PROJECT_ID) {
    // Clarity's own snippet, in its documented shape: the stub has to exist BEFORE the tag script runs, or the tag
    // throws on window.clarity and nothing is collected (measured 2026-12-16: the tag answered 200 and did nothing).
    const w = window as unknown as { clarity?: { q?: unknown[] } };
    w.clarity = w.clarity || (function () { (w.clarity as { q?: unknown[] }).q = (w.clarity as { q?: unknown[] }).q || []; } as unknown as { q?: unknown[] });
    inject('https://www.clarity.ms/tag/' + CLARITY_PROJECT_ID);
  }
}
