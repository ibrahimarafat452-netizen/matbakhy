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
  QUOTA_PER_DAY?: string;
  IP_DAILY_LIMIT?: string;
  BURST_PER_MIN?: string;
  GLOBAL_DAILY_CAP?: string;
  GLOBAL_EXTRAS_CAP?: string;
  QUOTA_LEAN?: string;
  PROVIDER_TIMEOUT_MS?: string;
  OVERALL_TIMEOUT_MS?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITEKEY?: string;
  /** "1" = skip the challenge only when Cloudflare siteverify is unreachable (limits still apply). Default off. */
  TURNSTILE_FAIL_OPEN?: string;
  MOCK_SCENARIO?: string;
  MOCK_DELAY_MS?: string; // deterministic mock latency for e2e; test env only
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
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
