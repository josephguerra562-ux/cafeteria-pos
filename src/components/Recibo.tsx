import { createPortal } from 'react-dom';
import { useTienda } from '../lib/store';
import { dinero, fecha, hora, NOMBRE_METODO, NOMBRE_TIPO, numeroComprobante, precioUnitario, r2, totalLinea } from '../lib/calculos';
import { montoPorMetodo, partesDePago } from '../lib/caja';
import type { Ajustes, MetodoPago, TurnoCaja, Venta } from '../lib/tipos';

function Cabecera({ ajustes }: { ajustes: Ajustes }) {
  const n = ajustes.negocio;
  return (
    <div className="centro">
      <h2>{n.nombre}</h2>
      {n.ruc && <div>RUC {n.ruc}</div>}
      {n.direccion && <div>{n.direccion}</div>}
      {n.telefono && <div>Tel. {n.telefono}</div>}
    </div>
  );
}

function Fila({ a, b }: { a: string; b: string }) {
  return (
    <div className="fila">
      <span>{a}</span>
      <span>{b}</span>
    </div>
  );
}

export function Recibo({ venta, ajustes }: { venta: Venta; ajustes: Ajustes }) {
  const ancho = useTienda((s) => s.dispositivo.anchoRecibo);
  const t = venta.totales;
  const partes = partesDePago(venta);
  return (
    <div className={`recibo ancho-${ancho}`}>
      <Cabecera ajustes={ajustes} />
      <div className="sep" />
      <div className="centro">
        <b>COMPROBANTE DE VENTA</b>
        <div>N.º {numeroComprobante(venta.numero, venta.punto)}</div>
      </div>
      {venta.estado === 'anulado' && <div className="anulado">ANULADO</div>}
      <div className="sep" />
      <Fila a="Fecha" b={`${fecha(venta.fecha)} ${hora(venta.fecha)}`} />
      <Fila a="Atendió" b={venta.cajero} />
      <Fila a="Pedido" b={`${NOMBRE_TIPO[venta.tipo]}${venta.mesa ? ` · ${venta.mesa}` : ''}`} />
      <Fila a="Cliente" b={venta.cliente || 'Consumidor final'} />
      {venta.clienteDoc && <Fila a="CI/RUC" b={venta.clienteDoc} />}
      <div className="sep" />
      {venta.lineas.map((l) => {
        const extras = l.mods.filter((m) => !m.defecto || m.grupoId === 'tamano');
        return (
          <div className="item" key={l.uid}>
            <Fila a={`${l.cantidad} x ${l.nombre}`} b={dinero(totalLinea(l))} />
            {(extras.length > 0 || l.cantidad > 1 || l.nota) && (
              <div className="mods">
                {l.cantidad > 1 && <div>c/u {dinero(precioUnitario(l))}</div>}
                {extras.length > 0 && <div>{extras.map((m) => m.nombre + (m.precio ? ` (+${dinero(m.precio)})` : '')).join(', ')}</div>}
                {l.nota && <div>Nota: {l.nota}</div>}
              </div>
            )}
          </div>
        );
      })}
      <div className="sep" />
      {t.descuento > 0 && (
        <>
          <Fila a="Productos" b={dinero(t.bruto)} />
          <Fila a={`Descuento${venta.descuento?.tipo === 'porcentaje' ? ` ${venta.descuento.valor}%` : ''}`} b={`-${dinero(t.descuento)}`} />
        </>
      )}
      <Fila a={`Subtotal ${t.ivaPorcentaje}%`} b={dinero(t.subtotal)} />
      <Fila a={`IVA ${t.ivaPorcentaje}%`} b={dinero(t.iva)} />
      <div className="fila total">
        <span>TOTAL</span>
        <span>{dinero(t.total)}</span>
      </div>
      <div className="sep" />
      {partes.length > 1 ? (
        <>
          <b>Pago mixto</b>
          {partes.map((p, i) => (
            <Fila key={i} a={`${NOMBRE_METODO[p.metodo]}${p.referencia ? ` (${p.referencia})` : ''}`} b={dinero(p.monto)} />
          ))}
        </>
      ) : (
        <Fila a="Forma de pago" b={NOMBRE_METODO[partes[0].metodo]} />
      )}
      {partes.some((p) => p.metodo === 'efectivo') && venta.pago.recibido > 0 && (
        <>
          <Fila a="Efectivo recibido" b={dinero(venta.pago.recibido)} />
          <Fila a="Cambio" b={dinero(venta.pago.cambio)} />
        </>
      )}
      {partes.length === 1 && venta.pago.referencia && <Fila a="Referencia" b={venta.pago.referencia} />}
      {venta.nota && (
        <>
          <div className="sep" />
          <div className="chico">Nota: {venta.nota}</div>
        </>
      )}
      {venta.estado === 'anulado' && venta.motivoAnulacion && <div className="chico">Motivo de anulación: {venta.motivoAnulacion}</div>}
      <div className="sep" />
      {ajustes.negocio.pie && <div className="centro">{ajustes.negocio.pie}</div>}
      <div className="centro chico" style={{ marginTop: 4 }}>
        Documento sin validez tributaria
      </div>
    </div>
  );
}

