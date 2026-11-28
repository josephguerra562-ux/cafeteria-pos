import { r2 } from './calculos';
import type { MetodoPago, ParteDePago, ResumenTurno, TurnoCaja, Venta } from './tipos';

/** Partes del pago de una venta (las ventas antiguas tienen una sola forma de pago) */
export function partesDePago(v: Venta): ParteDePago[] {
  if (v.pago.partes?.length) return v.pago.partes;
  const metodo = (v.pago.metodo === 'mixto' ? 'efectivo' : v.pago.metodo) as MetodoPago;
  return [{ metodo, monto: v.totales.total, referencia: v.pago.referencia }];
}

export function montoPorMetodo(v: Venta): Record<MetodoPago, number> {
  const r: Record<MetodoPago, number> = { efectivo: 0, tarjeta: 0, transferencia: 0 };
  for (const p of partesDePago(v)) r[p.metodo] += p.monto;
  return r;
}

/** Cuánto debería haber en el cajón: fondo + efectivo vendido + ingresos − retiros */
export function resumenTurno(turno: TurnoCaja, ventas: Venta[]): ResumenTurno {
  const r: ResumenTurno = { ventas: 0, anuladas: 0, total: 0, efectivo: 0, tarjeta: 0, transferencia: 0, ingresos: 0, retiros: 0, esperado: 0 };
  for (const v of ventas) {
    if (v.turnoId !== turno.id) continue;
    if (v.estado === 'anulado') {
      r.anuladas++;
      continue;
    }
    r.ventas++;
    r.total += v.totales.total;
    const m = montoPorMetodo(v);
    r.efectivo += m.efectivo;
    r.tarjeta += m.tarjeta;
    r.transferencia += m.transferencia;
  }
  for (const mv of turno.movimientos) {
    if (mv.tipo === 'ingreso') r.ingresos += mv.monto;
    else r.retiros += mv.monto;
  }
  r.total = r2(r.total);
  r.efectivo = r2(r.efectivo);
  r.tarjeta = r2(r.tarjeta);
  r.transferencia = r2(r.transferencia);
  r.ingresos = r2(r.ingresos);
  r.retiros = r2(r.retiros);
  r.esperado = r2(turno.fondoInicial + r.efectivo + r.ingresos - r.retiros);
  return r;
}

/** Billetes y monedas de Ecuador (dólar) para contar la caja */
export const DENOMINACIONES: { valor: number; nombre: string }[] = [
  { valor: 100, nombre: '$100' },
  { valor: 50, nombre: '$50' },
  { valor: 20, nombre: '$20' },
  { valor: 10, nombre: '$10' },
  { valor: 5, nombre: '$5' },
  { valor: 1, nombre: '$1' },
  { valor: 0.5, nombre: '50 ¢' },
  { valor: 0.25, nombre: '25 ¢' },
  { valor: 0.1, nombre: '10 ¢' },
  { valor: 0.05, nombre: '5 ¢' },
  { valor: 0.01, nombre: '1 ¢' },
];
