/** The link one cook sends another: the public dish page, tagged src=share so the visit is counted as a share.
 *  No DOM here, so the shape and the fallback order are unit tested. */
export const dishShareUrl = (origin: string, id: string): string => `${origin}/d/${encodeURIComponent(id)}?src=share`;

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';
export type ShareDeps = {
  /** the native share sheet; absent on desktop browsers */
  share?: (data: { title: string; url: string }) => Promise<void>;
  /** clipboard fallback */
  copy?: (text: string) => Promise<void>;
};

/** Native sheet first, clipboard when there is none or it fails. A cancelled sheet is not an error and copies nothing. */
export async function shareDishLink(id: string, name: string, origin: string, deps: ShareDeps): Promise<ShareOutcome> {
  const url = dishShareUrl(origin, id);
  if (deps.share) {
    try { await deps.share({ title: name, url }); return 'shared'; }
    catch (e) { if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled'; }
  }
  if (deps.copy) { try { await deps.copy(url); return 'copied'; } catch { return 'failed'; } }
  return 'failed';
}
