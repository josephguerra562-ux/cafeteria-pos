# Cafetería POS — guía rápida

Punto de venta para cafetería: vender con fotos, personalizar bebidas, cobrar (también pago mixto), abrir y cerrar caja, inventario de insumos con recetas, reportes y varios equipos conectados por WiFi.

## Instalar en la computadora del local (sin instalar nada más)
**Guía completa paso a paso:** https://josephguerra562-ux.github.io/cafeteria-pos/instalar.html

1. En esa computadora descarga **[CafeteriaPOS-para-el-local.zip](https://josephguerra562-ux.github.io/cafeteria-pos/CafeteriaPOS-para-el-local.zip)** (unos 40 MB; también sirve pasarlo en USB). El botón "Code → Download ZIP" de GitHub NO sirve: trae solo el código.
2. Clic derecho → **Extraer todo**, mueve la carpeta a `C:\` para que quede `C:\CafeteriaPOS`, y abre **iniciar** (la primera vez crea el ícono del Escritorio).
3. Para recibir mejoras: cierra la ventana negra y abre **actualizar** (baja la versión nueva desde GitHub; la carpeta `datos` no se toca).
- Funciona en **Windows 7, 8, 8.1, 10 y 11** (32 o 64 bits): trae dos motores y `herramientas\motor.bat` elige solo. En Windows 7/8 usar **Chrome 109** o **Firefox 115 ESR** (Internet Explorer no sirve).
- GitHub arma el paquete solo en cada cambio (`.github/workflows/publicar.yml`: app compilada + Node 24 x64 y Node 12 x86 bajados de nodejs.org con su SHA-256 verificado). En esta PC también se puede armar con `herramientas\armar-paquete.ps1`.

## Abrirla (computadora de la caja)
1. Doble clic en **"Cafetería POS"** del Escritorio.
2. Se abre una ventana negra (la **caja principal**) y luego el navegador con la app. **No cierres la ventana negra** mientras el local esté abierto: es la que comparte los datos con las tablets.
3. La primera vez Windows pregunta si permites el acceso a la red: marca **Redes privadas** y toca **Permitir**.

## Conectar tablets y celulares (familiares que ayudan)
1. Conecta la tablet o el celular **al mismo WiFi** del local.
2. Abre **Chrome** y escribe la dirección que muestra la ventana negra (o Ajustes → "Este equipo y la red"), por ejemplo `http://192.168.1.11:5181`.
3. La primera vez pide el **código de 6 números** que muestra la ventana negra (o Ajustes en la computadora de la caja). Así ningún equipo extraño del WiFi puede entrar.
4. Listo: descarga el menú y todo lo que se registre ahí llega al instante a la computadora (y al revés).
- Para quitarle el acceso a un equipo: en la computadora de la caja, Ajustes → **Quitar acceso**. Si los clientes usan WiFi, mejor que sea una red de invitados aparte.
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
- **Caja principal**: `servidor/servidor.cjs` (CommonJS sin dependencias ni sintaxis moderna: corre en Node 12 y Node 24). Sirve `dist/` y la API `/api/info|registrar|subir|bajar|eventos|equipos|codigo|equipos/quitar`. Datos en `datos/registros.log` (una línea JSON por cambio, se compacta solo) + `datos/meta.json` (seq, equipos, código de enlace, llaves). Respaldo `datos/respaldos/cafeteria-AAAA-MM-DD.json` (5 min tras cambios, cada hora y al cerrar); para restaurar: copiarlo como `datos/restaurar.json` y abrir la caja. Si existe `datos/cafeteria.db` (versión SQLite anterior) se convierte sola con el motor nuevo. Último cambio gana por `actualizado`.
- **Seguridad en el WiFi**: equipos que no son la propia PC necesitan llave (código de 6 números, máx. 10 intentos fallidos cada 10 min); todas las llamadas llevan `X-Cafeteria: 1` (bloquea páginas web extrañas) y se valida el `Host` (contra DNS rebinding).
- **Motores**: `node\` (Node 24, Win10/11 x64) y `node-antiguo\` (Node 12.22.12 x86, Win7/8/8.1 y 32 bits; descargado de nodejs.org con su SHA-256 verificado, guardado en `motores\antiguo`, fuera de git). `actualizar.bat` usa `herramientas\actualizar.cjs` (descarga y descomprime en Node, sin PowerShell 5).
- **Sincronización**: `src/lib/sincro.ts` (cola de envío, avisos en vivo por Server-Sent Events, reintentos). Primer equipo con servidor vacío → sube todo; equipo nuevo con servidor con datos → descarga todo (conserva lo propio no-ejemplo).
- **Inventario**: stock = suma de movimientos (`kv.stock` como resumen, se recalcula en segundo plano). Receta por producto + `factor` / `reemplaza` / `receta` por opción (`src/lib/inventario.ts`). La venta guarda `consumo` para devolverlo exacto al anular.
- **Caja**: turnos por equipo (`src/lib/caja.ts`); pago mixto en `pago.partes`.
- Desarrollo: `npm run dev` (5180). Versión final: `npm run build` y `npm run servidor` (5181). `npm run preview` sirve sin sincronización.
- Ilustraciones SVG propias: `src/components/Ilustracion.tsx`. Menú, insumos y recetas de ejemplo: `src/data/semilla.ts`.
