// Service worker: guarda la app en el dispositivo para abrirla al instante y sin internet.
const CACHE = 'cafeteria-pos-mxo7xa0p';
const ARCHIVOS = ["./","index.html","manifest.webmanifest","icono.svg","icono-192.png","icono-512.png","./assets/index-B4Anteqr.js","./assets/Ajustes-BiJ4siDB.js","./assets/Caja-D-ldy2XM.js","./assets/Emergencia-Bmg_oeBj.js","./assets/Inventario-DbVSIX_h.js","./assets/Pedidos-DKCTaJw-.js","./assets/Productos-w7DBBIec.js","./assets/Reportes-ORKT8Uyg.js","./assets/download-wdBhSOT7.js","./assets/emergencia-CmJhB_G2.js","./assets/pencil-CT4h6D-J.js","./assets/rolldown-runtime-P3Pd_6ND.js","./assets/trending-down-B09tPx_M.js","./assets/index-DcMh4Sc2.css","./assets/plus-jakarta-sans-latin-wght-normal-eXO_dkmS.woff2"];
const OPC = { ignoreVary: true };

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  // Se conserva también la versión anterior, para que una pantalla ya abierta pueda terminar de cargar sus partes
  e.waitUntil(
    caches.keys().then((ks) => {
      const propias = ks.filter((k) => k.startsWith('cafeteria-pos-')).sort();
      const conservar = new Set([CACHE, ...propias.filter((k) => k !== CACHE).slice(-1)]);
      return Promise.all(ks.filter((k) => !conservar.has(k)).map((k) => caches.delete(k)));
    }),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // La conexión con la caja principal (ventas, cambios, avisos en vivo) nunca se guarda en copia
  if (url.pathname.includes('/api/') || url.pathname.endsWith('.zip')) return;
  // Otras páginas o descargas del mismo sitio (instrucciones, el ZIP del paquete) van directo a internet
  const esLaApp = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (req.mode === 'navigate' && !esLaApp) return;
  if (req.mode === 'navigate') {
    // La app abre al instante desde la copia guardada (aunque el WiFi esté lento o caído).
    // Las versiones nuevas llegan solas: el navegador revisa sw.js y descarga la nueva copia.
    e.respondWith(
      caches
        .open(CACHE)
        .then((c) => c.match('./index.html', OPC))
        .then((r) => r || fetch(req))
        .catch(() => caches.match('./index.html', OPC)),
    );
    return;
  }
  // Archivos (JS, CSS, fuente, íconos): la copia guardada y, si no existe, internet
  e.respondWith(
    caches.match(req, OPC).then(
      (hit) =>
        hit ||
        fetch(req).then((r) => {
          if (r.ok) {
            const copia = r.clone();
            caches.open(CACHE).then((c) => c.put(req, copia));
          }
          return r;
        }),
    ),
  );
});
