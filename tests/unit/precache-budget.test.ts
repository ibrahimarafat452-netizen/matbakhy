import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sw = readFileSync(new URL('../../scripts/build-sw.mjs', import.meta.url), 'utf8');

/** (a) main 2026-12-05: a first controlled visit pulled ~12 MB / ~600 requests back to back and the tab janked. The precache
 *  keeps what a screen needs before the cook taps anything, and the warm runs late, slow, and never on Save-Data or 2G. */
describe('the service worker warms the library gently', () => {
  it('keeps decorative art out of the precache', () => {
    expect(sw).toContain("const LAZY = ['/art/dish-types/', '/art/map/', '/art/pwa/']");
    expect(sw).toContain('!LAZY.some((p) => f.startsWith(p))');
  });
  it('still precaches the shell and the library data', () => {
    expect(sw).toContain("const FIRST_SCREEN = ['/img/dishes/koshari-1.webp'");
    expect(sw).not.toContain("!f.startsWith('/library/')");
  });
  it('purges cache entries whose stored type does not match the file on activate', () => {
    expect(sw).toContain('const purgeBadEntries = async () => {');
    expect(sw).toContain('await purgeBadEntries();');
    expect(sw).toContain("if (!typeMatches(p, res.headers.get('content-type'))) { await c.delete(req); purged += 1; }");
  });
  it('stores "/" even though the host redirects it', () => {
    expect(sw).toContain("fetch('/', { redirect: 'follow', cache: 'reload' })");
    expect(sw).toContain("await c.put('/', root)");
  });
  it('a missing marker cannot switch the warm off, and the marker is written in a finally', () => {
    expect(sw).toContain('missing = REST.filter((p) => !have.has(p))');
    expect(sw).toContain('} finally {');
    expect(sw).toContain("console.warn('[sw] queue marker failed'");
  });
  it('puts the worker generator in the version, so a worker change gets a new cache name', () => {
    expect(sw).toContain("const genBytes = readFileSync(new URL(import.meta.url)).toString('base64')");
    expect(sw).toContain("+ '|' + genBytes");
  });
  it('keeps the warm alive inside waitUntil, never as a floating promise', () => {
    expect(sw).toContain('e.waitUntil(fillPending())');
    expect(sw).not.toContain('void fillPending()');
    // the warm starts from the fetch handler and from the page's own WARM message, never from activate (that blocked reloads)
    expect(sw.match(/e\.waitUntil\(fillPending\(\)\)/g) || []).toHaveLength(2);
    expect(sw).toContain("if (e.data === 'WARM') e.waitUntil(fillPending());");
    expect(sw).toContain('NOT here: holding activation open');
  });
  it('starts the warm late, leaves a gap between files, and stands down on Save-Data or 2G', () => {
    expect(sw).toContain('const WARM_DELAY_MS = 2500, WARM_GAP_MS = 60');
    expect(sw).toContain('if (c.saveData) return false');
    expect(sw).toContain('/^(slow-2g|2g)$/.test(c.effectiveType');
    expect(sw).toContain('await new Promise((r) => setTimeout(r, WARM_GAP_MS))');
  });
});
