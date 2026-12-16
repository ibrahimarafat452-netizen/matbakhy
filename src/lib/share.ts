// Sharing (main 2026-12-16, Ibrahim via main): one tap opens WhatsApp with a ready line and the app link,
// the phone's own share sheet when it has one, and a copied link on a desktop. The link carries a channel
// tag only (utm_source = whatsapp / share) - no id, no device, nothing that follows a person around.
export const APP_URL = 'https://matbakhy.pages.dev/';

export function shareLink(source: 'whatsapp' | 'share' | 'copy'): string {
  return `${APP_URL}?utm_source=${source}&utm_medium=share`;
}

export const appShareText = (): string => 'مطبخ سندس: قول عندك إيه في التلاجة وهيقولك تاكل إيه النهارده.';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled';

/** The phone's share sheet when the browser has one (WhatsApp is in it), a copy on the desktop, and never a throw. */
export async function shareSomething(text: string, url: string, title?: string): Promise<ShareOutcome> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  if (nav?.share) {
    try { await nav.share({ title, text, url }); return 'shared'; } catch { return 'cancelled'; }
  }
  try { await nav?.clipboard?.writeText(`${text} ${url}`); return 'copied'; } catch { return 'cancelled'; }
}

/** WhatsApp's own composer, for a browser that has no share sheet. */
export const whatsappHref = (text: string, url: string): string => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;

export const shareApp = (): Promise<ShareOutcome> => shareSomething(appShareText(), shareLink('share'));
export const shareDish = (name: string, description: string): Promise<ShareOutcome> =>
  shareSomething(`${name} من مطبخ سندس — ${description}`, shareLink('share'), name);
