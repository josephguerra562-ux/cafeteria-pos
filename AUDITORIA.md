# Auditoría de Cafetería POS — 27/11/2026

Objetivo: que la app corra fluida en tablets y celulares de gama media o con varios años, con pocos recursos, y quede pulida antes de publicarla.

## Resultados medidos (misma PC, antes → después)

| Medida | Antes | Después |
|---|---|---|
| Código que el equipo descarga y lee al abrir | 365 KB (109 KB comprimido) | **123 KB (41 KB comprimido)**, −66 % |
| Tipografía guardada para usar sin internet | 3 archivos, 57 KB | 1 archivo, 27 KB |
| Elementos en la pantalla de ventas | 2.349 | **~970** |
| Tocar "+" en tablet (promedio / peor caso) | 9,1 ms / 28 ms | **4,4 ms / 11 ms** |
| Tocar "+" en celular (promedio) | — | 2,6 ms |
| Abrir "Personalizar" | 22 ms | 10–14 ms |
| Memoria con 1 año de ventas (20.000) | **89 MB** | **7–12 MB** |
| Abrir la app con 1 año de ventas | leía las 20.000 ventas (0,5 s aquí; 3–5 s en tablet vieja) | lee solo los últimos 62 días |

En una tablet antigua todo es unas 6–10 veces más lento que en esta PC. Los tiempos de antes (~60–280 ms por toque) ya se sentían lentos; los de ahora (~25–100 ms) no.

## Qué se encontró y qué se corrigió

### Rendimiento
1. **React (55 % del código) → Preact**: se programa igual pero pesa ~4 KB en vez de ~60 KB comprimidos.
2. **Dibujos de productos**: cada uno tenía ~35 piezas vectoriales. Ahora cada dibujo se convierte una sola vez en una imagen y se reutiliza.
3. **Al tocar "+" se redibujaban las 51 tarjetas**. Ahora solo se redibuja la tarjeta que cambió y la línea del pedido.
4. **Historial de ventas completo en memoria**: después de un año eran 89 MB. Ahora quedan en memoria solo los últimos 62 días. Lo antiguo se lee por fecha solo cuando se pide (reportes con fechas viejas o búsqueda por número de comprobante).
5. **Guardado en cada toque**: tocar "+" diez veces seguidas eran diez escrituras. Ahora se agrupan cada 0,4 s. Si la app se cierra o pasa a segundo plano, se guarda al instante. La venta, el stock y la numeración siempre se guardan de inmediato.
6. **Pantallas de gestión** (Pedidos, Productos, Reportes, Ajustes): se cargan recién cuando se abren.
7. **Efectos que hacen trabajar la tarjeta gráfica**: se quitaron el desenfoque detrás de las ventanas, las sombras de los dibujos y el filtro gris.
8. **Tarjetas fuera de la pantalla**: el navegador ya no las dibuja hasta que se hace desplazamiento.
9. **Panel del pedido y cuadrícula de productos** se calculan por separado en tablet/PC, y el recálculo bajó a la mitad.
10. **Gráfico "Ventas por día"**: recorría las ventas una vez por cada día. Ahora hace una sola pasada.
11. **Fotos subidas**: se reducen a 400 px, lo que da archivos más livianos.

### Errores corregidos
1. **Doble cobro**: tocar "Confirmar pago" dos veces muy rápido podía registrar una segunda venta vacía de $0. Ahora es imposible.
2. **Pedido fantasma**: si la app se cerraba justo después de cobrar, el pedido ya pagado podía reaparecer en el carrito. Ahora el carrito vacío se guarda en el acto.
3. **Numeración repetida**: si los ajustes quedaban atrás, la app podía reutilizar un número de comprobante. Ahora nunca baja del mayor número guardado.
4. **Ventas duplicadas** la primera vez que se abría la app (se iniciaba dos veces).
5. **Ventas de ejemplo con hora futura** si se abría la app de madrugada.
6. **Botón "Atrás" de Android**: salía de la app aunque hubiera una ventana abierta. Ahora cierra solo la ventana de arriba (o el panel del pedido).
7. **Tecla Esc con dos ventanas abiertas**: cerraba las dos. Ahora cierra solo la de arriba.
8. **Mesa al cambiar el tipo de pedido**: el campo se pasaba de "En local" a "Para llevar". Ahora se limpia.
9. **Editar la cantidad en "Personalizar"** no revisaba el stock. Ahora sí.
10. **Números con miles** ("1.234,50") se leían mal. Corregido.
11. **"Ventas por hora"**: las ventas antes de las 6:00 o después de las 22:00 se sumaban en la primera o la última barra. Ahora el rango de horas se ajusta solo.
12. **Productos con el mismo nombre** se mezclaban en el ranking. Ahora se agrupan por producto.
13. **Si falla el guardado** (por ejemplo, sin espacio en el equipo), antes no avisaba. Ahora muestra un aviso.
14. **Si una pantalla falla al abrir**, antes quedaba en blanco. Ahora aparece un botón "Recargar" y los datos quedan a salvo.

