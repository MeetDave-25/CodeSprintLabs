'use client';

/**
 * Registers the site's service worker (public/sw.js) once.
 * In development the worker runs in "dev" mode: push notifications only, no
 * caching, so hot reload and fresh code are never served from cache.
 */
let pending: Promise<ServiceWorkerRegistration | undefined> | null = null;

export function registerServiceWorker(): Promise<ServiceWorkerRegistration | undefined> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(undefined);
    if (pending) return pending;
    const url = process.env.NODE_ENV === 'production' ? '/sw.js' : '/sw.js?mode=dev';
    pending = navigator.serviceWorker
        .register(url, { scope: '/' })
        .catch((err) => {
            console.warn('Service worker registration failed:', err);
            pending = null;
            return undefined;
        });
    return pending;
}
