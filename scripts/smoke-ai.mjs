#!/usr/bin/env node
// npm run smoke:ai — verifies real provider keys, model availability and structured-output support
// against the LIVE APIs. Reads .dev.vars (KEY=VALUE per line). Never prints key material.
// Run this after putting real keys in .dev.vars; this is the human verification step the spec asks for.
import { readFileSync, existsSync } from 'node:fs';

const env = {};
if (existsSync('.dev.vars')) {
  for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#')) env[m[1]] = m[2];
  }
}
for (const k of Object.keys(process.env)) if (process.env[k]) env[k] = process.env[k];

const SCHEMA = {
  type: 'object',
  properties: { recipes: { type: 'array', maxItems: 1, items: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } }, reason: { type: 'string' } },
  required: ['recipes'],
};
const SYSTEM = 'You are a recipe engine. Reply with JSON only, matching the schema. Recipe text in Egyptian Arabic.';
const USER = 'data:\n' + JSON.stringify({ task: 'generate_recipes', count: 1, selectedIngredients: ['فراخ', 'رز'], servings: 2 });

async function probe(name, fn) {
  const t = Date.now();
  try {
    const text = await fn();
    JSON.parse(text); // must be JSON
    console.log(`OK   ${name}  ${Date.now() - t}ms  structured JSON returned`);
    return true;
  } catch (e) {
    const msg = String(e?.message ?? e).replace(/[A-Za-z0-9_-]{20,}/g, '[redacted]');
    console.log(`FAIL ${name}  ${Date.now() - t}ms  ${msg}`);
    return false;
  }
}

const checks = [];
if (env.GEMINI_API_KEY) {
  const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
  checks.push(['gemini/' + model, () => probe(`gemini (${model})`, async () => {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: USER }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, maxOutputTokens: 1024 },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json();
    const text = body?.candidates?.[0]?.content?.parts?.map((p) => p?.text ?? '').join('');
    if (!text) throw new Error('empty candidates: ' + JSON.stringify(body?.promptFeedback ?? {}).slice(0, 200));
    return text;
  })]);
}
if (env.GROQ_API_KEY) {
  const model = env.GROQ_MODEL || 'openai/gpt-oss-20b';
  checks.push(['groq/' + model, () => probe(`groq (${model})`, async () => {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: USER }],
        response_format: { type: 'json_schema', json_schema: { name: 'loqma_smoke', schema: SCHEMA, strict: false } },
        max_tokens: 4096,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const text = (await res.json())?.choices?.[0]?.message?.content;
    if (!text) throw new Error('empty choice');
    return text;
  })]);
}
if (env.WORKERSAI_ID && env.WORKERSAI_TOKEN) {
  const model = env.WORKERSAI_MODEL || '@cf/openai/gpt-oss-20b';
  checks.push(['workersai/' + model, () => probe(`workersai (${model})`, async () => {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.WORKERSAI_ID}/ai/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.WORKERSAI_TOKEN}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: USER }],
        response_format: { type: 'json_schema', json_schema: { name: 'loqma_smoke', schema: SCHEMA, strict: false } },
        max_tokens: 4096,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const text = (await res.json())?.choices?.[0]?.message?.content;
    if (!text) throw new Error('empty choice');
    return text;
  })]);
}

if (checks.length === 0) {
  console.log('No provider keys found in .dev.vars or the environment. Nothing to smoke-test yet (see BLOCKERS.md).');
  process.exit(2);
}
let ok = 0;
for (const [, run] of checks) if (await run()) ok++;
console.log(`\n${ok}/${checks.length} providers OK`);
process.exit(ok > 0 ? 0 : 1);
