// Service worker: guarda la app en el dispositivo para abrirla al instante y sin internet.
const CACHE = 'cafeteria-pos-mxyt5m3h';
const ARCHIVOS = ["./","index.html","manifest.webmanifest","icono.svg","icono-192.png","icono-512.png","./assets/index-CZCuITe5.js","./assets/Ajustes-BALaUwib.js","./assets/Caja-BAhTD5jO.js","./assets/CampoFiado-DNshGVbe.js","./assets/CargarCompra-CDCtQo89.js","./assets/Cobros-CHiTBymA.js","./assets/CompletarFotos-BuzHy_RB.js","./assets/Emergencia-QnNa4tPW.js","./assets/Ilustracion-CJhIOfw6.js","./assets/Importador-DwWjV7ae.js","./assets/Inventario-BDfCoNox.js","./assets/ModalAbrirCaja-DtjyPBxg.js","./assets/ModalLibre-U7n0-ThX.js","./assets/ModalPeso-iMT5U7Ut.js","./assets/Pedidos-CyOau03u.js","./assets/Productos-BO0SKMh9.js","./assets/Reportes-1SnDt51C.js","./assets/SelectorFoto-D2SUT7GU.js","./assets/Vender-DtfY0YQu.js","./assets/download-Bh70bF4M.js","./assets/emergencia-DiFVqtuY.js","./assets/fotos-BEBaKhwh.js","./assets/jsQR-ConjAuAh.js","./assets/lector-BjqHXOcf.js","./assets/notebook-pen-CDpQKf5r.js","./assets/pencil-BhVFOgnW.js","./assets/percent-BSyDkoVH.js","./assets/permiso-DZBTJOWo.js","./assets/receipt-text-kad3lTQZ.js","./assets/rolldown-runtime-BLXQ4ufn.js","./assets/scan-barcode-CezWmMvj.js","./assets/search-BHqWgY2y.js","./assets/send-CXrD1obF.js","./assets/shopping-basket-CJqU1h7Q.js","./assets/shuffle-CUH6LaUA.js","./assets/stock-ucklm2ux.js","./assets/trending-down-UQoNUWbl.js","./assets/index-pdDY1ETo.css","./assets/plus-jakarta-sans-latin-wght-normal-eXO_dkmS.woff2"];
const OPC = { ignoreVary: true };

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  // Se conserva también la versión anterior, para que una pantalla ya abierta pueda terminar de cargar sus partes.
  // Solo se tocan las copias de ESTE programa: en la misma dirección pueden vivir los otros.
  e.waitUntil(
    caches.keys().then((ks) => {
      const propias = ks.filter((k) => k.startsWith('cafeteria-pos-')).sort();
      const conservar = new Set([CACHE, ...propias.filter((k) => k !== CACHE).slice(-1)]);
      return Promise.all(propias.filter((k) => !conservar.has(k)).map((k) => caches.delete(k)));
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
