/* service-worker.js — cache do Tem&Faz para funcionamento offline.
 * Estratégia: "cache first, network fallback" para tudo, com atualização
 * em segundo plano. Nenhuma requisição é feita a servidores externos. */

const CACHE_NAME = 'temefaz-v1';
const DATA_CACHE_NAME = 'temefaz-data-v1';

// Arquivos do "app shell" — pequenos, cacheados na instalação.
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/normalize.js',
  './js/data.js',
  './js/search.js',
  './js/favorites.js',
  './js/ui.js',
  './js/app.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== DATA_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // não intercepta chamadas externas

  const isData = url.pathname.includes('/data/');
  const cacheName = isData ? DATA_CACHE_NAME : CACHE_NAME;

  event.respondWith(
    caches.open(cacheName).then((cache) =>
      cache.match(request).then((cached) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cached); // offline: usa o que tiver em cache
        return cached || fetchPromise;
      })
    )
  );
});