### Compatibilidad con equipos antiguos
- Funciona en **Android con Chrome 88 o superior** (desde 2021) y en **iPad/iPhone con iOS 15 o superior** (iPad Air 2, iPad mini 4, iPhone 6s/7).
- Se quitaron funciones que no existen en navegadores viejos (`structuredClone`) y se agregaron respaldos para la altura de pantalla.
- La app pide al navegador **no borrar los datos** aunque el equipo se quede sin espacio.

### Uso táctil y detalles
- En celulares el botón "+" es una barra ancha y los nombres ya no se cortan.
- Los botones de cantidad y los pequeños son más grandes (40 px).
- El color de "presionado" ya no se queda pegado en pantallas táctiles.
- Los textos grises son más oscuros para leerse mejor en pantallas económicas.
- Si el equipo tiene activado "reducir animaciones", la app lo respeta.
- Hay una **pantalla de carga** inmediata ("Abriendo la caja…") mientras abre.
- La app **abre al instante desde la copia guardada**, aunque el WiFi esté lento.
- Cuando hay una versión nueva aparece el botón "Versión nueva lista · Tocar para actualizar". No se recarga sola para no cortar una venta.
- La **campana avisa si pasaron 7 días sin respaldo**. En Ajustes se ve la fecha del último respaldo y el espacio usado.
- En Pedidos se puede **buscar cualquier comprobante por número**, aunque sea de hace un año.

## Pruebas hechas
Todo se probó en la versión final: con 20.000 ventas simuladas (1 año), en tamaño tablet (1024×768) y en celular (375×812).
- Vender, personalizar, cobrar y el doble toque en cobrar.
- Botón Atrás y tecla Esc.
- Buscar un comprobante de hace un año y anularlo.
- Reportes de hace 10 meses (1.684 ventas).
- Productos (casillas, listas, escritura), Ajustes, pantallas por partes y aviso de versión nueva.
- Uso sin internet.
- Actualización de una base de datos de la versión anterior.

Sin errores en la consola.

## Lo que falta (funciones nuevas para decidir)
1. **Apertura y cierre de caja**: fondo inicial, retiros, y efectivo esperado contra contado.
2. **Pago mixto**: parte en efectivo y parte con tarjeta.
3. **PIN de administrador** para anular ventas, cambiar precios y borrar datos (evita fraudes).
4. **Propinas** en el cobro.
5. **Inventario de insumos por receta** (café en gramos, leche en ml).
6. **Varias tablets con los mismos datos**: necesita un servidor, porque hoy cada equipo guarda lo suyo.
7. **Factura electrónica del SRI**.
8. **Impresión directa en impresora térmica Bluetooth** desde Android (por ejemplo, con la app RawBT).

---

# Auditoría 2 — Windows antiguos y red del local (29/11/2026)

## Qué impedía usarla en Windows 7/8 (corregido)
1. El motor incluido (Node 24) solo funciona en Windows 10/11 de 64 bits → ahora el paquete trae también el **motor antiguo** (Node 12.22.12, 32 bits, oficial de nodejs.org con huella SHA-256 verificada) y `herramientas\motor.bat` elige solo según el Windows (probado con las versiones 6.1, 6.2, 6.3 y 10.0).
2. El servidor usaba una base de datos (`node:sqlite`) y sintaxis que solo traen los motores nuevos → reescrito en `servidor.cjs` sin dependencias ni sintaxis moderna, con los datos en archivos de texto que se escriben solo agregando al final. **Probado con Node 12**: ventas, enlace de equipos, reinicio sin pérdida de datos.
3. Los lanzadores usaban PowerShell 3/5 (`Invoke-WebRequest`, `Expand-Archive`, `$PSScriptRoot`), que Windows 7 no trae → `iniciar.bat` ya no los usa (la caja abre el navegador sola) y el actualizador está hecho en Node (descarga + ZIP). **Probado con Node 12** contra GitHub por internet seguro.
4. La app en el navegador ya era compatible (Chrome 88+): no usa funciones nuevas. En Windows 7/8 hace falta **Chrome 109 o Firefox 115 ESR**; Internet Explorer no sirve.

