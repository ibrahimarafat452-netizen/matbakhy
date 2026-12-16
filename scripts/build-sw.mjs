// Post-build service worker generator ("equivalent" of Workbox, zero dependencies, fully auditable).
// Precaches the app shell + hashed assets, runtime-caches static GETs, NEVER caches /api/*,
// navigation falls back to the cached shell when offline. Runs after `vite build` (npm run build).
// 2026-12-05: the precache is the shell and the index only (72 entries). Dish text, art and social images are fetched on
// first view and filled by a capped idle warm, so a fresh install never races the first screen for the connection.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

// Words for the server meal push (src/lib/pushCopy.json mirrors lib/reminderCopy.ts; tests/unit/push.test.ts keeps them equal).
const pushCopy = JSON.parse(readFileSync(new URL('../src/lib/pushCopy.json', import.meta.url), 'utf8'));

const DIST = new URL('../dist/', import.meta.url).pathname;
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [`/${join(dir, e.name).slice(DIST.length)}`.replace(/\/+/g, '/')],
  );
// First-screen photos (Home hero and the first dish cards, 179 KB in total) are precached so the offline first screen is not empty.
const FIRST_SCREEN = [];
// Kept out of the precache: anything a screen only fetches when it is actually shown. They are cached by the fetch
// handler on first view (main 2026-12-05: /art/ and /og/ join the list - a first visit's warm was pulling 83 art files
// while the visible card art waited).
const RUNTIME_ONLY = ['/art/', '/og/'];
// main 2026-12-16 (Ibrahim via main): the ingredient tiles and «فاجئني»'s own art are precached, so a first offline visit is
// not a row of cream boxes. Everything else under /art/ stays runtime-cached (dish art alone is 33 MB).
const PRECACHE_ART = [
  '/art/ing/',
  '/art/scene/fageny-closed-2x.webp',
  '/art/scene/fageny-open-2x.webp',
  '/art/mascot/girl/celebrate.webp',
  '/art/mascot/girl/surprised.webp',
];
const isPrecacheArt = (f) => PRECACHE_ART.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p));
const allFiles = walk(DIST).filter(
  (f) =>
    !f.endsWith('.map') &&
    !f.endsWith('sw.js') &&
    !f.endsWith('_headers') &&
    !f.endsWith('_routes.json') &&
    !f.endsWith('.gitkeep'),
);
// main 2026-12-05: the 595 dish files are NOT precached any more. They sat at the head of the warm queue and competed
// with the first screen's own images: QA measured the card art at naturalWidth 0 for 15-20 s at 390 and still blank at
// 35 s at 360 on a fresh install (cleared storage + worker). The fetch handler now caches them on demand, and the idle
// warm fills a small batch per visit, so the library still becomes offline-usable without ever racing a visible image.
const dishFiles = allFiles.filter((f) => f.startsWith('/library/dish/'));
const files = allFiles.filter(
  (f) =>
    !f.startsWith('/library/dish/') &&
    (!RUNTIME_ONLY.some((p) => f.startsWith(p)) || isPrecacheArt(f)) &&
    (!f.startsWith('/img/') || FIRST_SCREEN.includes(f)), // dish/ingredient photos: runtime-cached on first view (main 2026-12-05: a first visit downloaded 12 MB of precache and the tab janked for ~90 s on a slow link)
);
// The worker's own bytes are part of the version too (main 2026-12-05): sw.js is excluded from `files`, so a change to this
// generator used to keep the same VERSION and the same cache name, which made a worker-only fix look like nothing shipped.
const genBytes = readFileSync(new URL(import.meta.url)).toString('base64');
const version = createHash('sha256')
  .update(
    files.map((f) => f + readFileSync(join(DIST, f)).length).join('|') +
      '|' + dishFiles.map((f) => f + readFileSync(join(DIST, f)).length).join('|') +
      '|' + genBytes,
  )
  .digest('hex')
  .slice(0, 12);

// Precached paths, split once here so the worker itself carries plain arrays (no regex in the template).
// Order matters (main 2026-12-05): if the cook closes the app two seconds in, they must still open offline with a library.
// Root document, shell, then the library index and the dish text, and only then art and photos.
const RANK = (f) =>
  f === '/' ? 0 : f === '/index.html' ? 1 : f.endsWith('.webmanifest') ? 2 : /\.(js|css|woff2?)$/.test(f) ? 3
  // main 2026-12-16: the precached art warms right after the shell, before the library JSON. Measured: with the library
  // files first, WARM_CAP ran out before the ingredient tiles and a first offline visit showed 7 of 41 images.
  : isPrecacheArt(f) ? 3.5
  : f === '/library/index.json' ? 4 : f.startsWith('/library/dish/') ? 5 : f.startsWith('/art/') || f.startsWith('/img/') ? 7 : 6;
