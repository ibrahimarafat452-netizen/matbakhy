import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number; metadata?: unknown }): Promise<void>;
  delete(key: string): Promise<void>;
  list?(opts?: { prefix?: string }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor: string }>; // real binding always has it; test fakes may not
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
  EV_ENABLED?: string; // "1" = usage counters on (default off)
  EV_DAILY_WRITE_CAP?: string;
  FAIL_DAILY_CAP?: string; // failed generations allowed per UTC day before providers are skipped (default 30)
  EV_VIEW_KEY?: string; // secret gating GET /api/ev (unset = dark)
  NOTES_VIEW_KEY?: string; // secret gating GET /internal/notes (unset = the page stays dark)
  TURNSTILE_SITEKEY?: string;
  /** "1" = skip the challenge only when Cloudflare siteverify is unreachable (limits still apply). Default off. */
  TURNSTILE_FAIL_OPEN?: string;
  MOCK_SCENARIO?: string;
  MOCK_DELAY_MS?: string; // deterministic mock latency for e2e; test env only
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  /** Comma list of provider names that get the compact prompt (about half the input tokens), e.g. 'groq-gpt-oss-120b'. Empty = off (default). Weaker models fail validation with it. */
  PROMPT_COMPACT?: string;
  /** Comma list of provider names whose output also goes through the content screen (name vs ingredients, duplicates). Empty = off (default). */
  QUALITY_SCREEN?: string;
  /** comma list of extra Groq models on the same key (own quota pool each). Default unset = off. */
  GROQ_EXTRA_MODELS?: string;
  /** max_tokens for count=1 on Groq (e.g. 2500). Unset = 4096. */
  GROQ_MAX_TOKENS_ONE?: string;
  /** comma list of extra Gemini models, called without responseJsonSchema. Default unset = off. */
  GEMINI_EXTRA_MODELS?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  ZAI_API_KEY?: string;
  /** 'mock' = explicit mock provider only (staging default); anything else = the real chain */
  AI_PROVIDERS?: string;
  /** '1' = AI enrichment (meal fit, variety, no repeats, invention deny list). Default off. */
  LIBRARY_ENRICH?: string;
  ZAI_MODEL?: string;
  CF_ACCOUNT_ID?: string;
  CF_AI_TOKEN?: string;
  WORKERSAI_MODEL?: string;
  /** Web Push meal reminders: "1" = the subscribe API and the cron worker are live. Default off. */
  REMINDERS_PUSH?: string;
  /** VAPID private key as a JWK JSON string (secret). The public key is derived from it. */
  VAPID_PRIVATE_JWK?: string;
  /** VAPID contact, mailto: or https: URL. */
  VAPID_SUBJECT?: string;
  FB_DAILY_CAP?: string; FB_IP_CAP?: string; PUSH_SUB_DAILY_CAP?: string; PUSH_SUB_IP_CAP?: string; PUSH_SUB_DEVICE_CAP?: string;
  QUOTA_KV?: KV;
  /** Pages static-assets binding (automatic on Pages Functions); used to read the static reviewed-library index. */
  ASSETS?: { fetch(input: Request): Promise<Response> };
  /** "1" = recipe library: strong core match serves a stored dish before the AI chain; generations are stored back. Default off. */
  LIBRARY_ENABLED?: string;
  /** "1" = a library serve uses one of the device's daily generations. Default off (owner decision pending). */
  LIBRARY_COUNTS_QUOTA?: string;
  /** "1" = a library match returns ALL strong matches plus near misses (missing 1-2 items). Default off. */
  LIBRARY_MULTI?: string;
  /** "1" stores each AI dish in KV (1 write per dish + 1 index write); "0" never; unset = on only when LIBRARY_MULTI is not "1". */
  LIBRARY_INTAKE?: string;
  /** "1" = serve dishes the reviewer has not passed yet. Default off (owner decision pending). */
  LIBRARY_SERVE_UNREVIEWED?: string;
  /** "1" = «فاجئني» invent mode accepted (owner 2026-12-02). Default off everywhere until the owner approves after his phone test. */
  INVENT_ENABLED?: string;
  /** "1" = dish-by-name AI on a search miss (main 2026-12-03). Default off. */
  DISH_AI_ENABLED?: string;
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
