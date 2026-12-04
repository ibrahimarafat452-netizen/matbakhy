/** Runtime feature gates read from the server, never baked into the bundle.
 *  Dish-by-name AI has exactly one owner: DISH_AI_ENABLED on the Pages project. The client asks /api/health once per
 *  session and shows the button only when the server says true, so turning it off takes effect without a rebuild and a
 *  stale bundle can never offer a button the server would refuse (main 2026-12-04: one server gate read at runtime). */

/** True only for an explicit boolean true. Offline, a 5xx, HTML, or a missing field all mean off. */
export function dishAiFromHealth(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false;
  return (body as { dishAI?: unknown }).dishAI === true;
}

let cached: boolean | null = null;
let inflight: Promise<boolean> | null = null;

/** One request per session; a failure is remembered as off and never retried in a loop. */
export function loadDishAi(): Promise<boolean> {
  if (cached !== null) return Promise.resolve(cached);
  if (inflight) return inflight;
  inflight = (async () => {
    let on = false;
    try {
      const res = await fetch('/api/health', { cache: 'no-store', headers: { accept: 'application/json' } });
      on = res.ok ? dishAiFromHealth(await res.json()) : false;
    } catch {
      on = false;
    }
    cached = on;
    inflight = null;
    return on;
  })();
  return inflight;
}

/** Test seam only: forget the session answer. */
export function resetDishAiForTests(): void {
  cached = null;
  inflight = null;
}