const ordered = files.filter((f) => f !== '/index.html').sort((a, b) => RANK(a) - RANK(b));
const precache = ['/', '/index.html', ...ordered];
// The shell (HTML, JS, CSS, fonts, manifest) is small and must land together, so one atomic addAll installs it.
const shellFiles = precache.filter((p) => p === '/' || p === '/index.html' || /\.(js|css|woff2?|webmanifest)$/.test(p));
// Art and the library are ~7 MB: fetched one by one so one slow or failed file never fails the install, and anything
// that failed is retried on the next visit.
const restFiles = precache.filter((p) => !shellFiles.includes(p));

const sw = `// matbakhy service worker (generated by scripts/build-sw.mjs at build time; do not edit).
const VERSION = '${version}';
const CACHE = 'matbakhy-' + VERSION;
const PRECACHE = ${JSON.stringify(precache)};
const SHELL = ${JSON.stringify(shellFiles)};
const REST = ${JSON.stringify(restFiles)};
const DISH = ${JSON.stringify(dishFiles)};
// the warm queue: the small leftover precache entries first, then the dish files a batch at a time
const QUEUE = [...REST, ...DISH];
// main 2026-12-05: a visit fills at most this many queue entries, so a first visit never turns into 595 background
// fetches. The marker carries the remainder to the next visit.
// main 2026-12-16: 64 so one visit warms the whole precached art set (50 files) plus the library JSON; measured, the old
// 40 stopped at the ingredient tiles. The rest of the queue is still spread over later visits.
const WARM_CAP = 64;
const PENDING = '/__precache-pending';
// The type each precached file must come back as. Anything else (the HTML shell, an error page) is never stored.
const expectedType = (p) => /\.(js|css|png|svg|webp|jpe?g|avif|woff2?|webmanifest|json)$/.test(p);
const typeMatches = (p, ct) => {
  if (!ct) return false;
  const t = ct.toLowerCase();
  if (/\\.js$/.test(p)) return /javascript|ecmascript/.test(t);
  if (/\\.css$/.test(p)) return /text\\/css/.test(t);
  if (/\\.json$/.test(p)) return /json/.test(t);
  if (/\\.woff2?$/.test(p)) return /font/.test(t);
  if (/\\.webmanifest$/.test(p)) return /json|manifest/.test(t);
  return /^image\\//.test(t);
};

let fillStarted = false;

const WARM_DELAY_MS = 4000, WARM_GAP_MS = 150;
const warmAllowed = () => {
  const n = self.navigator || {};
  const c = n.connection || n.mozConnection || n.webkitConnection;
  if (!c) return true;
  if (c.saveData) return false;
  return !/^(slow-2g|2g)$/.test(c.effectiveType || '');
};
const fillPending = async () => {
  // a warm that ends (finished, failed or shut down) must clear the flag, or the next trigger is a silent no-op
  try { await fillOnce(); } finally { fillStarted = false; }
};
const fillOnce = async () => {
  if (!warmAllowed()) return;
  const c = await caches.open(CACHE);
  // the PENDING marker is written by install; a warm that starts from the page's message can arrive a beat before it
  // exists, so give it one short retry instead of returning and leaving the queue unstarted (reviewer 2026-12-05)
  let saved = await c.match(PENDING);
  if (!saved) { await new Promise((r) => setTimeout(r, 600)); saved = await c.match(PENDING); }
  let missing = [];
  if (saved) { try { missing = await saved.json(); } catch { missing = []; } }
  if (!Array.isArray(missing) || !missing.length) {
    // No marker (or an unreadable one) means we cannot know where we stopped, not that there is nothing to do: take what is
    // already cached out of the full list and carry on. A missing marker can never switch the warm off (main 2026-12-05).
    const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
    missing = QUEUE.filter((p) => !have.has(p));
  }
  if (!missing.length) { await c.delete(PENDING); return; }
  // main 2026-12-05: warm slowly. A first controlled visit used to pull every queued file back to back (12 MB, ~600
  // requests) and starve the page's own requests on a slow link. Now it starts a couple of seconds after the page has
  // settled, takes one file at a time with a gap, and never starts at all when the cook asked to save data or is on 2G.
  await new Promise((r) => setTimeout(r, WARM_DELAY_MS));
  // Resume, don't restart (main 2026-12-05): the queue on disk shrinks as files land, so a worker that is shut down mid-warm
  // continues from where it stopped on the next trigger instead of redoing the same head of the list forever.
  const still = missing.slice();
  // main 2026-12-05: one small batch per visit, fetched at low priority so a visible image always wins the queue, and
  // paused between files. cache.add() cannot carry a priority, so fetch + put is used instead.
  const batch = still.slice(0, WARM_CAP);
  let guard = batch.length * 2;
  try {
    while (batch.length && guard-- > 0) {
      const p = batch[0];
      try {
        const res = await fetch(p, { priority: 'low' });
        if (!res || !res.ok) throw new Error('warm fetch ' + (res && res.status));
        await c.put(p, res);
        batch.shift();
        const k = still.indexOf(p); if (k >= 0) still.splice(k, 1);
      } catch { batch.push(batch.shift()); }
      await c.put(PENDING, new Response(JSON.stringify(still)));
      await new Promise((r) => setTimeout(r, WARM_GAP_MS));
    }
  } finally {
    if (!still.length) await c.delete(PENDING);
  }
};

self.addEventListener('install', (e) => {
  // Only the shell is awaited, so a fresh install activates in about a second. Art and the library (~7 MB) are queued
  // and filled in the background on the first visit, and anything that fails is retried on a later visit.
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try {
      await c.addAll(SHELL);
    } catch (err) {
      console.warn('[sw] shell precache failed, falling back file by file', err);
      for (const p of SHELL) { try { await c.add(p); } catch (e2) { console.warn('[sw] shell file failed', p, e2); } }
    } finally {
      // main 2026-12-05: "/" answers with a redirect on the host, and cache.add rejects a redirected response, so the
      // root never landed even though it is the first shell entry. Fetch it with redirect follow and store it under "/".
      // Unconditional, so a bare-origin offline open has a shell whatever the shell addAll did.
      try {
        const root = await fetch('/', { redirect: 'follow', cache: 'reload' });
        if (root && root.ok) await c.put('/', root);
        else console.warn('[sw] root fetch not ok', root && root.status);
      } catch (e0) { console.warn('[sw] root fetch failed', e0); }
      // main 2026-12-05: the marker is written even when the shell fails, and a failure is logged, not swallowed: a missing
      // marker used to be able to disable the whole warm, which left a first-time visitor with no offline cache at all.
      try { await c.put(PENDING, new Response(JSON.stringify(QUEUE))); } catch (e3) { console.warn('[sw] queue marker failed', e3); }
    }
  })());
  // No automatic skipWaiting: the app shows "فيه نسخة جديدة" and tells us when to activate.
});
// main 2026-12-05: a device poisoned before the routing fix can still hold the app shell stored under an /assets URL, or any
// file whose stored type does not match its name. Activation walks this worker's caches once and drops those entries, so a
// device that was bricked tonight repairs itself on the next visit instead of needing its caches cleared by hand.
const purgeBadEntries = async () => {
  let purged = 0;
  for (const key of await caches.keys()) {
    if (!key.startsWith('matbakhy-')) continue;
    const c = await caches.open(key);
    for (const req of await c.keys()) {
      const p = new URL(req.url).pathname;
      if (!expectedType(p) && !/\\.json$/.test(p)) continue;
      const res = await c.match(req);
      if (!res) continue;
      if (!typeMatches(p, res.headers.get('content-type'))) { await c.delete(req); purged += 1; }
    }
  }
  if (purged) console.warn('[sw] purged', purged, 'bad cache entries');
};
self.addEventListener('activate', (e) => {
  // Claim on activation: without it a first visit stays uncontrolled, so going offline and reloading shows the
  // browser's own error page instead of the cached shell. The page only reloads on controllerchange when it already
  // had a controller (src/lib/pwa), so a first claim does not reload anything.
  // main 2026-12-05: the purge used to run inside this waitUntil, and it walks every cached entry one by one - on a
  // device with the full precache that held activation open for many seconds, so «حدّث» looked dead: the new worker
  // skipped waiting but never finished activating, the page never got controllerchange, and reg.waiting stayed true.
  // Claim first (that is all the handover needs), then purge from the next fetch's lifetime.
  e.waitUntil((async () => {
    try { await self.clients.claim(); } catch { /* older browsers: the next visit is controlled anyway */ }
  })());
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => (k.startsWith('loqma-') || k.startsWith('matbakhy-')) && k !== CACHE).map((k) => caches.delete(k)))),
  );
  // NOT here: holding activation open for the whole warm made a reload during activation wait for the worker (main 2026-12-05:
  // the page hung). The warm runs from a message the page sends once it is loaded, and from a controlled navigation.
});
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') { self.skipWaiting(); try { e.source && e.source.postMessage('SKIP_ACK'); } catch (x) { /* no client to answer */ } }
  // the page asks for the warm once it is loaded and controlled: a real lifetime for it, without blocking activation
  if (e.data === 'WARM') e.waitUntil(fillPending());
  if (e.data && e.data.type === 'reminder:check') e.waitUntil(maybeShowReminder());
  if (e.data && e.data.type === 'reminder:preview') e.waitUntil(previewCue(e.data.cue));
});
let purgeStarted = false;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!purgeStarted) { purgeStarted = true; e.waitUntil(purgeBadEntries().catch((err) => console.warn('[sw] purge failed', err))); }
  if (url.pathname.startsWith('/api/')) return; // never cache API or quota state
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          // online visit: finish any precache entries that failed last time (never blocks the response)
          // main 2026-12-05: the warm must live inside waitUntil. As a floating promise the worker could be shut down
          // during the warm's own start delay, and then a first-time visitor kept only the shell (or nothing) forever.
          if (!fillStarted) { fillStarted = true; e.waitUntil(fillPending()); }
          return res;
        })
        .catch(async () => {
          const c = await caches.open(CACHE);
          const hit =
            (await c.match('/index.html', { ignoreVary: true })) ||
            (await c.match('/', { ignoreVary: true })) ||
            (await caches.match('/index.html', { ignoreVary: true }));
          if (!hit) return Response.error();
          // main 2026-12-05: a navigation cannot be answered with a redirected Response - the browser rejects it and the page
          // dies with net::ERR_FAILED even though the shell was cached (measured: nav, catch and cache-hit:true, then failure).
          // Every navigation on this host is redirected (the route rewrites), so the stored copy carries redirected=true.
          // Serve a fresh, unredirected copy of the same bytes.
          if (hit.redirected) return new Response(await hit.blob(), { status: 200, statusText: 'OK', headers: hit.headers });
          return hit;
        }),
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          // main 2026-12-05: a miss under /assets can answer the app shell with a 200, and storing that under a .js URL
          // kept the app broken for good. Only store a response whose type matches the file it claims to be.
          if (res.ok && expectedType(url.pathname) && typeMatches(url.pathname, res.headers.get('content-type'))) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        }),
    ),
  );
});

// --- meal-time reminder (src/lib/reminder.ts owns the preference; this is the worker's half) ---
// The decision below mirrors shouldShowReminder() in src/lib/reminder.ts (tested in tests/unit/reminder.test.ts).
const DB_NAME = 'matbakhy-sw', DB_STORE = 'kv', K_REMINDER = 'reminder', K_LAST_DAY = 'reminder:lastDay';
const MEALS = ['breakfast', 'lunch', 'dinner'];
const WINDOW_MIN = 180; // a cue older than this is not shown late: the point is the meal, not a backlog

function idbOpen() {
  return new Promise((res) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => res(null);
  });
}
function idbGet(key) {
  return idbOpen().then((db) => {
    if (!db) return null;
    return new Promise((res) => {
      const t = db.transaction(DB_STORE, 'readonly');
      const g = t.objectStore(DB_STORE).get(key);
      g.onsuccess = () => { db.close(); res(g.result === undefined ? null : g.result); };
      g.onerror = () => { db.close(); res(null); };
    });
  });
}
function idbPut(key, value) {
  return idbOpen().then((db) => {
    if (!db) return;
    return new Promise((res) => {
      const t = db.transaction(DB_STORE, 'readwrite');
      t.objectStore(DB_STORE).put(value, key);
      t.oncomplete = () => { db.close(); res(); };
      t.onerror = () => { db.close(); res(); };
    });
  });
}
function cairoNow() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const get = (t) => { for (const p of parts) if (p.type === t) return p.value; return '00'; };
  const day = get('year') + '-' + get('month') + '-' + get('day');
  return { day: day, minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
}
function dueMinutes(time) {
  const m = /^(\\d{1,2}):(\\d{2})$/.exec(String(time || '').trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}
/** Which meal is due: its own time has passed, inside its window, and it has not fired today (per meal). */
function dueMeal(r, now, lastDays) {
  if (!r || r.enabled !== true) return null;
  const times = r.times || {};
  for (const meal of MEALS) {
    const due = dueMinutes(times[meal]);
    if (due === null) continue;
    if (lastDays[meal] === now.day) continue;
    if (now.minutes >= due && now.minutes <= due + WINDOW_MIN) return meal;
  }
  return null;
}
function dayIndex(day, len) {
  if (len <= 0) return 0;
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 100000;
  return h % len;
}
/** The page hands over three variants per meal (lib/reminderCopy.ts); one per Cairo day. */
function cueFor(r, day, meal) {
  const list = r && r.hooks && Array.isArray(r.hooks[meal]) ? r.hooks[meal] : null;
  if (list && list.length) {
    const c = list[dayIndex(day, list.length)];
    if (c && c.body) return { title: c.title || '', body: c.body };
  }
  return { title: r.title || '', body: r.body || '' };
}
function anyVisibleWindow() {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => cs.some((c) => c.visibilityState === 'visible'));
}
function maybeShowReminder() {
  return Promise.all([idbGet(K_REMINDER), idbGet(K_LAST_DAY + ':breakfast'), idbGet(K_LAST_DAY + ':lunch'), idbGet(K_LAST_DAY + ':dinner')]).then((vals) => {
    const r = vals[0];
    const lastDays = { breakfast: vals[1], lunch: vals[2], dinner: vals[3] };
    const now = cairoNow();
    const meal = dueMeal(r, now, lastDays);
    if (!meal) return;
    return anyVisibleWindow().then((visible) => {
      if (visible) return; // the visitor is already in the kitchen: no cue
      const cue = cueFor(r, now.day, meal);
      return self.registration
        .showNotification(cue.title || 'وقت الأكل', {
          body: cue.body || 'المطبخ مستنيك.',
          tag: 'matbakhy-meal-' + meal + '-' + now.day,
          lang: 'ar',
          dir: 'rtl',
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          data: { url: '/' },
        })
        .then(() => idbPut(K_LAST_DAY + ':' + meal, now.day));
    });
  }).catch(() => {});
}
/** «جرّب الإشعار»: show the cue now, even with the app open, so the visitor can see it before its time. */
function previewCue(cue) {
  const c = cue || {};
  return self.registration
    .showNotification(c.title || 'وقت الأكل', {
      body: c.body || 'المطبخ مستنيك.',
      tag: 'matbakhy-preview',
      lang: 'ar',
      dir: 'rtl',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: '/' },
    })
    .catch(() => {});
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'matbakhy-reminder') e.waitUntil(maybeShowReminder()); });
self.addEventListener('sync', (e) => { if (e.tag === 'matbakhy-reminder') e.waitUntil(maybeShowReminder()); });
// Server meal push (REMINDERS_PUSH): the push is EMPTY; the words come from here, one line per meal per Cairo day, no dish named.
// A notification is ALWAYS shown (iOS revokes a subscription that receives pushes without a visible notification).
// Same tag as the local reminder, so if both fire the visitor still sees one notification.
const PUSH_COPY = ${JSON.stringify(pushCopy)};
self.addEventListener('push', (e) => {
  const now = cairoNow();
  const meal = now.minutes < 12 * 60 ? 'breakfast' : now.minutes < 17 * 60 ? 'lunch' : 'dinner';
  const lines = PUSH_COPY.lines[meal];
  e.waitUntil(
    self.registration
      .showNotification(PUSH_COPY.titles[meal], {
        body: lines[dayIndex(now.day, lines.length)],
        tag: 'matbakhy-meal-' + meal + '-' + now.day,
        lang: 'ar',
        dir: 'rtl',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: { url: '/' },
      })
      .then(() => idbPut(K_LAST_DAY + ':' + meal, now.day))
      .catch(() => {}),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      for (const c of cs) if ('focus' in c) return c.focus();
      return self.clients.openWindow('/');
    }),
  );
});
`;
if (!sw.includes('\\d{1,2}')) throw new Error('sw.js: the reminder time regex lost its escapes');
writeFileSync(join(DIST, 'sw.js'), sw);
// main 2026-12-05: a worker that does not parse installs nothing at all, and online that failure is invisible. Parse the
// file we just wrote and fail the build if it is not valid JavaScript - the escaping inside the template literal above is
// exactly how a broken worker shipped tonight.
try {
  execFileSync(process.execPath, ['--check', join(DIST, 'sw.js')], { stdio: 'pipe' });
} catch (err) {
  console.error('sw.js does not parse - refusing to ship a worker that cannot install');
  console.error(String((err && err.stderr) || err).slice(0, 2000));
  process.exit(1);
}
console.log(`sw.js written: version ${version}, precache ${2 + files.length - 1} entries`);
