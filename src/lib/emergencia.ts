/* Caja de emergencia: la versión por internet de la app sigue vendiendo cuando la computadora
   de la caja no prende. Sus ventas usan una serie propia (901–909) para no repetir números, y
   después se "pasan" a la caja con un archivo (WhatsApp, correo, Drive o USB) que se recibe en
   Ajustes → Respaldo de datos. Recibir el mismo archivo dos veces no duplica nada. */
import * as db from './db';
import { ajustesIniciales } from '../data/semilla';
import { descargarArchivo } from './calculos';
import type { Ajustes, Categoria, Dispositivo, Insumo, Movimiento, Pedido, Producto, TipoMovimiento, TurnoCaja, Venta } from './tipos';

export const PUNTOS_EMERGENCIA = ['901', '902', '903', '904', '905', '906', '907', '908', '909'];

/** Movimientos de inventario que tienen sentido en otra caja (los conteos y el inventario inicial dependen de lo que había en ESTE equipo) */
const TIPOS_QUE_PASAN: TipoMovimiento[] = ['venta', 'anulacion', 'compra', 'merma'];

export interface RespaldoNormal {
  ajustes: Ajustes;
  categorias: Categoria[];
  productos: Producto[];
  insumos?: Insumo[];
  movimientos: Movimiento[];
  turnos: TurnoCaja[];
  enEspera: Pedido[];
  ventas: Venta[];
  fecha?: string;
}

interface PaseDeVentas {
  app: 'cafeteria-pos';
  tipo: 'pase-de-emergencia';
  version: 1;
  generado: string;
  equipo: string;
  punto: string;
  dispositivo: string;
  ventas: Venta[];
  movimientos: Movimiento[];
  turnos: TurnoCaja[];
}

export interface AnalisisPase {
  equipo: string;
  punto: string;
  /** ventas nuevas o con cambios (por ejemplo, anuladas después) */
  ventas: Venta[];
  nuevas: number;
  anuladasDespues: number;
  movimientos: Movimiento[];
  turnos: TurnoCaja[];
  total: number;
  desde: number | null;
  hasta: number | null;
  /** números de comprobante que ya usaba otra venta (dos equipos con la misma serie) */
  repetidos: number;
}

function leerJson(texto: string): Record<string, unknown> {
  try {
    return JSON.parse(texto) as Record<string, unknown>;
  } catch {
    throw new Error('El archivo está dañado o no es de esta app');
  }
}

export function esPaseDeEmergencia(texto: string): boolean {
  return texto.length < 50_000_000 && /"tipo"\s*:\s*"pase-de-emergencia"/.test(texto.slice(0, 400));
}

/** Acepta el respaldo que se descarga en Ajustes y también la copia automática de la caja principal (carpeta datos\respaldos) */
export function leerRespaldo(texto: string): RespaldoNormal {
  if (esPaseDeEmergencia(texto)) throw new Error('Este archivo son ventas de emergencia: usa “Recibir ventas de emergencia”.');
  const d = leerJson(texto);
  if (d.app === 'cafeteria-pos-servidor' && Array.isArray(d.registros)) {
    const por: Record<string, unknown[]> = {};
    let ajustes: Ajustes | undefined;
    for (const r of d.registros as { c: string; b: number; d: unknown }[]) {
      if (!r || r.b || !r.d) continue;
      if (r.c === 'ajustes') ajustes = r.d as Ajustes;
      else (por[r.c] ??= []).push(r.d);
    }
    if (!por.productos?.length) throw new Error('Ese respaldo de la caja principal no tiene menú');
    return {
      ajustes: ajustes ?? ajustesIniciales(),
      categorias: (por.categorias ?? []) as Categoria[],
      productos: por.productos as Producto[],
      insumos: (por.insumos ?? []) as Insumo[],
      movimientos: (por.movimientos ?? []) as Movimiento[],
      turnos: (por.turnos ?? []) as TurnoCaja[],
      enEspera: (por.espera ?? []) as Pedido[],
      ventas: (por.ventas ?? []) as Venta[],
      fecha: typeof d.fecha === 'string' ? d.fecha : undefined,
    };
  }
  if (d.app !== 'cafeteria-pos' || !d.ajustes || !Array.isArray(d.productos)) throw new Error('El archivo no es un respaldo válido de esta app');
  return {
    ajustes: d.ajustes as Ajustes,
    categorias: (d.categorias ?? []) as Categoria[],
    productos: d.productos as Producto[],
    insumos: Array.isArray(d.insumos) ? (d.insumos as Insumo[]) : undefined,
    movimientos: (d.movimientos ?? []) as Movimiento[],
    turnos: (d.turnos ?? []) as TurnoCaja[],
    enEspera: (d.enEspera ?? []) as Pedido[],
    ventas: Array.isArray(d.ventas) ? (d.ventas as Venta[]) : [],
    fecha: typeof d.fecha === 'string' ? d.fecha : undefined,
  };
}

/** Lo que este equipo de emergencia tiene que pasar a la caja */
export async function ventasPropias(dispositivo: Dispositivo): Promise<{ ventas: Venta[]; movimientos: Movimiento[]; turnos: TurnoCaja[] }> {
  const [ventas, movimientos, turnos] = await Promise.all([db.leerTodo<Venta>('ventas'), db.leerTodo<Movimiento>('movimientos'), db.leerTodo<TurnoCaja>('turnos')]);
  return {
    ventas: ventas.filter((v) => v.dispositivo === dispositivo.id && !v.demo).sort((a, b) => a.fecha - b.fecha),
    movimientos: movimientos.filter((m) => m.dispositivo === dispositivo.id && !m.demo && TIPOS_QUE_PASAN.includes(m.tipo)),
    turnos: turnos.filter((t) => t.dispositivo === dispositivo.id),
  };
}

