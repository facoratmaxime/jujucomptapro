// Service worker: keeps the app shell in cache so it opens without a connection.
// Google APIs (other origins) are never intercepted.
importScripts('version.js');
const CACHE = 'notax-' + self.APP_VERSION;
const SHELL = ['./', 'index.html', 'style.css', 'version.js', 'config.js', 'store.js', 'drive.js', 'taxe.js', 'search.js', 'paie.js', 'controle.js', 'bareme.js', 'formalites.js', 'lex.js', 'tasks.js', 'shared.js', 'changelog.js', 'review.js', 'zip.js', 'backoffice.js', 'tickets.js', 'pretaxe/departements.js', 'pretaxe/engine.js', 'pretaxe/ui.js', 'app.js', 'manifest.webmanifest',
  'favicon.png', 'logo.svg', 'logo-96.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'dark.css', 'fonts/fonts.css', 'fonts/roboto-latin-400-normal.woff2', 'fonts/roboto-latin-500-normal.woff2',
  'fonts/roboto-latin-700-normal.woff2', 'fonts/raleway-latin-600-normal.woff2', 'fonts/raleway-latin-700-normal.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // network first (fresh code when online), cache when offline
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))));
});
