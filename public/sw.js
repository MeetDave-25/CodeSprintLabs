/* CodeSprint Labs service worker: installable app (PWA), offline support, push notifications. */

const VERSION = 'v3';
const STATIC_CACHE = `csl-static-${VERSION}`;
const PAGE_CACHE = `csl-pages-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [
    OFFLINE_URL,
    '/manifest.webmanifest',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/badge-96.png',
];

// Registered as /sw.js?mode=dev during development: push only, never cache.
const DEV = new URL(self.location.href).searchParams.get('mode') === 'dev';

self.addEventListener('install', (event) => {
    self.skipWaiting();
    if (DEV) return;
    event.waitUntil(
        caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)).catch(() => undefined)
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            const keep = DEV ? [] : [STATIC_CACHE, PAGE_CACHE];
            const names = await caches.keys();
            await Promise.all(names.filter((n) => n.startsWith('csl-') && !keep.includes(n)).map((n) => caches.delete(n)));
            await self.clients.claim();
        })()
    );
});

/* ---------------- Offline / caching ---------------- */

async function networkFirstPage(request) {
    const cache = await caches.open(PAGE_CACHE);
    try {
        const response = await fetch(request);
        // Only keep good, same-origin HTML pages (never redirects or errors).
        if (response.ok && response.type === 'basic') cache.put(request, response.clone()).catch(() => undefined);
        return response;
    } catch (err) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const offline = await caches.match(OFFLINE_URL);
        return offline || new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
}

async function cacheFirst(request) {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) {
        const cache = await caches.open(STATIC_CACHE);
        cache.put(request, response.clone()).catch(() => undefined);
    }
    return response;
}

async function staleWhileRevalidate(request) {
    const cache = await caches.open(STATIC_CACHE);
    const cached = await cache.match(request);
    const fresh = fetch(request)
        .then((response) => {
            if (response.ok) cache.put(request, response.clone()).catch(() => undefined);
            return response;
        })
        .catch(() => cached);
    return cached || fresh;
}

self.addEventListener('fetch', (event) => {
    if (DEV) return;
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Never cache API data (logged-in, personal, always fresh) or Next.js data requests.
    if (url.pathname.startsWith('/api/')) return;
    if (request.headers.get('RSC') || url.searchParams.has('_rsc')) return;

    // Page navigations: always try the network first, fall back to cache, then the offline page.
    if (request.mode === 'navigate') {
        event.respondWith(networkFirstPage(request));
        return;
    }

    // Build assets have a content hash in their name and never change.
    if (url.pathname.startsWith('/_next/static/')) {
        event.respondWith(cacheFirst(request));
        return;
    }

    // Images, icons and fonts: show the cached copy instantly, refresh in the background.
    if (
        url.pathname.startsWith('/_next/image') ||
        url.pathname.startsWith('/icons/') ||
        /\.(png|jpe?g|webp|avif|svg|gif|ico|woff2?|webmanifest)$/i.test(url.pathname)
    ) {
        event.respondWith(staleWhileRevalidate(request));
    }
});

/* ---------------- Push notifications ---------------- */

self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (e) {
        data = { title: 'CodeSprint Labs', body: event.data ? event.data.text() : '' };
    }

    const title = data.title || 'CodeSprint Labs';
    const options = {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        tag: data.tag || undefined,
        renotify: Boolean(data.tag),
        data: { url: data.url || '/student/dashboard' },
        vibrate: [80, 40, 80],
        timestamp: Date.now(),
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
            // Reuse an open window of the app if there is one.
            for (const w of wins) {
                if (w.url.startsWith(self.location.origin) && 'focus' in w) {
                    return w.focus().then(() => ('navigate' in w ? w.navigate(target) : undefined));
                }
            }
            return self.clients.openWindow(target);
        })
    );
});
