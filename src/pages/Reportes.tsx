import { useMemo, useState, type ReactNode } from 'react';
import { Download, PackageOpen, Printer, Receipt, ShoppingBasket, TicketPercent, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useTienda } from '../lib/store';
import { useVentasRango } from '../lib/ventas';
import { descargarArchivo, dinero, fecha, hora, inicioDelDia, NOMBRE_METODO, NOMBRE_TIPO, numeroComprobante, r2, totalLinea } from '../lib/calculos';
import type { MetodoPago, TipoPedido } from '../lib/tipos';
import { resumirVentas } from '../components/Recibo';
import { partesDePago } from '../lib/caja';
import { ImagenProducto } from '../components/Ilustracion';
import { AvisoDemo } from './Pedidos';

type Rango = 'hoy' | 'ayer' | '7d' | 'mes' | 'otro';
const DIA = 86_400_000;

function aFechaInput(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function desdeFechaInput(s: string) {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d).getTime();
}

export function Reportes() {
  const productos = useTienda((s) => s.productos);
  const categorias = useTienda((s) => s.categorias);
  const imprimir = useTienda((s) => s.imprimir);
  const insumos = useTienda((s) => s.insumos);
  const [rango, setRango] = useState<Rango>('hoy');
  const [otroDesde, setOtroDesde] = useState(aFechaInput(Date.now() - 6 * DIA));
  const [otroHasta, setOtroHasta] = useState(aFechaInput(Date.now()));

  const { desde, hasta, titulo, dias } = useMemo(() => {
    const hoy = inicioDelDia();
    const manana = hoy + DIA;
    switch (rango) {
      case 'hoy':
        return { desde: hoy, hasta: manana, titulo: `Hoy, ${fecha(hoy)}`, dias: 1 };
      case 'ayer':
        return { desde: hoy - DIA, hasta: hoy, titulo: `Ayer, ${fecha(hoy - DIA)}`, dias: 1 };
      case '7d':
        return { desde: hoy - 6 * DIA, hasta: manana, titulo: `Últimos 7 días (${fecha(hoy - 6 * DIA)} – ${fecha(hoy)})`, dias: 7 };
      case 'mes': {
        const d = new Date(hoy);
        const ini = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
        return { desde: ini, hasta: manana, titulo: `Este mes (${fecha(ini)} – ${fecha(hoy)})`, dias: Math.round((manana - ini) / DIA) };
      }
      default: {
        const a = desdeFechaInput(otroDesde);
        const b = desdeFechaInput(otroHasta) + DIA;
        const [x, y] = a <= b ? [a, b] : [b - DIA, a + DIA];
        return { desde: x, hasta: y, titulo: `Del ${fecha(x)} al ${fecha(y - DIA)}`, dias: Math.max(1, Math.round((y - x) / DIA)) };
      }
    }
  }, [rango, otroDesde, otroHasta]);

  const { ventas: lista, cargando } = useVentasRango(desde, hasta);
  const { ventas: anterior } = useVentasRango(desde - (hasta - desde), desde);
  const r = useMemo(() => resumirVentas(lista), [lista]);
  const rAnt = useMemo(() => resumirVentas(anterior), [anterior]);
  const pagadas = lista.filter((v) => v.estado === 'pagado');
  const ticket = r.pedidos ? r2(r.total / r.pedidos) : 0;

  const porHora = useMemo(() => {
    const total = new Array<number>(24).fill(0);
    const n = new Array<number>(24).fill(0);
    let desdeH = 6;
    let hastaH = 21;
    for (const v of pagadas) {
      const h = new Date(v.fecha).getHours();
      total[h] += v.totales.total;
      n[h]++;
      if (h < desdeH) desdeH = h;
      if (h > hastaH) hastaH = h;
    }
    // Se muestra de 6:00 a 21:59, o más si hubo ventas fuera de ese horario
    const out: { etiqueta: string; valor: number; detalle: string }[] = [];
    for (let h = desdeH; h <= hastaH; h++) out.push({ etiqueta: `${h}h`, valor: r2(total[h]), detalle: `${h}:00 – ${h}:59 · ${n[h]} pedidos · ${dinero(total[h])}` });
    return out;
  }, [pagadas]);

  const porDia = useMemo(() => {
    if (dias <= 1) return [];
    // Una sola pasada por las ventas (rápido aunque el rango sea de un año)
    const cubetas = new Map<number, { n: number; total: number }>();
    for (const v of pagadas) {
      const dia = inicioDelDia(v.fecha);
      const c = cubetas.get(dia) ?? { n: 0, total: 0 };
      c.n++;
      c.total += v.totales.total;
      cubetas.set(dia, c);
    }
    const out: { etiqueta: string; valor: number; detalle: string }[] = [];
    for (let t = desde; t < hasta; t = inicioDelDia(t + DIA + 3_600_000)) {
      const c = cubetas.get(t) ?? { n: 0, total: 0 };
      const d = new Date(t);
      out.push({
        etiqueta: dias <= 7 ? d.toLocaleDateString('es-EC', { weekday: 'short' }).replace('.', '') : String(d.getDate()),
        valor: r2(c.total),
        detalle: `${d.toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'short' })} · ${c.n} pedidos · ${dinero(c.total)}`,
      });
    }
    return out;
  }, [pagadas, desde, hasta, dias]);

  // Costo de los insumos gastados (según las recetas) y margen bruto
  const costos = useMemo(() => {
    const costo = new Map(insumos.map((i) => [i.id, i.costo]));
    let gastado = 0;
    let base = 0;
    let n = 0;
    for (const v of pagadas) {
      if (!v.consumo?.length) continue;
      n++;
      base += v.totales.subtotal;
      for (const c of v.consumo) gastado += c.cantidad * (costo.get(c.insumoId) ?? 0);
    }
    return { n, costo: r2(gastado), margen: base > 0 ? Math.round(((base - gastado) / base) * 100) : 0 };
  }, [pagadas, insumos]);

  const porEquipo = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of pagadas) m.set(v.punto ?? '001', (m.get(v.punto ?? '001') ?? 0) + v.totales.total);
    return [...m.entries()].sort().map(([punto, valor]) => ({ nombre: `Punto ${punto}`, valor: r2(valor) }));
  }, [pagadas]);

  const porTipo = useMemo(() => {
    const m: Record<TipoPedido, number> = { local: 0, llevar: 0, domicilio: 0 };
    for (const v of pagadas) m[v.tipo] += v.totales.total;
    return (Object.keys(m) as TipoPedido[]).map((k) => ({ nombre: NOMBRE_TIPO[k], valor: r2(m[k]) }));
  }, [pagadas]);

  const porCategoria = useMemo(() => {
    const catDe = new Map(productos.map((p) => [p.id, p.categoriaId]));
    const nombre = new Map(categorias.map((c) => [c.id, c.nombre]));
    const m = new Map<string, number>();
    for (const v of pagadas) {
      const factor = v.totales.bruto > 0 ? (v.totales.bruto - v.totales.descuento) / v.totales.bruto : 1;
      for (const l of v.lineas) {
        const c = nombre.get(catDe.get(l.productoId) ?? '') ?? 'Otros';
        m.set(c, (m.get(c) ?? 0) + totalLinea(l) * factor);
      }
    }
    return [...m.entries()].map(([nombre, valor]) => ({ nombre, valor: r2(valor) })).sort((a, b) => b.valor - a.valor);
  }, [pagadas, productos, categorias]);

  const top = useMemo(() => {
    const porId = new Map(productos.map((p) => [p.id, p]));
    return r.productos.slice(0, 8).map((x) => ({ ...x, producto: porId.get(x.id) }));
  }, [r, productos]);

  const exportar = () => {
    const filas = [['Número', 'Fecha', 'Hora', 'Estado', 'Cajero', 'Tipo', 'Mesa/Detalle', 'Cliente', 'CI/RUC', 'Productos', 'Forma de pago', 'Bruto', 'Descuento', 'Subtotal sin IVA', 'IVA', 'Total']];
    for (const v of [...lista].sort((a, b) => a.fecha - b.fecha)) {
      filas.push([
        numeroComprobante(v.numero, v.punto),
        fecha(v.fecha),
        hora(v.fecha),
        v.estado === 'anulado' ? 'Anulado' : 'Pagado',
        v.cajero,
        NOMBRE_TIPO[v.tipo],
        v.mesa,
        v.cliente,
        v.clienteDoc,
        v.lineas.map((l) => `${l.cantidad}x ${l.nombre}`).join(' | '),
        partesDePago(v).length > 1 ? partesDePago(v).map((p) => `${NOMBRE_METODO[p.metodo]} ${p.monto.toFixed(2).replace('.', ',')}`).join(' + ') : NOMBRE_METODO[partesDePago(v)[0].metodo],
        ...[v.totales.bruto, v.totales.descuento, v.totales.subtotal, v.totales.iva, v.totales.total].map((n) => n.toFixed(2).replace('.', ',')),
      ]);
    }
    const csv = filas.map((f) => f.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    descargarArchivo(`ventas_${aFechaInput(desde)}_${aFechaInput(hasta - DIA)}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
  };

  return (
    <div className="pagina">
      <div className="pagina-cabecera">
        <h1>
          Reportes
          <small>{titulo}</small>
        </h1>
        <button className="boton" onClick={exportar} disabled={lista.length === 0}>
          <Download size={18} /> Exportar a Excel (CSV)
        </button>
        <button className="boton primario" onClick={() => imprimir({ tipo: 'resumen', ventas: lista, titulo })} disabled={cargando}>
          <Printer size={18} /> Imprimir resumen
        </button>
      </div>

      <div className="barra-filtros">
        <div className="pildoras">
          {(
            [
              ['hoy', 'Hoy'],
              ['ayer', 'Ayer'],
              ['7d', 'Últimos 7 días'],
              ['mes', 'Este mes'],
              ['otro', 'Elegir fechas'],
            ] as [Rango, string][]
          ).map(([id, n]) => (
            <button key={id} className={`pildora ${rango === id ? 'activa' : ''}`} onClick={() => setRango(id)}>
              {n}
            </button>
          ))}
        </div>
        {rango === 'otro' && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="date" className="entrada" style={{ width: 'auto' }} value={otroDesde} onChange={(e) => e.target.value && setOtroDesde(e.target.value)} aria-label="Desde" />
            <span>a</span>
            <input type="date" className="entrada" style={{ width: 'auto' }} value={otroHasta} onChange={(e) => e.target.value && setOtroHasta(e.target.value)} aria-label="Hasta" />
          </div>
        )}
      </div>

      <AvisoDemo />

      <div className="kpis">
        <Kpi destacado etiqueta="Ventas totales" icono={<Wallet size={16} />} valor={dinero(r.total)} actual={r.total} previo={rAnt.total} nota={`Sin IVA: ${dinero(r.subtotal)}`} />
        <Kpi etiqueta="Pedidos cobrados" icono={<Receipt size={16} />} valor={String(r.pedidos)} actual={r.pedidos} previo={rAnt.pedidos} nota={r.anulados ? `${r.anulados} anulados` : 'Sin anulaciones'} />
        <Kpi etiqueta="Ticket promedio" icono={<ShoppingBasket size={16} />} valor={dinero(ticket)} nota="Lo que gasta cada cliente" />
        <Kpi etiqueta="Descuentos dados" icono={<TicketPercent size={16} />} valor={dinero(r.descuentos)} nota={`IVA cobrado: ${dinero(r.iva)}`} />
        {costos.n > 0 && <Kpi etiqueta="Costo de insumos" icono={<PackageOpen size={16} />} valor={dinero(costos.costo)} nota={`Margen bruto ${costos.margen}% (${costos.n} ventas con receta)`} />}
      </div>

      {cargando ? (
        <div className="tarjeta cargando-datos">Leyendo ventas anteriores…</div>
      ) : r.pedidos === 0 ? (
        <div className="tarjeta pedido-vacio" style={{ minHeight: 240 }}>
          <div className="icono">
            <Receipt size={28} />
          </div>
          <b style={{ color: 'var(--tinta)' }}>Sin ventas en este período</b>
          <p style={{ margin: 0 }}>Elige otro rango de fechas para ver tus números.</p>
        </div>
      ) : (
        <div className="grilla-reportes">
          <div className="tarjeta doble">
            <h3>Ventas por hora</h3>
            <GraficoColumnas datos={porHora} />
          </div>
          {porDia.length > 1 && (
            <div className="tarjeta doble">
              <h3>Ventas por día</h3>
              <GraficoColumnas datos={porDia} />
            </div>
          )}
          <div className="tarjeta">
            <h3>Productos más vendidos</h3>
            <div className="ranking">
              {top.map((p, i) => (
                <div className="ranking-fila" key={p.id}>
                  <span className="pos">{i + 1}</span>
                  <div className="miniatura">{p.producto ? <ImagenProducto foto={p.producto.foto} arte={p.producto.arte} tono={p.producto.tono} nombre={p.nombre} /> : null}</div>
                  <div style={{ minWidth: 0 }}>
                    <div className="nombre">{p.nombre}</div>
                    <div className="pista">
                      <div className="relleno" style={{ width: `${(p.cantidad / top[0].cantidad) * 100}%` }} />
                    </div>
                  </div>
                  <div className="cifras tabular">
                    <b>{p.cantidad} unid.</b>
                    {dinero(p.total)}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="tarjeta">
            <h3>Formas de pago</h3>
            <BarrasH
              datos={(Object.keys(r.porMetodo) as MetodoPago[]).map((m) => ({ nombre: `${NOMBRE_METODO[m]} · ${r.porMetodo[m].n} pedidos`, valor: r2(r.porMetodo[m].total) }))}
              total={r.total}
            />
            <h3 style={{ marginTop: 22 }}>Tipo de pedido</h3>
            <BarrasH datos={porTipo} total={r.total} />
            {porEquipo.length > 1 && (
              <>
                <h3 style={{ marginTop: 22 }}>Ventas por equipo</h3>
                <BarrasH datos={porEquipo} total={r.total} />
              </>
            )}
          </div>
          <div className="tarjeta doble">
            <h3>Ventas por categoría</h3>
            <BarrasH datos={porCategoria} total={r.total} />
          </div>
        </div>
      )}
    </div>
  );
}

function Kpi({ etiqueta, valor, nota, icono, destacado, actual, previo }: { etiqueta: string; valor: string; nota?: string; icono: ReactNode; destacado?: boolean; actual?: number; previo?: number }) {
  let cambio: ReactNode = null;
  if (actual !== undefined && previo !== undefined && previo > 0) {
    const pct = Math.round(((actual - previo) / previo) * 100);
    const sube = pct >= 0;
    cambio = (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700 }}>
        {sube ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
        {sube ? '+' : ''}
        {pct}% vs. período anterior
      </span>
    );
  }
  return (
    <div className={`kpi ${destacado ? 'destacado' : ''}`}>
      <div className="etiqueta">
        {icono}
        {etiqueta}
      </div>
      <div className="valor tabular">{valor}</div>
      <div className="nota">{cambio ?? nota}</div>
      {cambio && nota && <div className="nota">{nota}</div>}
    </div>
  );
}

function BarrasH({ datos, total }: { datos: { nombre: string; valor: number }[]; total: number }) {
  const max = datos.reduce((m, d) => Math.max(m, d.valor), 0.01);
  return (
    <div className="barras-h">
      {datos.map((d) => (
        <div className="barra-h" key={d.nombre}>
          <div className="fila">
            <span>{d.nombre}</span>
            <span className="tabular">
              {dinero(d.valor)} · {total > 0 ? Math.round((d.valor / total) * 100) : 0}%
            </span>
          </div>
          <div className="pista">
            <div className="relleno" style={{ width: `${(d.valor / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Gráfico de columnas simple (una sola serie) con detalle al pasar el dedo o el mouse */
function GraficoColumnas({ datos }: { datos: { etiqueta: string; valor: number; detalle: string }[] }) {
  const [activo, setActivo] = useState<number | null>(null);
  const W = 720;
  const H = 230;
  const m = { arriba: 12, abajo: 26, izq: 52, der: 8 };
  const max = datos.reduce((m, d) => Math.max(m, d.valor), 1);
  // Escala "redonda" para las líneas guía
  const paso = (() => {
    const bruto = max / 4;
    const p = 10 ** Math.floor(Math.log10(bruto));
    return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= bruto) ?? bruto;
  })();
  const tope = paso * Math.ceil(max / paso);
  const ancho = W - m.izq - m.der;
  const alto = H - m.arriba - m.abajo;
  const banda = ancho / datos.length;
  const barra = Math.max(4, Math.min(30, banda - 8));
  const y = (v: number) => m.arriba + alto - (v / tope) * alto;
  const guias = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso);
  const cadaEtiqueta = datos.length > 16 ? Math.ceil(datos.length / 12) : 1;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="grafico-columnas" role="img" aria-label="Gráfico de ventas" onMouseLeave={() => setActivo(null)}>
        {guias.map((g) => (
          <g key={g}>
            <line x1={m.izq} x2={W - m.der} y1={y(g)} y2={y(g)} stroke={g === 0 ? '#b7cbb8' : '#e4ece3'} strokeWidth="1" />
            <text x={m.izq - 8} y={y(g) + 4} textAnchor="end" fontSize="11" fill="#7b867e">
              {g >= 1000 ? `$${(g / 1000).toFixed(1)}k` : `$${Math.round(g)}`}
            </text>
          </g>
        ))}
        {datos.map((d, i) => {
          const x = m.izq + i * banda + (banda - barra) / 2;
          const top = y(d.valor);
          const h = m.arriba + alto - top;
          const rr = Math.min(4, h);
          const base = m.arriba + alto;
          const camino = h > 0 ? `M${x} ${base} V${top + rr} Q${x} ${top} ${x + rr} ${top} H${x + barra - rr} Q${x + barra} ${top} ${x + barra} ${top + rr} V${base} Z` : '';
          return (
            <g key={i}>
              {camino && <path d={camino} fill={activo === null || activo === i ? '#256a43' : '#a9cfb4'} />}
              {i % cadaEtiqueta === 0 && (
                <text x={m.izq + i * banda + banda / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={activo === i ? '#1b2a21' : '#7b867e'} fontWeight={activo === i ? 700 : 400}>
                  {d.etiqueta}
                </text>
              )}
              <rect x={m.izq + i * banda} y={m.arriba} width={banda} height={alto} fill="transparent" onMouseEnter={() => setActivo(i)} onClick={() => setActivo(i)} style={{ cursor: 'pointer' }} />
            </g>
          );
        })}
      </svg>
      <div className="tooltip-grafico tabular">{activo !== null ? <b>{datos[activo].detalle}</b> : 'Toca o pasa el mouse sobre una barra para ver el detalle.'}</div>
    </div>
  );
}

