import { useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, Check, ChevronDown, CreditCard, Delete, Landmark, Printer, Plus } from 'lucide-react';
import { useTienda } from '../lib/store';
import { calcularTotales, contarUnidades, dinero, leerNumero, NOMBRE_TIPO, numeroComprobante, r2, totalLinea, cuantos } from '../lib/calculos';
import type { MetodoPago, Venta } from '../lib/tipos';
import { Modal } from './comunes';

const METODOS: { id: MetodoPago; nombre: string; icono: typeof Banknote }[] = [
  { id: 'efectivo', nombre: 'Efectivo', icono: Banknote },
  { id: 'tarjeta', nombre: 'Tarjeta', icono: CreditCard },
  { id: 'transferencia', nombre: 'Transferencia', icono: Landmark },
];

export function ModalCobro({ onCerrar, onTerminado }: { onCerrar: () => void; onTerminado: () => void }) {
  const pedido = useTienda((s) => s.pedido);
  const ajustes = useTienda((s) => s.ajustes);
  const cobrar = useTienda((s) => s.cobrar);
  const imprimirVenta = useTienda((s) => s.imprimirVenta);
  const [venta, setVenta] = useState<Venta | null>(null);

  const totales = useMemo(() => calcularTotales(pedido, ajustes), [pedido, ajustes]);
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo');
  const [recibidoTxt, setRecibidoTxt] = useState('');
  const [referencia, setReferencia] = useState('');
  const [cliente, setCliente] = useState({ nombre: pedido.cliente, doc: '', email: '' });

  const recibido = metodo === 'efectivo' ? (recibidoTxt ? leerNumero(recibidoTxt) : totales.total) : totales.total;
  const cambio = r2(recibido - totales.total);
  const puede = metodo !== 'efectivo' || cambio >= 0;

  const billetes = useMemo(() => {
    const t = totales.total;
    const c = [Math.ceil(t), Math.ceil(t / 5) * 5, Math.ceil(t / 10) * 10, 20, 50, 100].filter((x) => x > t);
    return [...new Set(c)].slice(0, 4);
  }, [totales.total]);

  const tecla = (k: string) => {
    setRecibidoTxt((v) => {
      if (k === '⌫') return v.slice(0, -1);
      if (k === ',') return v.includes(',') ? v : (v || '0') + ',';
      const [, dec] = v.split(',');
      if (dec !== undefined && dec.length >= 2) return v;
      if (v === '0') return k;
      return (v + k).slice(0, 8);
    });
  };

  useEffect(() => {
    if (metodo !== 'efectivo' || venta) return;
    const fn = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      if (/^[0-9]$/.test(e.key)) tecla(e.key);
      else if (e.key === ',' || e.key === '.') tecla(',');
      else if (e.key === 'Backspace') tecla('⌫');
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [metodo, venta]);

  // Evita cobrar dos veces si se toca el botón muy rápido
  const yaCobrado = useRef(false);
  const confirmar = () => {
    if (!puede || yaCobrado.current) return;
    const v = cobrar({ metodo, recibido, cambio: metodo === 'efectivo' ? cambio : 0, referencia: referencia.trim() }, cliente);
    if (!v) return;
    yaCobrado.current = true;
    setVenta(v);
    if (ajustes.imprimirAlCobrar) imprimirVenta(v);
  };

  if (venta) {
    return (
      <Modal
        titulo="Venta registrada"
        tamano="chico"
        onCerrar={onTerminado}
        pie={
          <>
            <button className="boton" onClick={() => imprimirVenta(venta)}>
              <Printer size={18} /> Imprimir
            </button>
            <span className="espacio" />
            <button className="boton primario" onClick={onTerminado} autoFocus>
              <Plus size={18} /> Nueva venta
            </button>
          </>
        }
      >
        <div className="exito">
          <div className="sello">
            <Check size={44} strokeWidth={3} />
          </div>
          <h3>¡Pago recibido!</h3>
          <p className="tabular">
            Comprobante #{numeroComprobante(venta.numero)} · {dinero(venta.totales.total)}
          </p>
          {venta.pago.metodo === 'efectivo' && (
            <div className="vuelto">
              <span>Entregar de cambio</span>
              <b className="tabular">{dinero(venta.pago.cambio)}</b>
            </div>
          )}
          <p style={{ marginTop: 14, fontSize: 13 }}>El pedido pasó a la lista de Pedidos como “Preparando”.</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      titulo="Cobrar pedido"
      tamano="ancho"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="boton" onClick={onCerrar}>
            Volver
          </button>
          <span className="espacio" />
          <button className="boton primario" style={{ minWidth: 240, minHeight: 54, fontSize: 16 }} disabled={!puede} onClick={confirmar}>
            <Check size={20} /> Confirmar pago · <span className="tabular">{dinero(totales.total)}</span>
          </button>
        </>
      }
    >
      <div className="cobro">
        <div className="cobro-resumen">
          <div className="cobro-total">
            <small>Total a cobrar</small>
            <b className="tabular">{dinero(totales.total)}</b>
            <small>
              {cuantos(contarUnidades(pedido.lineas), 'producto')} · {NOMBRE_TIPO[pedido.tipo]}
              {pedido.mesa ? ` · ${pedido.mesa}` : ''}
            </small>
          </div>
          <div className="mini-lineas tabular">
            {pedido.lineas.map((l) => (
              <div key={l.uid}>
                <span>
                  {l.cantidad}× {l.nombre}
                </span>
                <span>{dinero(totalLinea(l))}</span>
              </div>
            ))}
          </div>
          <div className="totales tabular" style={{ marginBottom: 0, borderTop: '1px dashed var(--borde-fuerte)', paddingTop: 10 }}>
            {totales.descuento > 0 && (
              <div className="fila descuento">
                <span>Descuento</span>
                <b>−{dinero(totales.descuento)}</b>
              </div>
            )}
            <div className="fila">
              <span>Subtotal sin IVA</span>
              <b>{dinero(totales.subtotal)}</b>
            </div>
            <div className="fila">
              <span>IVA {totales.ivaPorcentaje}%</span>
              <b>{dinero(totales.iva)}</b>
            </div>
          </div>
        </div>

        <div>
          <div className="metodos" role="radiogroup" aria-label="Forma de pago">
            {METODOS.map((m) => (
              <button key={m.id} role="radio" aria-checked={metodo === m.id} className={`metodo ${metodo === m.id ? 'activo' : ''}`} onClick={() => setMetodo(m.id)}>
                <m.icono size={24} />
                {m.nombre}
              </button>
            ))}
          </div>

          {metodo === 'efectivo' ? (
            <>
              <div className="recibido">
                <span>Recibido</span>
                <b className="tabular">{recibidoTxt ? `$${recibidoTxt}` : dinero(totales.total)}</b>
              </div>
              <div className="rapidos">
                <button onClick={() => setRecibidoTxt('')}>Exacto</button>
                {billetes.map((b) => (
                  <button key={b} onClick={() => setRecibidoTxt(String(b))}>
                    ${b}
                  </button>
                ))}
              </div>
              <div className="teclado">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map((k) => (
                  <button key={k} onClick={() => tecla(k)} aria-label={k === '⌫' ? 'Borrar' : k}>
                    {k === '⌫' ? <Delete size={22} /> : k}
                  </button>
                ))}
              </div>
              <div className={`cambio ${cambio < 0 ? 'falta' : ''}`}>
                <span>{cambio < 0 ? 'Falta' : 'Cambio'}</span>
                <b className="tabular">{dinero(Math.abs(cambio))}</b>
              </div>
            </>
          ) : (
            <>
              <label className="campo">
                <span>{metodo === 'tarjeta' ? 'N.º de voucher / lote (opcional)' : 'N.º de comprobante de transferencia (opcional)'}</span>
                <input className="entrada" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Ej. 004512" />
              </label>
              <p className="ayuda">
                {metodo === 'tarjeta'
                  ? 'Pasa la tarjeta en el datáfono por el total y confirma aquí cuando salga aprobado.'
                  : 'Verifica que la transferencia llegó a la cuenta del negocio antes de confirmar.'}
              </p>
            </>
          )}

          <details className="detalles-cliente">
            <summary>
              Datos del cliente para el comprobante
              <ChevronDown size={18} />
            </summary>
            <div className="campos">
              <label className="campo">
                <span>Nombre</span>
                <input className="entrada" value={cliente.nombre} onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })} placeholder="Consumidor final" />
              </label>
              <div className="fila-campos">
                <label className="campo">
                  <span>Cédula / RUC</span>
                  <input className="entrada" inputMode="numeric" value={cliente.doc} onChange={(e) => setCliente({ ...cliente, doc: e.target.value })} placeholder="9999999999" />
                </label>
                <label className="campo">
                  <span>Correo</span>
                  <input className="entrada" type="email" value={cliente.email} onChange={(e) => setCliente({ ...cliente, email: e.target.value })} placeholder="opcional" />
                </label>
              </div>
            </div>
          </details>
        </div>
      </div>
    </Modal>
  );
}
