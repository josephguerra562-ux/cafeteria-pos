import type { Ajustes, LineaPedido, Pedido, Totales, TipoPedido, MetodoPago, EstadoPreparacion } from './tipos';

/** Redondeo a centavos (half-up) evitando errores de coma flotante */
export function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const fmtDinero = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
export function dinero(n: number): string {
  return fmtDinero.format(r2(n));
}

/** 000123, o 002-000123 si se indica el punto de emisión del equipo */
export function numeroComprobante(n: number, punto?: string): string {
  const num = String(n).padStart(6, '0');
  return punto ? `${punto}-${num}` : num;
}

export function precioUnitario(l: Pick<LineaPedido, 'precioBase' | 'mods'>): number {
  return r2(l.precioBase + l.mods.reduce((s, m) => s + m.precio, 0));
}

export function totalLinea(l: LineaPedido): number {
  return r2(precioUnitario(l) * l.cantidad);
}

export function calcularTotales(p: Pick<Pedido, 'lineas' | 'descuento'>, a: Pick<Ajustes, 'ivaPorcentaje' | 'preciosIncluyenIva'>): Totales {
  const bruto = r2(p.lineas.reduce((s, l) => s + totalLinea(l), 0));
  let descuento = 0;
  if (p.descuento && p.descuento.valor > 0) {
    descuento = p.descuento.tipo === 'porcentaje' ? r2((bruto * Math.min(p.descuento.valor, 100)) / 100) : Math.min(r2(p.descuento.valor), bruto);
  }
  const neto = r2(bruto - descuento);
  const tasa = a.ivaPorcentaje / 100;
  let subtotal: number;
  let iva: number;
  let total: number;
  if (a.preciosIncluyenIva) {
    total = neto;
    subtotal = r2(neto / (1 + tasa));
    iva = r2(total - subtotal);
  } else {
    subtotal = neto;
    iva = r2(neto * tasa);
    total = r2(subtotal + iva);
  }
  return { bruto, descuento, subtotal, iva, total, ivaPorcentaje: a.ivaPorcentaje };
}

/** "1 producto" / "3 productos" */
export function cuantos(n: number, singular: string, plural = singular + 's'): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function contarUnidades(lineas: LineaPedido[]): number {
  return lineas.reduce((s, l) => s + l.cantidad, 0);
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export const NOMBRE_TIPO: Record<TipoPedido, string> = {
  local: 'En local',
  llevar: 'Para llevar',
  domicilio: 'Domicilio',
};

export const NOMBRE_METODO: Record<MetodoPago | 'mixto', string> = {
  mixto: 'Pago mixto',
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};

export const NOMBRE_PREPARACION: Record<EstadoPreparacion, string> = {
  preparando: 'Preparando',
  listo: 'Listo',
  entregado: 'Entregado',
};

const fmtFechaLarga = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtFecha = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtHora = new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false });

export function fechaLarga(d: Date | number): string {
  const s = fmtFechaLarga.format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function fecha(d: Date | number): string {
  return fmtFecha.format(d);
}
export function hora(d: Date | number): string {
  return fmtHora.format(d);
}

export function inicioDelDia(d: Date | number = Date.now()): number {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

/** Convierte "2,50" o "2.50" en número */
export function leerNumero(texto: string): number {
  let limpio = texto.replace(/[\s$]/g, '');
  // "1.234,50" → 1234.50 ; "2,50" → 2.50 ; "2.50" → 2.50
  if (limpio.includes(',')) limpio = limpio.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(limpio);
  return Number.isFinite(n) ? n : 0;
}

/** Reduce una imagen subida a máx. 480 px y la convierte en JPEG liviano */
export async function reducirImagen(archivo: File, max = 400): Promise<string> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('No se pudo leer la imagen'));
      i.src = url;
    });
    const escala = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * escala);
    c.height = Math.round(img.height * escala);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function descargarArchivo(nombre: string, contenido: string, tipo: string) {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
