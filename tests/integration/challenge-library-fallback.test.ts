// A failed human check must never end the round while the library can still feed her (main 2026-12-04): a phone that
// cannot mint a token gets real reviewed dishes, served as themselves, and the 403 only stands when nothing can answer.
import { describe, expect, it, vi, afterEach } from 'vitest';
afterEach(() => { vi.unstubAllGlobals(); });
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import type { Env } from '../../functions/_lib/types';
import type { GenerateResponse } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, unknown> = {};
for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')); dishes[d.id] = d; }
const prod = (over: Record<string, unknown> = {}): Env => ({ APP_ENV: 'production', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://matbakhy.pages.dev', QUOTA_KV: memKv(), TURNSTILE_SITEKEY: 'k', TURNSTILE_SECRET: 'ts', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', DISH_AI_ENABLED: '1', ...over } as Env);
const spy = () => { const c = { n: 0 }; return { c, p: new StubProvider('stub', 'm', [(i) => { c.n++; return { recipes: mockValidRecipes(i.request, i.count) }; }]) }; };
const timedOut = { 'x-turnstile-diag': 'timeout' };
const dishBody = (name: string) => validBody({ ingredients: [], mode: 'dish', dishName: name, count: 1 } as never);

describe('a failed challenge falls back to the library', () => {
  it('a typed dish name we have comes back as the reviewed library dish, no provider, flagged', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(dishBody('كشري'), timedOut), prod(), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.metadata.model).toBe('library-dish');
    expect(body.metadata.challengeFallback).toBe(true);
    expect(body.recipes.length).toBeGreaterThan(0);
    // served as itself: a library dish never carries the invented/AI tag
    expect(body.recipes.every((r) => !r.aiPrepared && !r.inventedBy)).toBe(true);
    expect(c.n).toBe(0);
  });

  it('a name the library does not have answers with library dishes under an honest substitution flag, not a 403', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(dishBody('باستا ألفريدو'), timedOut), prod(), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.metadata.dishNotInLibrary).toBe(true);
    expect(body.metadata.challengeFallback).toBe(true);
    expect(body.metadata.model.startsWith('library')).toBe(true); // a library dish, never dressed as invented
    expect(body.recipes.length).toBeGreaterThan(0);
    expect(body.recipes.every((r) => !r.aiPrepared && !r.inventedBy)).toBe(true);
    expect(c.n).toBe(0);
  });

  it('a misconfigured deployment still feeds her from the library instead of a bare 403', async () => {
    const { p } = spy();
    const res = await handleGenerate(postGenerate(dishBody('كشري')), prod({ TURNSTILE_SECRET: undefined }), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(200);
    expect(((await res.json()) as GenerateResponse).metadata.challengeFallback).toBe(true);
  });

  it('a normal round the library cannot answer keeps its 403', async () => {
    const { c, p } = spy();
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فاصوليا' }], mealType: 'dinner', count: 3 }), timedOut), prod(), { providers: [p], libraryIndex: index, libraryDishes: dishes as never });
    expect(res.status).toBe(403);
    expect(c.n).toBe(0);
  });
});
