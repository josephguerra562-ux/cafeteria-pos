import { createPortal } from 'react-dom';
import { useTienda } from '../lib/store';
import { dinero, fecha, hora, NOMBRE_METODO, NOMBRE_TIPO, numeroComprobante, precioUnitario, r2, totalLinea } from '../lib/calculos';
import type { Ajustes, MetodoPago, Venta } from '../lib/tipos';

export function Recibo({ venta, ajustes }: { venta: Venta; ajustes: Ajustes }) {
  const n = ajustes.negocio;
  const t = venta.totales;
  return (
    <div className={`recibo ancho-${ajustes.anchoRecibo}`}>
      <div className="centro">
        <h2>{n.nombre}</h2>
        {n.ruc && <div>RUC {n.ruc}</div>}
        {n.direccion && <div>{n.direccion}</div>}
        {n.telefono && <div>Tel. {n.telefono}</div>}
      </div>
      <div className="sep" />
      <div className="centro">
        <b>COMPROBANTE DE VENTA</b>
        <div>N.º {numeroComprobante(venta.numero)}</div>
      </div>
      {venta.estado === 'anulado' && <div className="anulado">ANULADO</div>}
      <div className="sep" />
      <div className="fila">
        <span>Fecha</span>
        <span>
          {fecha(venta.fecha)} {hora(venta.fecha)}
        </span>
      </div>
      <div className="fila">
        <span>Atendió</span>
        <span>{venta.cajero}</span>
      </div>
      <div className="fila">
        <span>Pedido</span>
        <span>
          {NOMBRE_TIPO[venta.tipo]}
          {venta.mesa ? ` · ${venta.mesa}` : ''}
        </span>
      </div>
      <div className="fila">
        <span>Cliente</span>
        <span>{venta.cliente || 'Consumidor final'}</span>
      </div>
      {venta.clienteDoc && (
        <div className="fila">
          <span>CI/RUC</span>
          <span>{venta.clienteDoc}</span>
        </div>
      )}
      <div className="sep" />
      {venta.lineas.map((l) => {
        const extras = l.mods.filter((m) => !m.defecto || m.grupoId === 'tamano');
        return (
          <div className="item" key={l.uid}>
            <div className="fila">
              <span>
                {l.cantidad} x {l.nombre}
              </span>
              <span>{dinero(totalLinea(l))}</span>
            </div>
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
          <div className="fila">
            <span>Productos</span>
            <span>{dinero(t.bruto)}</span>
          </div>
          <div className="fila">
            <span>Descuento{venta.descuento?.tipo === 'porcentaje' ? ` ${venta.descuento.valor}%` : ''}</span>
            <span>-{dinero(t.descuento)}</span>
          </div>
        </>
      )}
      <div className="fila">
        <span>Subtotal {t.ivaPorcentaje}%</span>
        <span>{dinero(t.subtotal)}</span>
      </div>
      <div className="fila">
        <span>IVA {t.ivaPorcentaje}%</span>
        <span>{dinero(t.iva)}</span>
      </div>
      <div className="fila total">
        <span>TOTAL</span>
        <span>{dinero(t.total)}</span>
      </div>
      <div className="sep" />
      <div className="fila">
        <span>Forma de pago</span>
        <span>{NOMBRE_METODO[venta.pago.metodo]}</span>
      </div>
      {venta.pago.metodo === 'efectivo' && (
        <>
          <div className="fila">
            <span>Recibido</span>
            <span>{dinero(venta.pago.recibido)}</span>
          </div>
          <div className="fila">
            <span>Cambio</span>
            <span>{dinero(venta.pago.cambio)}</span>
          </div>
        </>
      )}
      {venta.pago.referencia && (
        <div className="fila">
          <span>Referencia</span>
          <span>{venta.pago.referencia}</span>
        </div>
      )}
      {venta.nota && (
        <>
          <div className="sep" />
          <div className="chico">Nota: {venta.nota}</div>
        </>
      )}
      {venta.estado === 'anulado' && venta.motivoAnulacion && <div className="chico">Motivo de anulación: {venta.motivoAnulacion}</div>}
      <div className="sep" />
      {n.pie && <div className="centro">{n.pie}</div>}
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
  productos: { nombre: string; cantidad: number; total: number }[];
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
  const prods = new Map<string, { nombre: string; cantidad: number; total: number }>();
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
    r.porMetodo[v.pago.metodo].n++;
    r.porMetodo[v.pago.metodo].total += v.totales.total;
    // Reparte el descuento del pedido en proporción a cada línea
    const factor = v.totales.bruto > 0 ? (v.totales.bruto - v.totales.descuento) / v.totales.bruto : 1;
    for (const l of v.lineas) {
      const p = prods.get(l.productoId) ?? { nombre: l.nombre, cantidad: 0, total: 0 };
      p.cantidad += l.cantidad;
      p.total += totalLinea(l) * factor;
      prods.set(l.productoId, p);
    }
  }
  for (const k of ['bruto', 'descuentos', 'subtotal', 'iva', 'total'] as const) r[k] = r2(r[k]);
  r.productos = [...prods.values()].map((p) => ({ ...p, total: r2(p.total) })).sort((a, b) => b.cantidad - a.cantidad || b.total - a.total);
  return r;
}

function Cierre({ desde, hasta, titulo }: { desde: number; hasta: number; titulo: string }) {
  const ventas = useTienda((s) => s.ventas);
  const ajustes = useTienda((s) => s.ajustes);
  const lista = ventas.filter((v) => v.fecha >= desde && v.fecha < hasta);
  const r = resumirVentas(lista);
  const n = ajustes.negocio;
  return (
    <div className={`recibo ancho-${ajustes.anchoRecibo}`}>
      <div className="centro">
        <h2>{n.nombre}</h2>
        <b>CIERRE DE CAJA</b>
        <div>{titulo}</div>
        <div className="chico">
          Impreso: {fecha(Date.now())} {hora(Date.now())} · {ajustes.cajeroActual}
        </div>
      </div>
      <div className="sep" />
      <div className="fila">
        <span>Pedidos cobrados</span>
        <span>{r.pedidos}</span>
      </div>
      <div className="fila">
        <span>Pedidos anulados</span>
        <span>{r.anulados}</span>
      </div>
      <div className="sep" />
      <div className="fila">
        <span>Ventas brutas</span>
        <span>{dinero(r.bruto)}</span>
      </div>
      <div className="fila">
        <span>Descuentos</span>
        <span>-{dinero(r.descuentos)}</span>
      </div>
      <div className="fila">
        <span>Subtotal sin IVA</span>
        <span>{dinero(r.subtotal)}</span>
      </div>
      <div className="fila">
        <span>IVA cobrado</span>
        <span>{dinero(r.iva)}</span>
      </div>
      <div className="fila total">
        <span>TOTAL</span>
        <span>{dinero(r.total)}</span>
      </div>
      <div className="sep" />
      <b>Por forma de pago</b>
      {(Object.keys(r.porMetodo) as MetodoPago[]).map((m) => (
        <div className="fila" key={m}>
          <span>
            {NOMBRE_METODO[m]} ({r.porMetodo[m].n})
          </span>
          <span>{dinero(r.porMetodo[m].total)}</span>
        </div>
      ))}
      <div className="sep" />
      <b>Productos vendidos</b>
      {r.productos.map((p) => (
        <div className="fila" key={p.nombre}>
          <span>
            {p.cantidad} x {p.nombre}
          </span>
          <span>{dinero(p.total)}</span>
        </div>
      ))}
      <div className="sep" />
      <div className="fila" style={{ marginTop: 18 }}>
        <span>Efectivo contado: ____________</span>
      </div>
      <div className="fila" style={{ marginTop: 18 }}>
        <span>Firma: ____________________</span>
      </div>
    </div>
  );
}

/** Lo que se imprime (oculto en pantalla) */
export function ZonaImpresion() {
  const venta = useTienda((s) => s.ventaParaImprimir);
  const cierre = useTienda((s) => s.cierreParaImprimir);
  const ajustes = useTienda((s) => s.ajustes);
  const destino = document.getElementById('zona-impresion');
  if (!destino) return null;
  return createPortal(
    <>
      {venta && <Recibo venta={venta} ajustes={ajustes} />}
      {cierre && <Cierre {...cierre} />}
    </>,
    destino,
  );
}
