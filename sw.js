// Service worker: lets BioLab be installed and opened with no connection.
// Online, every file comes from the network and the copy kept here is refreshed, so nothing goes stale.
// Offline, the copy kept here is served. The page tells the worker which files it loaded (see main.js),
// so the list never has to be maintained by hand.
const CACHE = 'biolab-1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('biolab-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** Keep a copy of everything the page says it needs, unless it is already here. */
self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'keep') return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(e.data.urls.map(async (u) => {
      try {
        if (await cache.match(u)) return;
        const r = await fetch(u, { mode: new URL(u).origin === location.origin ? 'same-origin' : 'cors' });
        if (r.ok) await cache.put(u, r);
      } catch { /* not reachable now: it is fetched again on the next visit */ }
    }));
    if (e.source) e.source.postMessage({ type: 'kept', count: (await cache.keys()).length });
  })());
});

const FONTS = /(^|\.)fonts\.(googleapis|gstatic)\.com$/;

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === location.origin;
  if (!own && !FONTS.test(url.hostname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (!own) {
      // fonts never change under the same address
      const hit = await cache.match(req);
      if (hit) return hit;
    }
    try {
      const r = await fetch(req);
      if (r.ok) cache.put(req, r.clone());
      return r;
    } catch (err) {
      // no connection: the kept copy, and for the page itself whatever address it was opened at
      const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' }) || (req.mode === 'navigate' && (await cache.match('./', { ignoreSearch: true }) || await cache.match('index.html')));
      if (hit) return hit;
      throw err;
    }
  })());
});
