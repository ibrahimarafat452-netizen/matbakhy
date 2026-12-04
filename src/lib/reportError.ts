// Thin error-reporting interface. No vendor lock: a sink is one function; today it is the
// console (and the quota of nothing else). To add monitoring later, register a sink here —
// call sites never change. Never include user content (ingredients, recipe text) in reports.
export interface ErrorReport {
  message: string;
  source: 'window.onerror' | 'unhandledrejection' | 'boundary' | 'manual';
  stack?: string;
  /** Route path only (no query, no params with user data). */
  path?: string;
}

type Sink = (report: ErrorReport) => void;
const sinks: Sink[] = [];

export function registerErrorSink(sink: Sink): void {
  sinks.push(sink);
}

export function reportError(error: unknown, source: ErrorReport['source'] = 'manual'): void {
  const report: ErrorReport = {
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
    source,
    path: typeof location !== 'undefined' ? location.pathname : undefined,
  };
  if (import.meta.env.DEV) console.error('[reportError]', report);
  for (const sink of sinks) {
    try {
      sink(report);
    } catch {
      /* a broken sink must never break the app */
    }
  }
}

let installed = false;
/** Wire global handlers once (called from main.tsx). */
export function installGlobalErrorReporting(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (e) => reportError(e.error ?? e.message, 'window.onerror'));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'unhandledrejection'));
}
