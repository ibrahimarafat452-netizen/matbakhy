// First-run preparation (main 2026-12-16, Ibrahim via main): one continuous download of everything the app needs offline,
// then the app opens and stays offline-capable. Resumable: the cursor survives a closed tab, so a dropped connection
// continues where it stopped instead of starting over.
const DONE = 'matbakhy:prep:v1';
const CURSOR = 'matbakhy:prep:cursor';
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* blocked */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* blocked */ } },
};

// Both end states count as done: someone who walked in with a partial download must not be shown the screen again.
export const prepDone = (): boolean => { const v = ls.get(DONE); return v === 'done' || v === 'skipped'; };
/** The person walked in without finishing the download; a later open retries quietly. */
export const prepSkipped = (): boolean => ls.get(DONE) === 'skipped';
/** Marks the app as usable without finishing the download (the person chose to go in). */
export const skipPrep = (): void => ls.set(DONE, 'skipped');

/** Downloads every file in the manifest once. Returns 'done' | 'offline'. Never throws. */
export async function runPrep(onProgress: (done: number, total: number) => void): Promise<'done' | 'offline'> {
  let files: string[];
  try {
    const res = await fetch('/prep-manifest.json', { cache: 'no-store' });
    if (!res.ok) return 'offline';
    files = (await res.json()) as string[];
  } catch { return 'offline'; }
  let i = Math.min(Number(ls.get(CURSOR) ?? 0) || 0, files.length);
  onProgress(i, files.length);
  for (; i < files.length; i += 1) {
    try {
      await fetch(files[i]!, { cache: 'force-cache' });
    } catch { return 'offline'; }
    ls.set(CURSOR, String(i + 1));
    onProgress(i + 1, files.length);
  }
  ls.set(DONE, 'done');
  ls.del(CURSOR);
  return 'done';
}
