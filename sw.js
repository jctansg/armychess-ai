/**
 * Service worker for ArmyChess AI.
 *
 * The app shell is cached so a page that has been opened once keeps working
 * offline. Model calls are deliberately left alone: they carry the user's own
 * key and go straight to the endpoint configured in AI settings.
 */
const CACHE = 'armychess-ai-v1';

/** CDN hosts whose files are versioned and safe to cache aggressively. */
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  // POST/PUT are never cached — they can carry user data and cannot be replayed.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.match(request).then(hit => hit || fetch(request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return res;
      }))
    );
    return;
  }

  if (url.origin === location.origin) {
    // Network-first so a republished page picks up fresh code immediately,
    // with the cache only as an offline fallback.
    event.respondWith(
      fetch(request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return res;
      }).catch(() => caches.match(request).then(hit => hit || Response.error()))
    );
  }
});
