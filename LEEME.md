# Cafetería POS — guía rápida

Punto de venta para cafetería: vender con fotos, personalizar bebidas, cobrar (también pago mixto), abrir y cerrar caja, inventario de insumos con recetas, reportes y varios equipos conectados por WiFi.

## Instalar en la computadora del local (sin instalar nada más)
1. Copia el archivo **CafeteriaPOS-para-el-local.zip** a esa computadora (USB o Drive).
2. Descomprímelo en `C:\` para que quede `C:\CafeteriaPOS`, y abre **iniciar** (la primera vez crea el ícono del Escritorio).
3. Para recibir mejoras: cierra la ventana negra y abre **actualizar** (baja la versión nueva desde GitHub; la carpeta `datos` no se toca).
- El paquete se arma con `herramientas\armar-paquete.ps1` (incluye Node, la app compilada y el servidor). Requiere Windows 10/11 de 64 bits.

## Abrirla (computadora de la caja)
1. Doble clic en **"Cafetería POS"** del Escritorio.
2. Se abre una ventana negra (la **caja principal**) y luego el navegador con la app. **No cierres la ventana negra** mientras el local esté abierto: es la que comparte los datos con las tablets.
3. La primera vez Windows pregunta si permites el acceso a la red: marca **Redes privadas** y toca **Permitir**.

## Conectar tablets y celulares (familiares que ayudan)
1. Conecta la tablet o el celular **al mismo WiFi** del local.
2. Abre **Chrome** y escribe la dirección que muestra la ventana negra (o Ajustes → "Este equipo y la red"), por ejemplo `http://192.168.1.11:5181`.
3. Listo: descarga el menú y todo lo que se registre ahí llega al instante a la computadora (y al revés).
- Cada equipo tiene su propia serie de comprobantes: la computadora es **001-…**, la primera tablet **002-…**, etc. Así nunca se repiten números.
- Si se corta el WiFi, la tablet **sigue vendiendo**; lo pendiente se envía solo cuando vuelve la conexión (arriba aparece "Sin conexión · N por enviar").
- Consejo: en el router, deja fija la dirección de la computadora (reserva de IP) para que no cambie.

## Caja
- **Abrir caja** al empezar el día con el dinero para dar cambio (la app lo pide antes del primer cobro).
- **Retiros e ingresos** durante el día (pago a proveedor, depósito, sencillo).
- **Cerrar caja**: cuenta billetes y monedas; la app dice si **cuadra, sobra o falta** e imprime el cierre.

## Inventario
- Cada producto tiene una **receta** (Productos → editar): por ejemplo un latte gasta 9 g de café y 220 ml de leche. Cada venta descuenta sola los insumos.
- Las opciones también cuentan: "Grande" multiplica la receta, "Leche de avena" cambia la leche entera por avena, "Shot extra" suma café.
- **Registrar compra** suma al inventario y actualiza el costo; **Conteo físico** corrige la diferencia; **Merma** descuenta lo que se dañó.
- Los postres y sánduches (por unidad) no dejan vender si se acaban; el café y la leche solo avisan en la campana.
- En Productos se ve el **costo y el margen** de cada producto, y en Reportes el costo de insumos de lo vendido.

## Primeros pasos
1. **Ajustes** → datos del negocio; ponle nombre a cada equipo ("Caja", "Tablet barra").
2. **Productos** → precios, fotos reales y recetas.
3. **Inventario** → haz un **conteo físico** de cada insumo para empezar con las cantidades reales.
4. **Pedidos** → **Borrar ejemplos** cuando empieces a vender de verdad.

## Respaldos
- La computadora de la caja guarda **un respaldo automático cada día** en la carpeta `datos\respaldos` (se conservan 30 días). Copia esa carpeta a un USB o a la nube de vez en cuando.
- Además, en Ajustes → **Descargar respaldo** puedes bajar todo en un archivo.

## Importante
- El comprobante **no es factura electrónica del SRI** (dice "Documento sin validez tributaria").
- Las tablets necesitan que la computadora de la caja esté prendida para **abrir** la app. Si se quiere que también abran sin ella, se puede activar en Chrome (pídeselo a Claude).
- Si algo falla, toma una foto de la pantalla y envíasela a Claude.

## Para Claude (técnico)
- **App**: Preact 10 vía `preact/compat` (alias de `react` en `vite.config.ts`) + Vite 8 + TypeScript 7 + Zustand. IndexedDB v3 (`src/lib/db.ts`): ventas (índices fecha, numero, [punto,numero]), insumos, movimientos, turnos, espera y cola `salida`. Solo 62 días de ventas en memoria (`useVentasRango` para lo antiguo).
- **Caja principal**: `servidor/servidor.mjs` (Node 22.5+ sin dependencias, `node:sqlite`): sirve `dist/`, API `/api/info|registrar|subir|bajar|eventos|equipos`, datos en `datos/cafeteria.db`, respaldo diario con `VACUUM INTO`. Último cambio gana por `actualizado` (reloj corregido con la hora del servidor).
- **Sincronización**: `src/lib/sincro.ts` (cola de envío, avisos en vivo por Server-Sent Events, reintentos). Primer equipo con servidor vacío → sube todo; equipo nuevo con servidor con datos → descarga todo (conserva lo propio no-ejemplo).
- **Inventario**: stock = suma de movimientos (`kv.stock` como resumen, se recalcula en segundo plano). Receta por producto + `factor` / `reemplaza` / `receta` por opción (`src/lib/inventario.ts`). La venta guarda `consumo` para devolverlo exacto al anular.
- **Caja**: turnos por equipo (`src/lib/caja.ts`); pago mixto en `pago.partes`.
- Desarrollo: `npm run dev` (5180). Versión final: `npm run build` y `npm run servidor` (5181). `npm run preview` sirve sin sincronización.
- Ilustraciones SVG propias: `src/components/Ilustracion.tsx`. Menú, insumos y recetas de ejemplo: `src/data/semilla.ts`.
