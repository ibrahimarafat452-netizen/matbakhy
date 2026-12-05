// Cold-load contract for production (main 2026-12-05). Every route the app hard-loads must answer 200 text/html with the
// shell; a missing asset must be 404 with no immutable header; the files only middleware guarded must not be the shell.
// Run: node scripts/check-routes.mjs [base]
const BASE = process.argv[2] || 'https://matbakhy.pages.dev';
const ROUTES = ['/', '/fridge', '/fageny', '/stove', '/daftar', '/loading', '/results', '/favorites', '/history', '/settings',
  '/credits', '/ingredients', '/map', '/search', '/cook/eg-001', '/recipe/eg-001', '/cook/mt-062'];
const ASSET = `/assets/nope-${Date.now().toString(36)}.js`;
const GUARDS = ['/.env', '/package.json'];
let bad = 0;
const head = async (p) => {
  const r = await fetch(BASE + p, { headers: { 'cache-control': 'no-cache' } });
  const body = await r.text();
  const low = body.slice(0, 400).toLowerCase();
  return { status: r.status, type: (r.headers.get('content-type') || '').split(';')[0], cache: r.headers.get('cache-control') || '',
    shell: low.includes('<!doctype html'), appshell: low.includes('dir="rtl"') && low.includes('/assets/') };
};
const fail = (m) => { bad++; console.log('FAIL ' + m); };
for (const p of ROUTES) {
  const h = await head(p);
  const ok = h.status === 200 && h.type === 'text/html' && h.appshell;
  if (!ok) fail(`${p} -> ${h.status} ${h.type} shell=${h.shell}`);
  else console.log(`PASS ${p} -> 200 text/html shell`);
}
{
  const h = await head(ASSET);
  const ok = h.status === 404 && !/immutable/.test(h.cache);
  if (!ok) fail(`${ASSET} -> ${h.status} ${h.type} cache=${h.cache}`);
  else console.log(`PASS ${ASSET} -> 404 no immutable`);
}
for (const p of GUARDS) {
  const h = await head(p);
  // the requirement is "not the app shell": 404.html is html too, so the status is what matters here
  const ok = h.status === 404 && h.type === 'text/html' && !h.appshell;
  if (!ok) fail(`${p} -> ${h.status} ${h.type} appshell=${h.appshell}`);
  else console.log(`PASS ${p} -> 404 not the app shell`);
}
{
  const h = await head('/version.json');
  const ok = h.status === 200 && h.type === 'application/json';
  if (!ok) fail(`/version.json -> ${h.status} ${h.type}`);
  else console.log('PASS /version.json -> 200 application/json');
}
{
  const h = await head('/library/dish/eg-001.json');
  const ok = h.status === 200 && h.type === 'application/json';
  if (!ok) fail(`/library/dish/eg-001.json -> ${h.status} ${h.type}`);
  else console.log('PASS /library/dish/eg-001.json -> 200 application/json');
}
console.log(bad ? `\n${bad} FAILED` : '\nall routes pass');
process.exit(bad ? 1 : 0);
