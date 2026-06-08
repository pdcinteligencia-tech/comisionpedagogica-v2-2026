const CACHE_NAME = 'pedagogico-v2-cache-v1';
const urlsToCache = [
    './',
    './index.html',
    './css/style.css',
    './js/app.js',
    './js/db.js',
    './js/config/constants.js',
    './img/logo.png',
    'https://cdn.jsdelivr.net/npm/sweetalert2@11',
    'https://cdn.jsdelivr.net/npm/chart.js'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                // Use catch so it doesn't fail the whole installation if a CDN link fails locally
                return Promise.all(urlsToCache.map(url => {
                    return cache.add(url).catch(reason => {
                        console.log(`[SW] Failed to cache ${url}:`, reason);
                    });
                }));
            })
    );
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', event => {
    event.respondWith(
        caches.match(event.request)
            .then(response => {
                // Return cached version if found
                if (response) {
                    return response;
                }
                // Otherwise fetch from network
                return fetch(event.request).catch(() => {
                    // Provide a fallback if network fails
                    console.log('[SW] Fetch failed for: ', event.request.url);
                });
            })
    );
});
