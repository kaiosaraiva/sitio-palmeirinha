// A cada versão nova, mude o número aqui e em app.js.
const V = 'sitio-1.8.3';
const ARQ = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'config.js', 'manifest.json', 'icone-a-192.png', 'icone-a-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARQ.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'sitio-lib').map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('message', e => { if (e.data === 'atualizar') skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // bibliotecas do Firebase: guardadas para o app abrir sem internet
  if (e.request.method === 'GET' && u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) return e.respondWith(caches.open('sitio-lib').then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // a configuração é sempre buscada na rede primeiro
  if (e.request.url.endsWith('config.js')) return e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => caches.match(e.request)));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
