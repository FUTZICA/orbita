/* Órbita — service worker.
   Guarda os arquivos do próprio app para abrir rápido e funcionar como app instalado.
   Sempre tenta a versão mais nova primeiro (assim as atualizações chegam na hora);
   sem internet, usa a cópia guardada, inclusive das últimas notícias.
   Preços (CoinGecko e Binance) vão direto para a internet. */
const CACHE = 'orbita-v1';
const CACHE_FONTES = 'orbita-fontes';
const ARQUIVOS = [
  './', './index.html', './estilo.css', './app.js', './manifest.webmanifest',
  './icones/icone-192.png', './icones/icone-512.png', './icones/icone-maskable-512.png',
  './icones/apple-touch-icon.png', './icones/favicon-32.png',
];
const FONTES = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('orbita-') && k !== CACHE && k !== CACHE_FONTES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Fontes do Google: usa a cópia guardada e renova em segundo plano.
  if (FONTES.test(req.url)) {
    e.respondWith(caches.open(CACHE_FONTES).then(async (c) => {
      const guardada = await c.match(req);
      const rede = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => guardada);
      return guardada || rede;
    }));
    return;
  }

  if (url.origin !== self.location.origin) return;
  const chave = url.origin + url.pathname; // sem o "?t=…", para não guardar uma cópia por minuto
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(chave, copia)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(chave, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))),
  );
});