export interface ResumenCierre {
  pedidos: number;
  anulados: number;
  bruto: number;
  descuentos: number;
  subtotal: number;
  iva: number;
  total: number;
  porMetodo: Record<MetodoPago, { n: number; total: number }>;
  productos: { id: string; nombre: string; cantidad: number; total: number }[];
}

export function resumirVentas(ventas: Venta[]): ResumenCierre {
  const r: ResumenCierre = {
    pedidos: 0,
    anulados: 0,
    bruto: 0,
    descuentos: 0,
    subtotal: 0,
    iva: 0,
    total: 0,
    porMetodo: { efectivo: { n: 0, total: 0 }, tarjeta: { n: 0, total: 0 }, transferencia: { n: 0, total: 0 } },
    productos: [],
  };
  const prods = new Map<string, { id: string; nombre: string; cantidad: number; total: number }>();
  for (const v of ventas) {
    if (v.estado === 'anulado') {
      r.anulados++;
      continue;
    }
    r.pedidos++;
    r.bruto += v.totales.bruto;
    r.descuentos += v.totales.descuento;
    r.subtotal += v.totales.subtotal;
    r.iva += v.totales.iva;
    r.total += v.totales.total;
    const m = montoPorMetodo(v);
    for (const k of Object.keys(m) as MetodoPago[]) {
      if (m[k] > 0) {
        r.porMetodo[k].n++;
        r.porMetodo[k].total += m[k];
      }
    }
    // Reparte el descuento del pedido en proporción a cada línea
    const factor = v.totales.bruto > 0 ? (v.totales.bruto - v.totales.descuento) / v.totales.bruto : 1;
    for (const l of v.lineas) {
      const p = prods.get(l.productoId) ?? { id: l.productoId, nombre: l.nombre, cantidad: 0, total: 0 };
      p.cantidad += l.cantidad;
      p.total += totalLinea(l) * factor;
      prods.set(l.productoId, p);
    }
  }
  for (const k of ['bruto', 'descuentos', 'subtotal', 'iva', 'total'] as const) r[k] = r2(r[k]);
  for (const k of Object.keys(r.porMetodo) as MetodoPago[]) r.porMetodo[k].total = r2(r.porMetodo[k].total);
  r.productos = [...prods.values()].map((p) => ({ ...p, total: r2(p.total) })).sort((a, b) => b.cantidad - a.cantidad || b.total - a.total);
  return r;
}

/** Resumen de ventas por fechas (desde Reportes) */
function ResumenFechas({ ventas, titulo }: { ventas: Venta[]; titulo: string }) {
  const ajustes = useTienda((s) => s.ajustes);
  const dispositivo = useTienda((s) => s.dispositivo);
  const r = resumirVentas(ventas);
  return (
    <div className={`recibo ancho-${dispositivo.anchoRecibo}`}>
      <Cabecera ajustes={ajustes} />
      <div className="centro">
        <b>RESUMEN DE VENTAS</b>
        <div>{titulo}</div>
        <div className="chico">
          Impreso: {fecha(Date.now())} {hora(Date.now())} · {dispositivo.cajeroActual}
        </div>
      </div>
      <div className="sep" />
      <Fila a="Pedidos cobrados" b={String(r.pedidos)} />
      <Fila a="Pedidos anulados" b={String(r.anulados)} />
      <div className="sep" />
      <Fila a="Ventas brutas" b={dinero(r.bruto)} />
      <Fila a="Descuentos" b={`-${dinero(r.descuentos)}`} />
      <Fila a="Subtotal sin IVA" b={dinero(r.subtotal)} />
      <Fila a="IVA cobrado" b={dinero(r.iva)} />
      <div className="fila total">
        <span>TOTAL</span>
        <span>{dinero(r.total)}</span>
      </div>
      <div className="sep" />
      <b>Por forma de pago</b>
      {(Object.keys(r.porMetodo) as MetodoPago[]).map((m) => (
        <Fila key={m} a={`${NOMBRE_METODO[m]} (${r.porMetodo[m].n})`} b={dinero(r.porMetodo[m].total)} />
      ))}
      <div className="sep" />
      <b>Productos vendidos</b>
      {r.productos.map((p) => (
        <Fila key={p.id} a={`${p.cantidad} x ${p.nombre}`} b={dinero(p.total)} />
      ))}
    </div>
  );
}

