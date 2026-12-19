// A cada versão nova, mude o número aqui e em app.js.
const V = 'sitio-1.6.1';
const ARQ = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'config.js', 'manifest.json', 'icone-a-192.png', 'icone-a-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARQ.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('message', e => { if (e.data === 'atualizar') skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // a configuração é sempre buscada na rede primeiro
  if (e.request.url.endsWith('config.js')) return e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => caches.match(e.request)));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
