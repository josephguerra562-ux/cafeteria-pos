import { useEffect, useMemo, useState } from 'react';
import { Ban, Banknote, ChefHat, CircleCheck, ClipboardList, CreditCard, Landmark, PackageCheck, Printer, Search, Shuffle, Sparkles, X } from 'lucide-react';
import { useTienda } from '../lib/store';
import { useVentasRango } from '../lib/ventas';
import { ventasPorNumero } from '../lib/db';
import { dinero, fecha, hora, inicioDelDia, NOMBRE_METODO, NOMBRE_PREPARACION, NOMBRE_TIPO, numeroComprobante } from '../lib/calculos';
import type { EstadoPreparacion, MetodoPago, Venta } from '../lib/tipos';
import { Modal } from '../components/comunes';
import { Recibo } from '../components/Recibo';

type Rango = 'hoy' | 'ayer' | '7d' | '30d';
type FiltroEstado = 'todos' | EstadoPreparacion | 'anulado';

const DIA = 86_400_000;
const ICONO_METODO: Record<MetodoPago | 'mixto', typeof Banknote> = { efectivo: Banknote, tarjeta: CreditCard, transferencia: Landmark, mixto: Shuffle };
const ICONO_PREP: Record<EstadoPreparacion, typeof ChefHat> = { preparando: ChefHat, listo: CircleCheck, entregado: PackageCheck };
const SIGUIENTE: Record<EstadoPreparacion, EstadoPreparacion> = { preparando: 'listo', listo: 'entregado', entregado: 'preparando' };

