// Sharing (main 2026-12-16, Ibrahim via main): one tap opens the phone's own share sheet (WhatsApp is in it) with a
// ready line and the app link, and a copied link on a desktop. The link is the bare app URL - no UTM, no tag, nothing
// that follows a person; the channel is read from the referrer instead.
export const APP_URL = 'https://matbakhy.pages.dev/';

export const appShareText = (): string => 'مطبخ سندس: قول عندك إيه في التلاجة وهيقولك تاكل إيه النهارده.';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled';

/** The phone's share sheet when the browser has one, a copy on the desktop, and never a throw. */
export async function shareSomething(text: string, url: string, title?: string): Promise<ShareOutcome> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  if (nav?.share) {
    try { await nav.share({ title, text, url }); return 'shared'; } catch { return 'cancelled'; }
  }
  try { await nav?.clipboard?.writeText(`${text} ${url}`); return 'copied'; } catch { return 'cancelled'; }
}

/** WhatsApp's own composer, for a browser that has no share sheet. */
export const whatsappHref = (text: string, url: string = APP_URL): string => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;

export const shareApp = (): Promise<ShareOutcome> => shareSomething(appShareText(), APP_URL);
export const shareDish = (name: string, description: string): Promise<ShareOutcome> =>
  shareSomething(`${name} من مطبخ سندس — ${description}`, APP_URL, name);
