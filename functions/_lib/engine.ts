// Single import point for the shared recipe engine (keeps function imports one level deep).
export {
  aiOutputSchema,
  aiJsonSchema,
  generateRequestSchema,
  buildContext,
  validateRecipes,
  validateOne,
  reasonsSummary,
  normalizeAiOutput,
} from '../../src/lib/recipe-engine/index';
export type { Context, Rejection } from '../../src/lib/recipe-engine/validate';
export type { GenerateRequest, Recipe, QuotaInfo, ApiError, ErrorCode, GenerateResponse, RateLimitReason } from '../../src/lib/recipe-engine/schema';
