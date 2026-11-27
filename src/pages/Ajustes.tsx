import { useEffect, useRef, useState } from 'react';
import { Database, Download, MonitorSmartphone, Percent, Plus, Printer, ReceiptText, RotateCcw, Store, Trash2, Upload, Users } from 'lucide-react';
import { useTienda } from '../lib/store';
import { calcularTotales, descargarArchivo, fecha, leerNumero, numeroComprobante } from '../lib/calculos';
import { contar, espacioUsado } from '../lib/db';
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
  const minimoNumero = useTienda((s) => s.mayorNumero) + 1;
  const ultimoRespaldo = useTienda((s) => s.ultimoRespaldo);
  const [espacio, setEspacio] = useState<{ usado: number; total: number } | null>(null);
  useEffect(() => {
    void espacioUsado().then(setEspacio);
  }, []);
  const diasSinRespaldo = ultimoRespaldo ? Math.floor((Date.now() - ultimoRespaldo) / 86_400_000) : null;
  const [numTxt, setNumTxt] = useState(String(ajustes.siguienteNumero));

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
      cajero: ajustes.cajeroActual,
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
          <small>Los cambios se guardan solos en este dispositivo</small>
        </h1>
      </div>

      <div className="grilla-ajustes">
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
            <ReceiptText size={18} /> Comprobante
          </h3>
          <div className="campo" style={{ marginBottom: 8 }}>
            <span>Ancho del papel de la impresora</span>
            <div className="segmentado">
              {([80, 58] as const).map((a) => (
                <button key={a} className={ajustes.anchoRecibo === a ? 'activo' : ''} onClick={() => void guardarAjustes({ anchoRecibo: a })}>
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
            <Interruptor etiqueta="Imprimir al cobrar" encendido={ajustes.imprimirAlCobrar} onCambio={(v) => void guardarAjustes({ imprimirAlCobrar: v })} />
          </div>
          <div className="fila-campos" style={{ alignItems: 'end' }}>
            <label className="campo">
              <span>Próximo número de comprobante</span>
              <input
                className="entrada"
                inputMode="numeric"
                value={numTxt}
                onChange={(e) => setNumTxt(e.target.value)}
                onBlur={() => {
                  const v = Math.max(minimoNumero, Math.floor(leerNumero(numTxt)) || minimoNumero);
                  setNumTxt(String(v));
                  void guardarAjustes({ siguienteNumero: v });
                  if (v !== Math.floor(leerNumero(numTxt))) avisar(`El número no puede ser menor que ${numeroComprobante(minimoNumero)}`, 'info');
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
                  {c === ajustes.cajeroActual && <small style={{ color: 'var(--verde-600)', fontWeight: 700 }}> · en turno</small>}
                </span>
                <button
                  className="mini-boton peligro"
                  disabled={ajustes.cajeros.length <= 1}
                  aria-label={`Quitar a ${c}`}
                  onClick={() => {
                    const cajeros = ajustes.cajeros.filter((x) => x !== c);
                    void guardarAjustes({ cajeros, cajeroActual: c === ajustes.cajeroActual ? cajeros[0] : ajustes.cajeroActual });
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
                if (await confirmar({ titulo: '¿Restablecer la app de fábrica?', texto: 'Se borra TODO (menú, fotos, ventas y ajustes) y vuelve el menú de ejemplo. No se puede deshacer: descarga un respaldo antes.', boton: 'Restablecer todo', peligro: true })) {
                  await restablecerTodo();
                  avisar('App restablecida', 'info');
                }
              }}
            >
              <RotateCcw size={18} /> Restablecer todo de fábrica
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
