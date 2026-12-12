/* Bluff Professor service worker: after the first visit the game and every voice clip it has played load from the phone, so repeat visits cost no data and work offline. */
const SHELL = 'bp-shell-v1', VOICE = 'bp-voice-v1';
const FILES = ['./', 'index.html', 'three.min.js', 'claims.json', 'voice/manifest.json', 'favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'];

self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== VOICE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Pages and data that change when the game is updated: ask the network first (4 s), fall back to the saved copy.
async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))]);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true }); if (hit) return hit;
    throw err;
  }
}
// Files that never change under the same name (clips are named by a hash of their text): saved copy first.
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName), hit = await cache.match(req, { ignoreSearch: true }); if (hit) return hit;
  const res = await fetch(req); if (res && res.ok) cache.put(req, res.clone()); return res;
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (/\/voice\/[0-9a-f]+\.mp3$/.test(p)) return e.respondWith(cacheFirst(req, VOICE));
  if (req.mode === 'navigate' || /\/(index\.html|claims\.json|manifest\.webmanifest)$/.test(p) || /\/voice\/manifest\.json$/.test(p)) return e.respondWith(networkFirst(req, SHELL));
  if (/\.(js|png|svg|ico)$/.test(p)) return e.respondWith(cacheFirst(req, SHELL));
});
