/* CodeSprint Labs service worker: phone / desktop push notifications. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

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
            // Reuse an open tab of the site if there is one.
            for (const w of wins) {
                if (w.url.startsWith(self.location.origin) && 'focus' in w) {
                    return w.focus().then(() => ('navigate' in w ? w.navigate(target) : undefined));
                }
            }
            return self.clients.openWindow(target);
        })
    );
});
