import { useEffect, useRef, useState } from 'react';
import { Database, Download, MonitorSmartphone, Network, Percent, Plus, Printer, ReceiptText, RotateCcw, Store, Trash2, Upload, Users, Wifi, WifiOff } from 'lucide-react';
import { useTienda } from '../lib/store';
import { calcularTotales, descargarArchivo, fecha, leerNumero, numeroComprobante } from '../lib/calculos';
import { contar, espacioUsado, mayorNumero } from '../lib/db';
import { codigoDeEnlace, listarEquipos, quitarAcceso, type EquipoRed } from '../lib/sincro';
import type { Venta } from '../lib/tipos';
import { Interruptor } from '../components/comunes';

// Aviso del navegador para instalar la app (Chrome / Edge / Android)
interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
let eventoInstalar: EventoInstalar | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  eventoInstalar = e as EventoInstalar;
});

export function Ajustes() {
  const ajustes = useTienda((s) => s.ajustes);
  const guardarAjustes = useTienda((s) => s.guardarAjustes);
  const imprimirVenta = useTienda((s) => s.imprimirVenta);
  const avisar = useTienda((s) => s.avisar);
  const confirmar = useTienda((s) => s.confirmar);
  const borrarVentasDemo = useTienda((s) => s.borrarVentasDemo);
  const borrarTodasLasVentas = useTienda((s) => s.borrarTodasLasVentas);
  const restablecerTodo = useTienda((s) => s.restablecerTodo);
  const exportarRespaldo = useTienda((s) => s.exportarRespaldo);
  const importarRespaldo = useTienda((s) => s.importarRespaldo);
  const archivoRef = useRef<HTMLInputElement>(null);
  const [nuevoCajero, setNuevoCajero] = useState('');
  const [ivaTxt, setIvaTxt] = useState(String(ajustes.ivaPorcentaje));
  const [puedeInstalar, setPuedeInstalar] = useState(!!eventoInstalar);
  const instalada = window.matchMedia('(display-mode: standalone)').matches;
  const hayDemo = useTienda((s) => s.hayDemo);
  const dispositivo = useTienda((s) => s.dispositivo);
  const guardarDispositivo = useTienda((s) => s.guardarDispositivo);
  const red = useTienda((s) => s.red);
  const conectado = red.estado !== 'solo';
  const [minimoNumero, setMinimoNumero] = useState(1);
  useEffect(() => {
    void mayorNumero(dispositivo.punto).then((m) => setMinimoNumero(m + 1));
  }, [dispositivo.punto, dispositivo.siguienteNumero]);
  const ultimoRespaldo = useTienda((s) => s.ultimoRespaldo);
  const [espacio, setEspacio] = useState<{ usado: number; total: number } | null>(null);
  useEffect(() => {
    void espacioUsado().then(setEspacio);
  }, []);
  const diasSinRespaldo = ultimoRespaldo ? Math.floor((Date.now() - ultimoRespaldo) / 86_400_000) : null;
  const [numTxt, setNumTxt] = useState(String(dispositivo.siguienteNumero));
  useEffect(() => setNumTxt(String(dispositivo.siguienteNumero)), [dispositivo.siguienteNumero]);

  useEffect(() => {
    const fn = () => setPuedeInstalar(true);
    window.addEventListener('beforeinstallprompt', fn);
    return () => window.removeEventListener('beforeinstallprompt', fn);
  }, []);

  const n = ajustes.negocio;
  const setNegocio = (c: Partial<typeof n>) => void guardarAjustes({ negocio: { ...n, ...c } });

  const imprimirPrueba = () => {
    const lineas = [
      { uid: 'a', productoId: 'x', nombre: 'Cappuccino', precioBase: 2.5, mods: [{ grupoId: 'tamano', grupo: 'Tamaño', opcionId: 'grande', nombre: 'Grande 16 oz', precio: 0.5 }], nota: '', cantidad: 2 },
      { uid: 'b', productoId: 'y', nombre: 'Croissant', precioBase: 1.75, mods: [], nota: 'Calentado', cantidad: 1 },
    ];
    const totales = calcularTotales({ lineas, descuento: null }, ajustes);
    const prueba: Venta = {
      id: 'prueba',
      numero: 0,
      fecha: Date.now(),
      cajero: dispositivo.cajeroActual,
      punto: dispositivo.punto,
      tipo: 'local',
      cliente: 'PRUEBA DE IMPRESIÓN',
      clienteDoc: '',
      clienteEmail: '',
      mesa: 'Mesa 1',
      lineas,
      descuento: null,
      nota: '',
      totales,
      pago: { metodo: 'efectivo', recibido: 10, cambio: 10 - totales.total, referencia: '' },
      estado: 'pagado',
      preparacion: 'entregado',
    };
    imprimirVenta(prueba);
  };

  return (
    <div className="pagina">
      <div className="pagina-cabecera">
        <h1>
          Ajustes
          <small>{conectado ? 'Los datos del negocio se comparten con todos los equipos; el comprobante y la impresora son de este equipo' : 'Los cambios se guardan solos en este equipo'}</small>
        </h1>
      </div>

      <div className="grilla-ajustes">
        <TarjetaRed />

        <div className="tarjeta">
          <h3>
            <Store size={18} /> Datos del negocio
          </h3>
          <div className="campos-form">
            <label className="campo">
              <span>Nombre comercial</span>
              <input className="entrada" value={n.nombre} onChange={(e) => setNegocio({ nombre: e.target.value })} />
            </label>
            <div className="fila-campos">
              <label className="campo">
                <span>RUC</span>
                <input className="entrada" inputMode="numeric" value={n.ruc} onChange={(e) => setNegocio({ ruc: e.target.value })} />
              </label>
              <label className="campo">
                <span>Teléfono</span>
                <input className="entrada" value={n.telefono} onChange={(e) => setNegocio({ telefono: e.target.value })} />
              </label>
            </div>
            <label className="campo">
              <span>Dirección</span>
              <input className="entrada" value={n.direccion} onChange={(e) => setNegocio({ direccion: e.target.value })} />
            </label>
            <label className="campo">
              <span>Mensaje al pie del comprobante</span>
              <input className="entrada" value={n.pie} onChange={(e) => setNegocio({ pie: e.target.value })} />
            </label>
          </div>
        </div>

        <div className="tarjeta">
          <h3>
            <Percent size={18} /> Impuestos y precios
          </h3>
          <label className="campo" style={{ maxWidth: 200 }}>
            <span>IVA (%)</span>
            <input
              className="entrada"
              inputMode="decimal"
              value={ivaTxt}
              onChange={(e) => setIvaTxt(e.target.value)}
              onBlur={() => {
                const v = Math.max(0, Math.min(100, leerNumero(ivaTxt)));
                setIvaTxt(String(v));
                void guardarAjustes({ ivaPorcentaje: v });
              }}
            />
          </label>
          <div className="fila-interruptor">
            <span>
              <b>Los precios del menú ya incluyen IVA</b>
              <small>{ajustes.preciosIncluyenIva ? 'El IVA se calcula “por dentro” del precio (lo usual en Ecuador).' : 'El IVA se suma encima del precio del menú.'}</small>
            </span>
            <Interruptor etiqueta="Precios incluyen IVA" encendido={ajustes.preciosIncluyenIva} onCambio={(v) => void guardarAjustes({ preciosIncluyenIva: v })} />
          </div>

          <h3 style={{ marginTop: 18 }}>
            <ReceiptText size={18} /> Comprobante e impresora de este equipo
          </h3>
          <div className="campo" style={{ marginBottom: 8 }}>
            <span>Ancho del papel de la impresora</span>
            <div className="segmentado">
              {([80, 58] as const).map((a) => (
                <button key={a} className={dispositivo.anchoRecibo === a ? 'activo' : ''} onClick={() => guardarDispositivo({ anchoRecibo: a })}>
                  {a} mm
                </button>
              ))}
            </div>
          </div>
          <div className="fila-interruptor">
            <span>
              <b>Imprimir automáticamente al cobrar</b>
              <small>Abre la impresión apenas se confirma el pago</small>
            </span>
            <Interruptor etiqueta="Imprimir al cobrar" encendido={dispositivo.imprimirAlCobrar} onCambio={(v) => guardarDispositivo({ imprimirAlCobrar: v })} />
          </div>
          <div className="fila-campos" style={{ alignItems: 'end' }}>
            <label className="campo">
              <span>Próximo comprobante (punto {dispositivo.punto})</span>
              <input
                className="entrada"
                inputMode="numeric"
                value={numTxt}
                onChange={(e) => setNumTxt(e.target.value)}
                onBlur={() => {
                  const v = Math.max(minimoNumero, Math.floor(leerNumero(numTxt)) || minimoNumero);
                  setNumTxt(String(v));
                  guardarDispositivo({ siguienteNumero: v });
                  if (v !== Math.floor(leerNumero(numTxt))) avisar(`El número no puede ser menor que ${numeroComprobante(minimoNumero, dispositivo.punto)}`, 'info');
                }}
              />
            </label>
            <button className="boton" onClick={imprimirPrueba}>
              <Printer size={17} /> Imprimir prueba
            </button>
          </div>
        </div>

        <div className="tarjeta">
          <h3>
            <Users size={18} /> Personal y mesas
          </h3>
          <div className="campo-titulo" style={{ marginBottom: 8 }}>
            Cajeros / meseros
          </div>
          <div className="lista-simple">
            {ajustes.cajeros.map((c) => (
              <div className="item" key={c}>
                <span className="avatar" style={{ width: 30, height: 30, fontSize: 13 }}>
                  {c.slice(0, 1).toUpperCase()}
                </span>
                <span>
                  {c}
                  {c === dispositivo.cajeroActual && <small style={{ color: 'var(--verde-600)', fontWeight: 700 }}> · atiende aquí</small>}
                </span>
                <button
                  className="mini-boton peligro"
                  disabled={ajustes.cajeros.length <= 1}
                  aria-label={`Quitar a ${c}`}
                  onClick={() => {
                    const cajeros = ajustes.cajeros.filter((x) => x !== c);
                    guardarAjustes({ cajeros });
                    if (c === dispositivo.cajeroActual) guardarDispositivo({ cajeroActual: cajeros[0] });
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <form
            className="fila-agregar"
            onSubmit={(e) => {
              e.preventDefault();
              const nombre = nuevoCajero.trim();
              if (!nombre || ajustes.cajeros.includes(nombre)) return;
              void guardarAjustes({ cajeros: [...ajustes.cajeros, nombre] });
              setNuevoCajero('');
            }}
          >
            <input className="entrada" value={nuevoCajero} onChange={(e) => setNuevoCajero(e.target.value)} placeholder="Nombre de la persona" />
            <button className="boton suave" type="submit" disabled={!nuevoCajero.trim()}>
              <Plus size={17} /> Agregar
            </button>
          </form>
          <label className="campo" style={{ marginTop: 16, maxWidth: 200 }}>
            <span>Número de mesas</span>
            <input className="entrada" type="number" min={0} max={99} value={ajustes.mesas} onChange={(e) => void guardarAjustes({ mesas: Math.max(0, Math.min(99, Math.floor(Number(e.target.value) || 0))) })} />
          </label>
        </div>

        <div className="tarjeta">
          <h3>
            <MonitorSmartphone size={18} /> Instalar en tablet, celular o PC
          </h3>
          {instalada ? (
            <p className="ayuda">✅ La app ya está instalada en este dispositivo y funciona sin internet.</p>
          ) : (
            <>
              <p className="ayuda" style={{ marginTop: 0 }}>
                Instálala como una app: se abre a pantalla completa, con su propio ícono, y funciona sin internet.
              </p>
              {puedeInstalar ? (
                <button
                  className="boton primario"
                  onClick={async () => {
                    if (!eventoInstalar) return;
                    await eventoInstalar.prompt();
                    eventoInstalar = null;
                    setPuedeInstalar(false);
                  }}
                >
                  <Download size={18} /> Instalar la app
                </button>
              ) : (
                <p className="ayuda">
                  <b>Android / Chrome:</b> menú ⋮ → “Instalar aplicación” o “Agregar a la pantalla principal”.
                  <br />
                  <b>iPad / iPhone (Safari):</b> botón Compartir → “Agregar a inicio”.
                  <br />
                  <b>PC (Chrome / Edge):</b> ícono de instalar en la barra de direcciones.
                </p>
              )}
            </>
          )}
          <h3 style={{ marginTop: 18 }}>
            <Database size={18} /> Respaldo de datos
          </h3>
          <p className="ayuda" style={{ marginTop: 0 }}>
            Todo se guarda en este dispositivo. Descarga un respaldo cada semana (o antes de cambiar de equipo).
            <br />
            <b style={{ color: diasSinRespaldo === null || diasSinRespaldo >= 7 ? 'var(--rojo)' : 'var(--verde-700)' }}>
              {ultimoRespaldo ? `Último respaldo: ${fecha(ultimoRespaldo)} (hace ${diasSinRespaldo === 0 ? 'menos de un día' : diasSinRespaldo === 1 ? '1 día' : `${diasSinRespaldo} días`})` : 'Todavía no has descargado ningún respaldo.'}
            </b>
            {espacio && espacio.total > 0 && (
              <>
                <br />
                Espacio usado por la app: {(espacio.usado / 1048576).toFixed(1)} MB
              </>
            )}
          </p>
          <div className="acciones-datos">
            <button
              className="boton suave"
              onClick={async () => {
                const hoy = new Date().toISOString().slice(0, 10);
                descargarArchivo(`respaldo-cafeteria-${hoy}.json`, await exportarRespaldo(), 'application/json');
                avisar('Respaldo descargado');
              }}
            >
              <Download size={18} /> Descargar respaldo
            </button>
            <input
              ref={archivoRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                if (!(await confirmar({ titulo: '¿Restaurar este respaldo?', texto: 'Se reemplazarán TODOS los datos actuales (menú, ventas y ajustes) por los del archivo.', boton: 'Restaurar', peligro: true }))) return;
                try {
                  await importarRespaldo(await f.text());
                  avisar('Respaldo restaurado');
                } catch (err) {
                  avisar(err instanceof Error ? err.message : 'No se pudo leer el respaldo', 'error');
                }
              }}
            />
            <button className="boton" onClick={() => archivoRef.current?.click()}>
              <Upload size={18} /> Restaurar desde un respaldo
            </button>
            {hayDemo && (
              <button
                className="boton"
                onClick={async () => {
                  if (await confirmar({ titulo: '¿Borrar las ventas de ejemplo?', texto: 'Se eliminan solo las ventas de ejemplo. Tus ventas reales se quedan.', boton: 'Borrar ejemplos', peligro: true })) {
                    await borrarVentasDemo();
                    avisar('Ventas de ejemplo eliminadas');
                  }
                }}
              >
                <Trash2 size={18} /> Borrar ventas de ejemplo
              </button>
            )}
            <button
              className="boton peligro"
              onClick={async () => {
                const total = await contar('ventas');
                if (await confirmar({ titulo: '¿Borrar TODAS las ventas?', texto: `Se eliminarán las ${total} ventas registradas y la numeración vuelve a 000001. El menú y los ajustes se mantienen. No se puede deshacer: descarga un respaldo antes.`, boton: 'Borrar ventas', peligro: true })) {
                  await borrarTodasLasVentas();
                  setNumTxt('1');
                  avisar('Ventas eliminadas', 'info');
                }
              }}
            >
              <Trash2 size={18} /> Borrar todas las ventas
            </button>
            <button
              className="boton peligro"
              onClick={async () => {
                if (conectado) {
                  if (await confirmar({ titulo: '¿Volver a descargar todo?', texto: 'Este equipo borra su copia y la vuelve a descargar desde la caja principal. Los datos de la caja principal no se tocan.', boton: 'Descargar de nuevo' })) {
                    await restablecerTodo();
                    avisar('Datos descargados de nuevo', 'info');
                  }
                  return;
                }
                if (await confirmar({ titulo: '¿Restablecer la app de fábrica?', texto: 'Se borra TODO (menú, fotos, ventas y ajustes) y vuelve el menú de ejemplo. No se puede deshacer: descarga un respaldo antes.', boton: 'Restablecer todo', peligro: true })) {
                  await restablecerTodo();
                  avisar('App restablecida', 'info');
                }
              }}
            >
              <RotateCcw size={18} /> {conectado ? 'Volver a descargar todo desde la caja principal' : 'Restablecer todo de fábrica'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Este equipo, su punto de emisión y la conexión con la caja principal */
function TarjetaRed() {
  const dispositivo = useTienda((s) => s.dispositivo);
  const guardarDispositivo = useTienda((s) => s.guardarDispositivo);
  const red = useTienda((s) => s.red);
  const [nombre, setNombre] = useState(dispositivo.nombre);
  const [equipos, setEquipos] = useState<{ equipos: EquipoRed[]; conectados: number } | null>(null);
  // El código de enlace solo se ve en la computadora de la caja
  const [codigo, setCodigo] = useState<string | null>(null);
  const confirmar = useTienda((s) => s.confirmar);
  const avisar = useTienda((s) => s.avisar);
  useEffect(() => {
    if (red.estado !== 'conectado') return;
    let vigente = true;
    const leer = () => void listarEquipos().then((e) => vigente && setEquipos(e));
    void codigoDeEnlace().then((c) => vigente && setCodigo(c));
    leer();
    const t = setInterval(leer, 15000);
    return () => {
      vigente = false;
      clearInterval(t);
    };
  }, [red.estado]);

  const estadoTexto: Record<typeof red.estado, string> = {
    solo: 'Funcionando solo en este equipo',
    buscando: 'Conectando con la caja principal…',
    conectado: 'Conectado a la caja principal',
    'sin-conexion': 'Sin conexión con la caja principal',
    'pide-codigo': 'Falta conectar este equipo',
  };

  return (
    <div className="tarjeta">
      <h3>
        <Network size={18} /> Este equipo y la red
      </h3>
      <div className={`estado-red ${red.estado}`}>
        {red.estado === 'conectado' ? <Wifi size={20} /> : <WifiOff size={20} />}
        <span>
          <b>{estadoTexto[red.estado]}</b>
          <small>
            {red.estado === 'solo' && 'Para compartir datos con tablets y celulares, abre la app con el ícono “Cafetería POS” de la computadora de la caja.'}
            {red.estado === 'conectado' && (red.pendientes ? `Enviando ${red.pendientes} cambios…` : 'Todo enviado. Los cambios de los otros equipos llegan al instante.')}
            {red.estado === 'pide-codigo' && 'Escribe el código de 6 números que muestra la computadora de la caja para compartir las ventas.'}
            {red.estado === 'sin-conexion' && `Puedes seguir vendiendo: ${red.pendientes ? `${red.pendientes} cambios esperan` : 'los cambios esperan'} y se envían solos cuando vuelva la conexión. Revisa que la computadora de la caja esté prendida y en el mismo WiFi.`}
          </small>
        </span>
      </div>
      {red.estado === 'pide-codigo' && (
        <button className="boton primario" style={{ marginTop: 10 }} onClick={() => useTienda.setState({ verEnlace: true })}>
          Escribir el código
        </button>
      )}
      {codigo && (
        <div className="codigo-caja">
          <span>
            <small>Código para conectar una tablet o celular</small>
            <b className="tabular">{codigo}</b>
          </span>
          <button
            className="boton chico"
            onClick={async () => {
              if (await confirmar({ titulo: '¿Cambiar el código?', texto: 'Los equipos ya conectados siguen funcionando. Solo los nuevos usarán el código nuevo.', boton: 'Cambiar código' })) {
                const c = await codigoDeEnlace(true);
                if (c) setCodigo(c);
              }
            }}
          >
            Cambiar
          </button>
        </div>
      )}
      <div className="fila-campos" style={{ marginTop: 12 }}>
        <label className="campo">
          <span>Nombre de este equipo</span>
          <input className="entrada" value={nombre} onChange={(e) => setNombre(e.target.value)} onBlur={() => nombre.trim() && nombre.trim() !== dispositivo.nombre && guardarDispositivo({ nombre: nombre.trim() })} placeholder="Ej. Caja, Tablet barra" />
        </label>
        <label className="campo">
          <span>Punto de emisión</span>
          <input className="entrada" value={dispositivo.punto} disabled />
        </label>
      </div>
      {red.direcciones.length > 0 && (
        <div className="conectar-otro">
          <b>Para conectar una tablet o celular</b>
          <small>Conéctalo al mismo WiFi y abre en su navegador (Chrome):</small>
          {red.direcciones.map((d) => (
            <code key={d}>{d}</code>
          ))}
        </div>
      )}
      {equipos && equipos.equipos.length > 0 && (
        <>
          <div className="campo-titulo" style={{ margin: '14px 0 8px' }}>
            Equipos registrados
          </div>
          <div className="lista-simple">
            {equipos.equipos.map((e) => (
              <div className="item" key={e.id}>
                <span className="avatar" style={{ width: 32, height: 32, fontSize: 12 }}>
                  {e.punto}
                </span>
                <span>
                  {e.nombre}
                  {e.id === dispositivo.id && <small style={{ color: 'var(--verde-600)', fontWeight: 700 }}> · este equipo</small>}
                  <div className="ayuda">
                    Visto por última vez: {fecha(e.visto)}
                    {e.conAcceso === false && ' · sin acceso'}
                  </div>
                </span>
                {codigo && e.punto !== '001' && e.conAcceso && (
                  <button
                    className="boton chico peligro"
                    onClick={async () => {
                      if (await confirmar({ titulo: `¿Quitar el acceso a ${e.nombre}?`, texto: 'Ese equipo deja de recibir y enviar datos. Para volver a conectarlo hará falta el código.', boton: 'Quitar acceso', peligro: true })) {
                        if (await quitarAcceso(e.id)) {
                          avisar('Acceso quitado', 'info');
                          void listarEquipos().then(setEquipos);
                        }
                      }
                    }}
                  >
                    Quitar acceso
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
