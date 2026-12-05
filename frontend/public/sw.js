// Keeps the Pokémon images in the browser so they are downloaded only once. GitHub, which
// serves them, only lets the browser reuse them for five minutes.
const CACHE = 'pokegame-sprites-v1';
const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  if (method === 'GET' && url.startsWith(SPRITES_URL)) {
    event.respondWith(fromCache(url));
  }
});

async function fromCache(url) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(url);
  if (cached) {
    return cached;
  }

  // With CORS the browser knows the real size; opaque responses use up the storage quota
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (response.ok) {
    try {
      await cache.put(url, response.clone());
    } catch {
      // Storage is full: the image is still shown
    }
  }
  return response;
}