/** Cierre de un turno de caja (reporte Z) */
export function CierreTurno({ turno, ventas }: { turno: TurnoCaja; ventas: Venta[] }) {
  const ajustes = useTienda((s) => s.ajustes);
  const ancho = useTienda((s) => s.dispositivo.anchoRecibo);
  const c = turno.cierre;
  const res = c?.resumen;
  const propias = ventas.filter((v) => v.turnoId === turno.id);
  const r = resumirVentas(propias);
  return (
    <div className={`recibo ancho-${ancho}`}>
      <Cabecera ajustes={ajustes} />
      <div className="centro">
        <b>CIERRE DE CAJA</b>
        <div>
          Punto {turno.punto} · {turno.nombreDispositivo}
        </div>
      </div>
      <div className="sep" />
      <Fila a="Apertura" b={`${fecha(turno.apertura)} ${hora(turno.apertura)}`} />
      <Fila a="Abrió" b={turno.abiertoPor} />
      {c && <Fila a="Cierre" b={`${fecha(c.fecha)} ${hora(c.fecha)}`} />}
      {c && <Fila a="Cerró" b={c.cerradoPor} />}
      <div className="sep" />
      {res && c && (
        <>
          <Fila a={`Ventas (${res.ventas})`} b={dinero(res.total)} />
          <Fila a="Anuladas" b={String(res.anuladas)} />
          <Fila a="Tarjeta" b={dinero(res.tarjeta)} />
          <Fila a="Transferencia" b={dinero(res.transferencia)} />
          <div className="sep" />
          <b>Efectivo</b>
          <Fila a="Fondo inicial" b={dinero(turno.fondoInicial)} />
          <Fila a="+ Ventas en efectivo" b={dinero(res.efectivo)} />
          <Fila a="+ Ingresos" b={dinero(res.ingresos)} />
          <Fila a="- Retiros" b={dinero(res.retiros)} />
          <div className="fila total">
            <span>ESPERADO</span>
            <span>{dinero(res.esperado)}</span>
          </div>
          <Fila a="Contado" b={dinero(c.contado)} />
          <div className="fila total">
            <span>{c.diferencia === 0 ? 'CUADRA' : c.diferencia > 0 ? 'SOBRANTE' : 'FALTANTE'}</span>
            <span>{dinero(Math.abs(c.diferencia))}</span>
          </div>
        </>
      )}
      {turno.movimientos.length > 0 && (
        <>
          <div className="sep" />
          <b>Ingresos y retiros</b>
          {turno.movimientos.map((m) => (
            <Fila key={m.id} a={`${hora(m.fecha)} ${m.tipo === 'retiro' ? 'Retiro' : 'Ingreso'}: ${m.motivo || '—'}`} b={`${m.tipo === 'retiro' ? '-' : '+'}${dinero(m.monto)}`} />
          ))}
        </>
      )}
      {r.productos.length > 0 && (
        <>
          <div className="sep" />
          <b>Productos vendidos</b>
          {r.productos.map((p) => (
            <Fila key={p.id} a={`${p.cantidad} x ${p.nombre}`} b={dinero(p.total)} />
          ))}
        </>
      )}
      {c?.nota && (
        <>
          <div className="sep" />
          <div className="chico">Nota: {c.nota}</div>
        </>
      )}
      <div className="fila" style={{ marginTop: 22 }}>
        <span>Firma: ____________________</span>
      </div>
    </div>
  );
}

/** Lo que se imprime (oculto en pantalla) */
export function ZonaImpresion() {
  const imp = useTienda((s) => s.impresion);
  const ajustes = useTienda((s) => s.ajustes);
  const destino = document.getElementById('zona-impresion');
  if (!destino || !imp) return null;
  return createPortal(
    <>
      {imp.tipo === 'venta' && <Recibo venta={imp.venta} ajustes={ajustes} />}
      {imp.tipo === 'resumen' && <ResumenFechas ventas={imp.ventas} titulo={imp.titulo} />}
      {imp.tipo === 'turno' && <CierreTurno turno={imp.turno} ventas={imp.ventas} />}
    </>,
    destino,
  );
}