## Seguridad en el WiFi del local (corregido)
- **Antes**: cualquiera conectado al mismo WiFi (por ejemplo, un cliente) podía abrir la dirección de la caja y ver o cambiar ventas, precios e inventario.
- **Ahora**: cada tablet o celular se enlaza una vez con un **código de 6 números** que solo se ve en la computadora de la caja. Sin código, la caja responde "no autorizado" (probado). Máximo 10 intentos fallidos cada 10 minutos. Desde Ajustes se le puede **quitar el acceso** a un equipo: deja de sincronizar en ~3 segundos (probado).
- Las llamadas de la app llevan una marca propia y la caja valida el nombre de host: una página web cualquiera abierta en un equipo del local no puede usar la caja a escondidas.
- Recomendación: si los clientes usan WiFi, que sea una **red de invitados** separada.

## Otros detalles corregidos
- Al quitar el acceso, la tablet seguía mostrando "Conectado" hasta el siguiente cambio → ahora la caja corta su conexión en vivo al instante.
- El primer respaldo del día podía quedar vacío por una hora → ahora también se respalda 5 minutos después de cada cambio.
- El actualizador no puede reemplazar su propio archivo `.bat` a mitad de ejecución (todo va en una sola línea).
- Si el equipo pierde su memoria del navegador, se registra como equipo nuevo con otra serie: nunca reutiliza una serie para no repetir números.

# Auditoría 3 — Listo para pasar a la computadora del local (29/11/2026)

## Qué se encontró y se corrigió
- **Descargar desde GitHub no traía todo**: el botón "Code → Download ZIP" da solo el código (sin compilar y sin motores). Ahora GitHub arma solo el **paquete completo** en cada cambio (app compilada + Node 24 x64 + Node 12 x86 bajados de nodejs.org con su huella SHA-256 verificada) y lo publica con un enlace fijo, junto a una **guía de instalación** (`instalar.html`).
- **El modo sin internet tapaba otras páginas y descargas**: el service worker respondía con la app a cualquier dirección del sitio (el enlace del ZIP habría abierto la app). Ahora solo responde por la app y deja pasar las demás páginas y los `.zip` (que además nunca se guardan en la memoria del navegador).
- **Numeración tras borrar ventas de ejemplo**: la caja principal recordaba el número más alto aunque esas ventas se borraran (la primera venta real habría salido como la 141). Ahora recalcula al borrar y al arrancar. Probado con Node 12: 3 → 2 → 0 y 0 tras reiniciar.
- **Abrir `iniciar` dentro del ZIP sin descomprimir**: Windows lo corre en una carpeta temporal y las ventas se perderían. Ahora la ventana negra lo detecta y explica cómo extraer.
- **Navegador muy antiguo** (Internet Explorer, Chrome viejo): antes quedaba "Abriendo la caja…" para siempre. Ahora muestra qué navegador usar y la dirección a escribir.
- **Tablet sin acceso**: si la caja le quita el acceso, la tablet deja de verse "Conectado" y pide el código al instante.

## Lo que no se pudo probar desde aquí
- Una PC real con Windows 7/8 (el motor de Node 12 y `motor.bat` sí se probaron en esta PC, y la detección de versión de Windows con los valores de 7, 8, 8.1 y 10).
- Una tablet real en el WiFi del local, ni la impresora de tickets real.

# Mejora — Seguir vendiendo si la computadora no prende (29/11/2026)

- **Tablets con copia propia**: con un ajuste de Chrome (una vez por tablet, pasos con botones de copiar en Ajustes) la tablet guarda la app y abre aunque la computadora esté apagada; vende y envía todo sola al volver. Probado: con la caja apagada la app abrió, vendió la 001-000140 y al prender la caja la cola quedó en 0 y la venta llegó.
- **Sin el ajuste**: la app trae todas sus pantallas al abrir, así siguen funcionando si se cae el WiFi con la app abierta.
- **Dirección fija**: la ventana negra y Ajustes muestran la MAC para reservar la dirección en el router, y avisan si la dirección cambió. Probado simulando un cambio.
- **Caja de emergencia** (versión por internet, serie 901–909): carga el menú desde un respaldo (también el de `datos\respaldos`), vende con su propia serie y pasa las ventas a la caja con un archivo. Probado: 2 ventas ($4,90) pasaron a la caja, el inventario bajó una sola vez (café 3200 → 3166, leche 9000 → 8850) y recibir el mismo archivo otra vez no duplicó nada.
- **Arreglo de paso**: la caja ahora manda el tamaño de cada archivo (`Content-Length`), como cualquier servidor web.
- Sin probar aquí: el ajuste de Chrome en una tablet Android real y el botón "Enviar por WhatsApp" (en el navegador de pruebas solo existe "Descargar").
