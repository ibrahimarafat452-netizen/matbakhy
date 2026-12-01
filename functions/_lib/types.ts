import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}
export interface Env {
  APP_ENV?: string;
  ALLOWED_ORIGIN?: string;
  DEVICE_SECRET?: string;
  IP_SALT?: string;
  QUOTA_GUARANTEED?: string; // guaranteed generations per device per Cairo day (default 3)
  QUOTA_DEVICE_CAP?: string; // hard ceiling per device per day (default 7)
  QUOTA_MAX_EXTRA?: string; // max extra beyond guaranteed (default 4)
  FAIRSHARE_FIXED_ALLOWANCE?: string; // test/dev: skip capacity math, offer this many extra
  IP_DAILY_LIMIT?: string;
  BURST_10MIN?: string; // generations per 10 minutes per device (default 3)
  IP_PER_MIN?: string; // requests per minute per IP (default 5)
  CONCURRENT_PER_DEVICE?: string; // in-flight generations per device (default 1)
  GLOBAL_DAILY_CAP?: string;
  PROVIDER_TIMEOUT_MS?: string;
  OVERALL_TIMEOUT_MS?: string;
  TURNSTILE_SECRET?: string;
  MOCK_SCENARIO?: string;
  MOCK_DELAY_MS?: string; // deterministic mock latency for e2e; test env only
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  CF_ACCOUNT_ID?: string;
  CF_AI_TOKEN?: string;
  WORKERSAI_MODEL?: string;
  QUOTA_KV?: KV;
}

/** What a provider receives. `request` is the sanitised, validated request (mock providers use it to build fixtures). */
export interface AiInput {
  system: string;
  user: string;
  schema: unknown;
  request: GenerateRequest;
  count: number;
  attempt: number;
}
export interface AiProvider {
  name: string;
  model: string;
  /** Returns the parsed JSON value. Throws ProviderError on any failure. Must honour opts.signal. */
  generateRecipes(input: AiInput, opts: { signal: AbortSignal }): Promise<unknown>;
}