export async function armarPase(dispositivo: Dispositivo): Promise<{ nombre: string; contenido: string; ventas: Venta[] }> {
  const propios = await ventasPropias(dispositivo);
  const pase: PaseDeVentas = {
    app: 'cafeteria-pos',
    tipo: 'pase-de-emergencia',
    version: 1,
    generado: new Date().toISOString(),
    equipo: dispositivo.nombre,
    punto: dispositivo.punto,
    dispositivo: dispositivo.id,
    ...propios,
  };
  const hoy = new Date();
  const dia = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  return { nombre: `ventas-emergencia-${dispositivo.punto}-${dia}.json`, contenido: JSON.stringify(pase), ventas: propios.ventas };
}

/** Revisa un archivo de ventas de emergencia contra lo que ya tiene este equipo: solo queda lo nuevo */
export async function analizarPase(texto: string, insumosConocidos: Set<string>): Promise<AnalisisPase> {
  const d = leerJson(texto) as unknown as PaseDeVentas;
  if (d.app !== 'cafeteria-pos' || d.tipo !== 'pase-de-emergencia' || !Array.isArray(d.ventas)) throw new Error('El archivo no son ventas de emergencia de esta app');
  const ventasArchivo = d.ventas.filter((v) => v && typeof v.id === 'string' && typeof v.numero === 'number');
  const movsArchivo = (Array.isArray(d.movimientos) ? d.movimientos : []).filter((m) => m && typeof m.id === 'string' && Array.isArray(m.items) && TIPOS_QUE_PASAN.includes(m.tipo));
  const turnosArchivo = (Array.isArray(d.turnos) ? d.turnos : []).filter((t) => t && typeof t.id === 'string');

  const [ventasAqui, movsAqui, turnosAqui] = await Promise.all([
    db.leerVarios<Venta>('ventas', ventasArchivo.map((v) => v.id)),
    db.leerVarios<Movimiento>('movimientos', movsArchivo.map((m) => m.id)),
    db.leerVarios<TurnoCaja>('turnos', turnosArchivo.map((t) => t.id)),
  ]);

  const ventas: Venta[] = [];
  let nuevas = 0;
  let anuladasDespues = 0;
  let total = 0;
  let repetidos = 0;
  let desde: number | null = null;
  let hasta: number | null = null;
  for (const v of ventasArchivo) {
    const aqui = ventasAqui.get(v.id);
    if (!aqui) {
      ventas.push(v);
      nuevas++;
      if (v.estado !== 'anulado') total += v.totales?.total ?? 0;
      desde = desde === null ? v.fecha : Math.min(desde, v.fecha);
      hasta = hasta === null ? v.fecha : Math.max(hasta, v.fecha);
      const mismoNumero = await db.ventasPorNumero(v.numero);
      if (mismoNumero.some((x) => x.id !== v.id && (x.punto ?? '001') === (v.punto ?? '001'))) repetidos++;
    } else if (v.estado === 'anulado' && aqui.estado !== 'anulado') {
      ventas.push(v);
      anuladasDespues++;
    }
  }
  // Inventario: solo lo nuevo, y solo de insumos que existen en esta caja
  const movimientos: Movimiento[] = [];
  for (const m of movsArchivo) {
    if (movsAqui.has(m.id)) continue;
    const items = m.items.filter((i) => insumosConocidos.has(i.insumoId) && Number.isFinite(i.cantidad));
    if (items.length) movimientos.push({ ...m, items });
  }
  const turnos = turnosArchivo.filter((t) => {
    const aqui = turnosAqui.get(t.id);
    return !aqui || (t.estado === 'cerrada' && aqui.estado !== 'cerrada') || (t.movimientos?.length ?? 0) > (aqui.movimientos?.length ?? 0);
  });
  return { equipo: d.equipo || 'Caja de emergencia', punto: d.punto || '9xx', ventas, nuevas, anuladasDespues, movimientos, turnos, total: Math.round(total * 100) / 100, desde, hasta, repetidos };
}

/** Comparte el archivo (WhatsApp, correo, Drive, Bluetooth) donde se pueda; si no, lo descarga */
export async function compartirArchivo(nombre: string, contenido: string, titulo: string): Promise<'compartido' | 'descargado' | 'cancelado'> {
  try {
    const archivo = new File([contenido], nombre, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.share && nav.canShare?.({ files: [archivo] })) {
      await nav.share({ files: [archivo], title: titulo, text: titulo });
      return 'compartido';
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado';
  }
  descargarArchivo(nombre, contenido, 'application/json');
  return 'descargado';
}

export function puedeCompartirArchivos(): boolean {
  try {
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    return !!nav.share && !!nav.canShare?.({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] });
  } catch {
    return false;
  }
}

/** Copiar al portapapeles también en páginas "no seguras" (la app abierta por WiFi en una tablet) */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* se intenta a la antigua */
  }
  const area = document.createElement('textarea');
  area.value = texto;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  area.setSelectionRange(0, texto.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}
