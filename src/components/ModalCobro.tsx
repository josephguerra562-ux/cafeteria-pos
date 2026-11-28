import { useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, Check, ChevronDown, CreditCard, Delete, Landmark, Plus, Printer, Shuffle } from 'lucide-react';
import { useTienda } from '../lib/store';
import { calcularTotales, contarUnidades, cuantos, dinero, leerNumero, NOMBRE_TIPO, numeroComprobante, r2, totalLinea } from '../lib/calculos';
import type { MetodoPago, ParteDePago, Venta } from '../lib/tipos';
import { Modal } from './comunes';

type Forma = MetodoPago | 'mixto';

const FORMAS: { id: Forma; nombre: string; icono: typeof Banknote }[] = [
  { id: 'efectivo', nombre: 'Efectivo', icono: Banknote },
  { id: 'tarjeta', nombre: 'Tarjeta', icono: CreditCard },
  { id: 'transferencia', nombre: 'Transferencia', icono: Landmark },
  { id: 'mixto', nombre: 'Mixto', icono: Shuffle },
];

const METODOS: MetodoPago[] = ['efectivo', 'tarjeta', 'transferencia'];

export function ModalCobro({ onCerrar, onTerminado }: { onCerrar: () => void; onTerminado: () => void }) {
  const pedido = useTienda((s) => s.pedido);
  const ajustes = useTienda((s) => s.ajustes);
  const imprimirAlCobrar = useTienda((s) => s.dispositivo.imprimirAlCobrar);
  const cobrar = useTienda((s) => s.cobrar);
  const imprimirVenta = useTienda((s) => s.imprimirVenta);
  const [venta, setVenta] = useState<Venta | null>(null);

  const totales = useMemo(() => calcularTotales(pedido, ajustes), [pedido, ajustes]);
  const total = totales.total;
  const [forma, setForma] = useState<Forma>('efectivo');
  const [recibidoTxt, setRecibidoTxt] = useState('');
  const [referencia, setReferencia] = useState('');
  const [cliente, setCliente] = useState({ nombre: pedido.cliente, doc: '', email: '' });
  // Pago mixto: lo que se paga con cada forma
  const [montos, setMontos] = useState<Record<MetodoPago, string>>({ efectivo: '', tarjeta: '', transferencia: '' });
  const [refs, setRefs] = useState<Record<MetodoPago, string>>({ efectivo: '', tarjeta: '', transferencia: '' });

  // ── Un solo medio ──
  const recibido = forma === 'efectivo' ? (recibidoTxt ? leerNumero(recibidoTxt) : total) : total;
  const cambioSimple = r2(recibido - total);

  // ── Mixto ──
  const valores = { efectivo: leerNumero(montos.efectivo), tarjeta: leerNumero(montos.tarjeta), transferencia: leerNumero(montos.transferencia) };
  const asignado = r2(valores.efectivo + valores.tarjeta + valores.transferencia);
  const exceso = r2(asignado - total);
  const falta = r2(Math.max(0, total - asignado));
  // Si se entregó de más, la diferencia es cambio y solo puede salir del efectivo
  const cambioMixto = exceso > 0 ? exceso : 0;
  const sobraSinEfectivo = cambioMixto > valores.efectivo + 0.004;
  const mixtoValido = asignado > 0 && falta <= 0.004 && !sobraSinEfectivo;

  const puede = forma === 'mixto' ? mixtoValido : forma !== 'efectivo' || cambioSimple >= 0;

  const billetes = useMemo(() => {
    const c = [Math.ceil(total), Math.ceil(total / 5) * 5, Math.ceil(total / 10) * 10, 20, 50, 100].filter((x) => x > total);
    return [...new Set(c)].slice(0, 4);
  }, [total]);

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
    if (forma !== 'efectivo' || venta) return;
    const fn = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      if (/^[0-9]$/.test(e.key)) tecla(e.key);
      else if (e.key === ',' || e.key === '.') tecla(',');
      else if (e.key === 'Backspace') tecla('⌫');
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [forma, venta]);

  const completarCon = (m: MetodoPago) => {
    const otros = METODOS.filter((x) => x !== m).reduce((s, x) => s + valores[x], 0);
    const resto = r2(Math.max(0, total - otros));
    setMontos((v) => ({ ...v, [m]: resto ? String(resto).replace('.', ',') : '' }));
  };

  // Evita cobrar dos veces si se toca el botón muy rápido
  const yaCobrado = useRef(false);
  const confirmar = () => {
    if (!puede || yaCobrado.current) return;
    let v: Venta | null;
    if (forma === 'mixto') {
      const partes: ParteDePago[] = [];
      for (const m of METODOS) {
        let monto = valores[m];
        if (m === 'efectivo') monto = r2(monto - cambioMixto);
        if (monto > 0) partes.push({ metodo: m, monto, referencia: refs[m].trim() });
      }
      const unica = partes.length === 1 ? partes[0].metodo : 'mixto';
      v = cobrar({ metodo: unica, recibido: valores.efectivo, cambio: cambioMixto, referencia: '', partes }, cliente);
    } else {
      v = cobrar(
        {
          metodo: forma,
          recibido: forma === 'efectivo' ? recibido : 0,
          cambio: forma === 'efectivo' ? cambioSimple : 0,
          referencia: referencia.trim(),
          partes: [{ metodo: forma, monto: total, referencia: referencia.trim() }],
        },
        cliente,
      );
    }
    if (!v) return;
    yaCobrado.current = true;
    setVenta(v);
    if (imprimirAlCobrar) imprimirVenta(v);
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
            Comprobante #{numeroComprobante(venta.numero, venta.punto)} · {dinero(venta.totales.total)}
          </p>
          {venta.pago.cambio > 0 && (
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
            <Check size={20} /> Confirmar pago · <span className="tabular">{dinero(total)}</span>
          </button>
        </>
      }
    >
      <div className="cobro">
        <div className="cobro-resumen">
          <div className="cobro-total">
            <small>Total a cobrar</small>
            <b className="tabular">{dinero(total)}</b>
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
          <div className="metodos metodos-4" role="radiogroup" aria-label="Forma de pago">
            {FORMAS.map((m) => (
              <button key={m.id} role="radio" aria-checked={forma === m.id} className={`metodo ${forma === m.id ? 'activo' : ''}`} onClick={() => setForma(m.id)}>
                <m.icono size={24} />
                {m.nombre}
              </button>
            ))}
          </div>

          {forma === 'efectivo' && (
            <>
              <div className="recibido">
                <span>Recibido</span>
                <b className="tabular">{recibidoTxt ? `$${recibidoTxt}` : dinero(total)}</b>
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
              <div className={`cambio ${cambioSimple < 0 ? 'falta' : ''}`}>
                <span>{cambioSimple < 0 ? 'Falta' : 'Cambio'}</span>
                <b className="tabular">{dinero(Math.abs(cambioSimple))}</b>
              </div>
            </>
          )}

          {(forma === 'tarjeta' || forma === 'transferencia') && (
            <>
              <label className="campo">
                <span>{forma === 'tarjeta' ? 'N.º de voucher / lote (opcional)' : 'N.º de comprobante de transferencia (opcional)'}</span>
                <input className="entrada" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Ej. 004512" />
              </label>
              <p className="ayuda">
                {forma === 'tarjeta' ? 'Pasa la tarjeta en el datáfono por el total y confirma aquí cuando salga aprobado.' : 'Verifica que la transferencia llegó a la cuenta del negocio antes de confirmar.'}
              </p>
            </>
          )}

          {forma === 'mixto' && (
            <>
              <p className="ayuda" style={{ marginTop: 0 }}>
                Escribe cuánto paga con cada forma. Si en efectivo entrega de más, la app calcula el cambio.
              </p>
              <div className="partes-mixto">
                {METODOS.map((m) => {
                  const f = FORMAS.find((x) => x.id === m)!;
                  return (
                    <div key={m} className="parte">
                      <span className="nombre">
                        <f.icono size={18} /> {f.nombre}
                      </span>
                      <input className="entrada tabular" inputMode="decimal" placeholder="0,00" value={montos[m]} onChange={(e) => setMontos((v) => ({ ...v, [m]: e.target.value }))} aria-label={`Monto en ${f.nombre}`} />
                      <button className="boton chico suave" onClick={() => completarCon(m)}>
                        Resto
                      </button>
                      {m !== 'efectivo' && valores[m] > 0 && (
                        <input className="entrada referencia" value={refs[m]} onChange={(e) => setRefs((v) => ({ ...v, [m]: e.target.value }))} placeholder={m === 'tarjeta' ? 'Voucher (opcional)' : 'N.º de transferencia (opcional)'} />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className={`cambio ${falta > 0 || sobraSinEfectivo ? 'falta' : ''}`}>
                <span>{falta > 0 ? 'Falta asignar' : sobraSinEfectivo ? 'Sobra (solo el efectivo da cambio)' : cambioMixto > 0 ? 'Cambio en efectivo' : 'Completo'}</span>
                <b className="tabular">{dinero(falta > 0 ? falta : cambioMixto)}</b>
              </div>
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
