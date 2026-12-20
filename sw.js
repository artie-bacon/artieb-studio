/* Artie B's Voice Acting Studio: service worker.
   Keeps the app opening when the connection drops. The page itself is always fetched fresh when you are online,
   so a new upload reaches everyone on their next visit. Only files from this site are stored. Sign-in, the cloud,
   AI providers and every other outside address are never touched by this file. */
const CACHE = 'artieb-studio-shell-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => null))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf('artieb-studio-shell-') === 0).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    let url;
    try { url = new URL(req.url); } catch (e) { return; }
    if (url.origin !== self.location.origin) return; // cloud, sign-in, AI providers: not ours to handle
    if (req.headers.has('range')) return;

    if (req.mode === 'navigate') {
        // The page: network first (always the newest build when online), stored copy only when offline.
        event.respondWith(
            fetch(req, { cache: 'no-cache' }).then((res) => {
                if (res && res.ok && res.type === 'basic') {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
                }
                return res;
            }).catch(() =>
                caches.match('./index.html').then((hit) => hit || caches.match('./'))
                    .then((hit) => hit || new Response('You are offline and the Studio has not been saved on this device yet. Open it once while online.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))
            )
        );
        return;
    }

    // Icons and the manifest: show the stored copy right away, refresh it in the background.
    event.respondWith(
        caches.match(req).then((hit) => {
            const refresh = fetch(req).then((res) => {
                if (res && res.ok && res.type === 'basic') {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
                }
                return res;
            }).catch(() => hit);
            return hit || refresh;
        })
    );
});
