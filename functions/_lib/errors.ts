export type ProviderErrorCode = 'EXHAUSTED' | 'RATE_LIMIT' | 'UNAVAILABLE' | 'BAD_OUTPUT' | 'CONFIG' | 'BAD_INPUT' | 'TIMEOUT';
/** Every provider failure ends in exactly one class. Messages never contain provider bodies or user text. */
export class ProviderError extends Error {
  constructor(public code: ProviderErrorCode, message?: string, public retryAfterMs?: number) { super(message ?? code); }
}