export function Pedidos() {
  const cambiarPreparacion = useTienda((s) => s.cambiarPreparacion);
  const version = useTienda((s) => s.versionVentas);
  const [rango, setRango] = useState<Rango>('hoy');
  const [estado, setEstado] = useState<FiltroEstado>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [limite, setLimite] = useState(60);
  const [detalle, setDetalle] = useState<string | null>(null);

  const hoy = inicioDelDia();
  const [desde, hasta] = rango === 'hoy' ? [hoy, Infinity] : rango === 'ayer' ? [hoy - DIA, hoy] : rango === '7d' ? [hoy - 6 * DIA, Infinity] : [hoy - 29 * DIA, Infinity];
  const { ventas: enRango } = useVentasRango(desde, hasta);

  // Buscar un comprobante por número en TODO el historial (aunque sea antiguo): "45" o "002-45"
  const coincide = busqueda.trim().match(/^(?:(\d{1,3})-)?0*(\d{1,9})$/);
  const numeroBuscado = coincide ? parseInt(coincide[2], 10) : null;
  const puntoBuscado = coincide?.[1] ? coincide[1].padStart(3, '0') : null;
  const [encontradas, setEncontradas] = useState<Venta[]>([]);
  useEffect(() => {
    if (numeroBuscado === null) return setEncontradas([]);
    let vigente = true;
    ventasPorNumero(numeroBuscado)
      .then((v) => vigente && setEncontradas(v.filter((x) => !puntoBuscado || x.punto === puntoBuscado)))
      .catch(() => vigente && setEncontradas([]));
    return () => {
      vigente = false;
    };
  }, [numeroBuscado, puntoBuscado, version]);

  const conteo = useMemo(() => {
    const c: Record<FiltroEstado, number> = { todos: enRango.length, preparando: 0, listo: 0, entregado: 0, anulado: 0 };
    for (const v of enRango) c[v.estado === 'anulado' ? 'anulado' : v.preparacion]++;
    return c;
  }, [enRango]);

  const lista = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const ids = new Set(enRango.map((v) => v.id));
    const base = encontradas.length ? [...enRango, ...encontradas.filter((v) => !ids.has(v.id))] : enRango;
    return base
      .filter((v) => {
        if (estado === 'anulado' && v.estado !== 'anulado') return false;
        if (estado !== 'todos' && estado !== 'anulado' && (v.estado === 'anulado' || v.preparacion !== estado)) return false;
        if (!q) return true;
        if (numeroBuscado !== null && v.numero === numeroBuscado && (!puntoBuscado || v.punto === puntoBuscado)) return true;
        return numeroComprobante(v.numero, v.punto).includes(q) || v.cliente.toLowerCase().includes(q) || v.mesa.toLowerCase().includes(q) || v.lineas.some((l) => l.nombre.toLowerCase().includes(q));
      })
      .sort((a, b) => b.fecha - a.fecha);
  }, [enRango, estado, busqueda, encontradas, numeroBuscado]);

  const cobradas = lista.filter((v) => v.estado === 'pagado');
  const total = cobradas.reduce((s, v) => s + v.totales.total, 0);
  const ventaDetalle = lista.find((v) => v.id === detalle) ?? encontradas.find((v) => v.id === detalle) ?? null;

  return (
    <div className="pagina">
      <div className="pagina-cabecera">
        <h1>
          Pedidos
          <small className="tabular">
            {cobradas.length} cobrados · {dinero(total)}
          </small>
        </h1>
        <div className="pildoras">
          {(
            [
              ['hoy', 'Hoy'],
              ['ayer', 'Ayer'],
              ['7d', 'Últimos 7 días'],
              ['30d', 'Últimos 30 días'],
            ] as [Rango, string][]
          ).map(([id, n]) => (
            <button key={id} className={`pildora ${rango === id ? 'activa' : ''}`} onClick={() => setRango(id)}>
              {n}
            </button>
          ))}
        </div>
      </div>

      <AvisoDemo />

      <div className="barra-filtros">
        <label className="buscador">
          <Search size={18} color="var(--verde-700)" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="N.º de comprobante, cliente, mesa o producto…" />
          {busqueda && (
            <button className="mini-boton" style={{ border: 0 }} onClick={() => setBusqueda('')} aria-label="Borrar búsqueda">
              <X size={16} />
            </button>
          )}
        </label>
        <div className="pildoras">
          {(['todos', 'preparando', 'listo', 'entregado', 'anulado'] as FiltroEstado[]).map((e) => (
            <button key={e} className={`pildora ${estado === e ? 'activa' : ''}`} onClick={() => setEstado(e)}>
              {e === 'todos' ? 'Todos' : e === 'anulado' ? 'Anulados' : NOMBRE_PREPARACION[e]}
              <span className="num">{conteo[e]}</span>
            </button>
          ))}
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="tarjeta pedido-vacio" style={{ minHeight: 260 }}>
          <div className="icono">
            <ClipboardList size={28} />
          </div>
          <b style={{ color: 'var(--tinta)' }}>No hay pedidos para mostrar</b>
          <p style={{ margin: 0 }}>Cambia el rango de fechas o el filtro de estado.</p>
        </div>
      ) : (
        <div className="grilla-pedidos">
          {lista.slice(0, limite).map((v) => {
            const Metodo = ICONO_METODO[v.pago.metodo];
            const Prep = ICONO_PREP[v.preparacion];
            return (
              <div key={v.id} className={`tarjeta-pedido ${v.estado === 'anulado' ? 'anulado' : ''}`} onClick={() => setDetalle(v.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setDetalle(v.id)}>
                <div className="arriba">
                  <div>
                    <div className="numero tabular">#{numeroComprobante(v.numero, v.punto)}</div>
                    <div className="cuando">
                      {v.fecha >= hoy ? hora(v.fecha) : `${fecha(v.fecha)} · ${hora(v.fecha)}`} · {NOMBRE_TIPO[v.tipo]}
                      {v.mesa ? ` · ${v.mesa}` : ''}
                      {v.cliente ? ` · ${v.cliente}` : ''}
                    </div>
                  </div>
                  {v.estado === 'anulado' ? (
                    <span className="estado anulado">
                      <Ban size={13} /> Anulado
                    </span>
                  ) : (
                    <button
                      className={`estado ${v.preparacion}`}
                      title="Tocar para cambiar el estado"
                      onClick={(e) => {
                        e.stopPropagation();
                        cambiarPreparacion(v, SIGUIENTE[v.preparacion]);
                      }}
                    >
                      <Prep size={13} /> {NOMBRE_PREPARACION[v.preparacion]}
                    </button>
                  )}
                </div>
                <div className="items">
                  {v.lineas.map((l) => `${l.cantidad}× ${l.nombre}`).join(' · ')}
                  {v.nota && <div style={{ color: 'var(--ambar)', marginTop: 4 }}>Nota: {v.nota}</div>}
                </div>
                <div className="abajo">
                  <span className="metodo-chip">
                    <Metodo size={15} /> {NOMBRE_METODO[v.pago.metodo]}
                    {v.descuento && <span style={{ color: 'var(--rojo)' }}>· desc.</span>}
                  </span>
                  <span className="monto tabular">{dinero(v.totales.total)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {lista.length > limite && (
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button className="boton" onClick={() => setLimite((l) => l + 60)}>
            Ver más pedidos ({lista.length - limite} restantes)
          </button>
        </div>
      )}

      {ventaDetalle && <DetalleVenta venta={ventaDetalle} onCerrar={() => setDetalle(null)} />}
    </div>
  );
}

export function AvisoDemo() {
  const hayDemo = useTienda((s) => s.hayDemo);
  const borrarVentasDemo = useTienda((s) => s.borrarVentasDemo);
  const confirmar = useTienda((s) => s.confirmar);
  const avisar = useTienda((s) => s.avisar);
  if (!hayDemo) return null;
  return (
    <div className="banda-aviso">
      <Sparkles size={20} />
      <span>
        Estás viendo <b>ventas de ejemplo</b> para que pruebes los reportes. Cuando empieces a vender de verdad, bórralas.
      </span>
      <button
        className="boton chico"
        onClick={async () => {
          if (await confirmar({ titulo: '¿Borrar las ventas de ejemplo?', texto: 'Se eliminan solo las ventas de ejemplo. Tus ventas reales se quedan como están.', boton: 'Borrar ejemplos', peligro: true })) {
            await borrarVentasDemo();
            avisar('Ventas de ejemplo eliminadas');
          }
        }}
      >
        Borrar ejemplos
      </button>
    </div>
  );
}

function DetalleVenta({ venta, onCerrar }: { venta: Venta; onCerrar: () => void }) {
  const ajustes = useTienda((s) => s.ajustes);
  const imprimirVenta = useTienda((s) => s.imprimirVenta);
  const anularVenta = useTienda((s) => s.anularVenta);
  const cambiarPreparacion = useTienda((s) => s.cambiarPreparacion);
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState('');

  return (
    <Modal
      titulo={`Pedido #${numeroComprobante(venta.numero, venta.punto)}`}
      onCerrar={onCerrar}
      pie={
        anulando ? (
          <>
            <input className="entrada" style={{ flex: 1, minWidth: 200 }} autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo de la anulación (obligatorio)" />
            <button className="boton" onClick={() => setAnulando(false)}>
              Cancelar
            </button>
            <button
              className="boton peligro lleno"
              disabled={motivo.trim().length < 3}
              onClick={async () => {
                await anularVenta(venta, motivo.trim());
                setAnulando(false);
              }}
            >
              Anular venta
            </button>
          </>
        ) : (
          <>
            {venta.estado === 'pagado' && (
              <button className="boton peligro" onClick={() => setAnulando(true)}>
                <Ban size={17} /> Anular
              </button>
            )}
            <span className="espacio" />
            <button className="boton primario" onClick={() => imprimirVenta(venta)}>
              <Printer size={18} /> Imprimir comprobante
            </button>
          </>
        )
      }
    >
      {venta.estado === 'pagado' && (
        <div style={{ marginBottom: 14 }}>
          <div className="campo-titulo" style={{ marginBottom: 8 }}>
            Estado de preparación
          </div>
          <div className="segmentado">
            {(['preparando', 'listo', 'entregado'] as EstadoPreparacion[]).map((e) => {
              const I = ICONO_PREP[e];
              return (
                <button key={e} className={venta.preparacion === e ? 'activo' : ''} onClick={() => cambiarPreparacion(venta, e)}>
                  <I size={15} /> {NOMBRE_PREPARACION[e]}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {venta.estado === 'anulado' && (
        <div className="banda-aviso" style={{ background: 'var(--rojo-suave)', borderColor: '#f3c2bc', color: 'var(--rojo)' }}>
          <Ban size={18} />
          <span>Venta anulada{venta.motivoAnulacion ? `: ${venta.motivoAnulacion}` : ''}. No suma en los reportes.</span>
        </div>
      )}
      <div className="recibo-pantalla">
        <Recibo venta={venta} ajustes={ajustes} />
      </div>
    </Modal>
  );
}
