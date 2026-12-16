// Page analytics (main 2026-12-16, Ibrahim via main). Two ids, both empty until the account has them:
//   CLOUDFLARE_ANALYTICS_TOKEN - the beacon token from Cloudflare Web Analytics for matbakhy.pages.dev.
//     The owner turns it on in the Pages project; the API token this repo deploys with cannot create it.
//   CLARITY_PROJECT_ID - Microsoft Clarity project id (Ibrahim: zu1h3ui7i8, 2026-12-16).
// Empty means nothing is loaded at all: no beacon, no third-party request, no cookie.
export const CLOUDFLARE_ANALYTICS_TOKEN = '';
export const CLARITY_PROJECT_ID = 'zu1h3ui7i8';

function inject(src: string, attrs: Record<string, string> = {}): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement('script');
  s.src = src;
  s.async = true;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.head.appendChild(s);
}

/** Loads whatever analytics is configured. Called once from the entry point; a no-op while both ids are empty. */
export function initAnalytics(): void {
  if (typeof window === 'undefined') return;
  if (CLOUDFLARE_ANALYTICS_TOKEN) {
    inject('https://static.cloudflareinsights.com/beacon.min.js', { 'data-cf-beacon': JSON.stringify({ token: CLOUDFLARE_ANALYTICS_TOKEN }) });
  }
  if (CLARITY_PROJECT_ID) {
    // Microsoft's own snippet, verbatim in shape: the queue stub must exist on window BEFORE the tag loads, or the
    // tag throws on window.clarity and collects nothing (measured 2026-12-16: the tag answered 200 and did nothing).
    type ClarityQueue = { (...args: unknown[]): void; q?: unknown[] };
    const w = window as unknown as { clarity?: ClarityQueue };
    w.clarity = w.clarity || function (...args: unknown[]) { (w.clarity!.q = w.clarity!.q || []).push(args); };
    inject('https://www.clarity.ms/tag/' + CLARITY_PROJECT_ID);
  }
}
