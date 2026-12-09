const CACHE_VERSION = 'english-studio-shell-v10';
const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/app-icon.png?v=2',
  '/grammar-packs/sample-tenses.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'reload' })).catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function shouldBypassRequest(request) {
  if (request.method !== 'GET') return true;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return true;
  }

  if (url.origin !== self.location.origin) return true;

  const { pathname, searchParams } = url;
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/@') ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/node_modules/')
  ) {
    return true;
  }

  if (searchParams.has('t') || searchParams.has('import')) {
    return true;
  }

  // Strictly protect Safari iPadOS HTTP 206 partial content audio/video seeking
  if (request.headers.has('range')) return true;
  if (request.destination === 'video' || request.destination === 'audio') {
    return true;
  }

  return false;
}

const MAX_RUNTIME_CACHE_ITEMS = 60;

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    // Delete oldest items (FIFO) to keep storage bounded on Safari iOS
    const excess = keys.length - maxItems;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (shouldBypassRequest(request)) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.ok &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic'
        ) {
          const clone = networkResponse.clone();
          caches
            .open(CACHE_VERSION)
            .then(async (cache) => {
              await cache.put(request, clone);
              await trimCache(CACHE_VERSION, MAX_RUNTIME_CACHE_ITEMS);
            })
            .catch(() => undefined);
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;

        if (request.mode === 'navigate') {
          const fallbackShell =
            (await caches.match('/index.html')) || (await caches.match('/'));
          if (fallbackShell) return fallbackShell;
        }

        return new Response('Offline', {
          status: 503,
          statusText: 'Service Unavailable',
        });
      }),
  );
});
