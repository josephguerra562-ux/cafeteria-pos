import { r2 } from './calculos';
import type { GrupoMod, Insumo, ItemReceta, LineaPedido, Producto, Unidad } from './tipos';

/** Redondeo a 2 decimales para cantidades de insumos (g, ml) */
function rc(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Lo que gasta UNA unidad de una línea del pedido:
 * receta del producto (+ extras de las opciones), con los reemplazos (tipo de leche)
 * y multiplicada por el tamaño.
 */
export function recetaDeLinea(linea: Pick<LineaPedido, 'productoId' | 'mods'>, producto: Producto | undefined, grupos: GrupoMod[]): ItemReceta[] {
  if (!producto) return [];
  let items: ItemReceta[] = (producto.receta ?? []).map((r) => ({ ...r }));
  let factor = 1;
  for (const m of linea.mods) {
    const op = grupos.find((g) => g.id === m.grupoId)?.opciones.find((o) => o.id === m.opcionId);
    if (!op) continue;
    if (op.factor && op.factor > 0) factor *= op.factor;
    if (op.reemplaza) items = items.map((r) => (r.insumoId === op.reemplaza!.de ? { ...r, insumoId: op.reemplaza!.a } : r));
    if (op.receta) items.push(...op.receta.map((r) => ({ ...r })));
  }
  return items.map((r) => ({ insumoId: r.insumoId, cantidad: r.cantidad * factor }));
}

/** Total de insumos que gastan varias líneas (insumoId → cantidad) */
export function consumoDeLineas(lineas: LineaPedido[], productos: Map<string, Producto> | Producto[], grupos: GrupoMod[]): Map<string, number> {
  const mapa = productos instanceof Map ? productos : new Map(productos.map((p) => [p.id, p]));
  const total = new Map<string, number>();
  for (const l of lineas) {
    for (const r of recetaDeLinea(l, mapa.get(l.productoId), grupos)) {
      total.set(r.insumoId, rc((total.get(r.insumoId) ?? 0) + r.cantidad * l.cantidad));
    }
  }
  return total;
}

/** Insumos "contados" (que bloquean la venta) que no alcanzan para lo pedido */
export function faltantes(consumo: Map<string, number>, stock: Record<string, number>, insumos: Map<string, Insumo>): Insumo[] {
  const out: Insumo[] = [];
  for (const [id, cant] of consumo) {
    const ins = insumos.get(id);
    if (ins?.bloquear && (stock[id] ?? 0) < cant - 1e-9) out.push(ins);
  }
  return out;
}

export function costoReceta(receta: ItemReceta[], insumos: Map<string, Insumo>): number {
  return r2(receta.reduce((s, r) => s + r.cantidad * (insumos.get(r.insumoId)?.costo ?? 0), 0));
}

export type EstadoStock = 'agotado' | 'bajo' | 'ok';

export function estadoInsumo(ins: Insumo, stock: number): EstadoStock {
  if (stock <= 0) return 'agotado';
  if (stock <= ins.stockMinimo) return 'bajo';
  return 'ok';
}

const fmt1 = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });

/** 1250 g → "1,25 kg"; 800 ml → "800 ml"; 3 unid → "3 unid." */
export function formatoCantidad(cantidad: number, unidad: Unidad): string {
  const n = rc(cantidad);
  if (unidad === 'g' && Math.abs(n) >= 1000) return `${fmt1.format(n / 1000)} kg`;
  if (unidad === 'ml' && Math.abs(n) >= 1000) return `${fmt1.format(n / 1000)} L`;
  if (unidad === 'unid') return `${fmt1.format(n)} unid.`;
  return `${fmt1.format(n)} ${unidad}`;
}

export const NOMBRE_UNIDAD: Record<Unidad, string> = { g: 'gramos (g)', ml: 'mililitros (ml)', unid: 'unidades' };
