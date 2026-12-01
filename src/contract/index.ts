// Loqma shared contract v1. Zod schemas + types only; no React, no Cloudflare, no app code.
// Versioning: additive changes bump the minor (v1.1), breaking changes need a new major folder (v2/).
// Every change is recorded in CHANGELOG.md.
export const CONTRACT_VERSION = '1.1.0';
export * from './schema';
export * from './taxonomy';
export * from './storage';
