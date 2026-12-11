// Service worker: lets the app start without internet (bad school Wi-Fi, home screen app).
// Built by tools/build.py into /sw.js; VERSION changes with every new index.html.
// It only caches the app files. Quizzes and games live in IndexedDB and are never touched here.
'use strict';
const VERSION = 'b0e30221f6bf';
const CACHE = 'klassenquiz-app-' + VERSION;
const ASSETS = ["./", "apple-touch-icon.png?v=3", "manifest.webmanifest?v=3", "icon-192.png?v=3", "icon-512.png?v=3"];
// Online the newest page is used; if the network has not answered after this time, the saved copy starts.
const NETWORK_WAIT = 3000;

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser cache, so the saved copy is the version that was just deployed.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.indexOf('klassenquiz-app-') === 0 && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function save(req, res) {
  if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
  return res;
}
// The saved app page, whatever address it was opened with (./, index.html, with or without ?query).
function savedPage(req) {
  return caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(r => r || c.match(new URL('./', self.registration.scope).href)));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Network first (revalidated, so updates arrive at once), saved copy when offline or after NETWORK_WAIT.
    e.respondWith(new Promise(resolve => {
      let done = false;
      const finish = r => { if (!done && r) { done = true; resolve(r); } return r; };
      const fallback = () => savedPage(req).then(finish);
      const timer = setTimeout(fallback, NETWORK_WAIT);
      fetch(req, { cache: 'no-cache' })
        .then(res => {
          clearTimeout(timer);
          if (res.ok) return finish(save(req, res));
          return fallback().then(r => finish(r || res));
        })
        .catch(() => { clearTimeout(timer); return fallback().then(r => finish(r || Response.error())); });
    }));
    return;
  }
  // Icons and manifest: saved copy first, otherwise the network.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => save(req, res))));
});
