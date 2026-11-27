# Cafetería POS — guía rápida

Punto de venta para cafetería: vender con fotos, personalizar bebidas, cobrar, imprimir comprobantes, ver pedidos y reportes. Funciona sin internet.

## Abrirla en la PC
1. Doble clic en **"Cafetería POS"** del Escritorio.
2. Se abre una ventana negra y luego el navegador con la app. **No cierres la ventana negra** mientras la uses.
3. (Recomendado) En Chrome o Edge, toca el ícono de **instalar** en la barra de direcciones: queda como una app con su propio ícono y funciona aunque la ventana negra esté cerrada.

## Usarla en una tablet o celular
- Con la PC encendida y la app abierta, conecta la tablet al **mismo WiFi** y escribe en su navegador la dirección que muestra la ventana negra (ejemplo `http://192.168.1.11:5181`).
- Para instalarla en la tablet como app (y que funcione sin la PC), hay que publicarla en internet con una dirección segura (https). Pídeselo a Claude cuando quieras.

## Primeros pasos
1. **Ajustes** → pon el nombre, RUC, dirección y teléfono de tu negocio.
2. **Productos** → revisa precios, sube fotos reales (botón "Subir o tomar foto") y marca lo que no hay.
3. **Pedidos** o **Ajustes** → **Borrar ventas de ejemplo** cuando empieces a vender de verdad.

## Cómo vender
- Toca **+** para agregar rápido, o toca la **foto** para elegir tamaño, leche, azúcar, extras y escribir observaciones.
- En el pedido: cambia cantidades, aplica **descuento**, agrega **nota**, o **pon en espera** (mesas que pagan al final).
- **Cobrar** → efectivo (calcula el cambio), tarjeta o transferencia → **Imprimir** comprobante.

## Importante
- Los datos se guardan **en cada dispositivo**. Descarga un **respaldo** cada semana: Ajustes → Descargar respaldo.
- El comprobante **no es factura electrónica del SRI** (dice "Documento sin validez tributaria").
- Si algo falla, toma una foto de la pantalla y envíasela a Claude.

## Para Claude (técnico)
Preact 10 vía `preact/compat` (alias de `react` en `vite.config.ts`, tipos de @types/react) + Vite 8 + TypeScript 7 + Zustand. Datos en IndexedDB v2 (`src/lib/db.ts`, índices `fecha` y `numero`); en memoria solo 62 días de ventas (`DIAS_EN_MEMORIA`), lo antiguo con `useVentasRango` (`src/lib/ventas.ts`). Guardado agrupado en `store.ts` (`programar`/`guardarYa`). PWA con `public/sw.js` (lista de archivos inyectada al compilar; navegación desde la copia guardada; conserva la versión anterior). Ver `AUDITORIA.md`.
- Desarrollo: `npm run dev` (puerto 5180). Versión final: `npm run build` y `npm run preview` (puerto 5181).
- Ilustraciones de productos propias en SVG: `src/components/Ilustracion.tsx`. Menú de ejemplo: `src/data/semilla.ts`.
