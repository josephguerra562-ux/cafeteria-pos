// Almacenamiento local en el dispositivo (IndexedDB): funciona sin internet.
import type { Cambio, Coleccion, Movimiento, TurnoCaja, Venta } from './tipos';

const NOMBRE_DB = 'cafeteria-pos';
// v2: índices por fecha y número en ventas
// v3: inventario (insumos, movimientos), caja (turnos), pedidos en espera, cola de envío y punto de emisión
const VERSION = 3;
export type Almacen = 'kv' | 'productos' | 'categorias' | 'ventas' | 'insumos' | 'movimientos' | 'turnos' | 'espera' | 'salida';
type AlmacenDatos = Exclude<Almacen, 'kv' | 'salida'>;

let conexion: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (conexion) return conexion;
  conexion = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE_DB, VERSION);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      const tx = req.transaction!;
      const viejo = ev.oldVersion;
      const crear = (n: string, opciones?: IDBObjectStoreParameters) => (db.objectStoreNames.contains(n) ? tx.objectStore(n) : db.createObjectStore(n, opciones));
      crear('kv');
      crear('productos', { keyPath: 'id' });
      crear('categorias', { keyPath: 'id' });
      const ventas = crear('ventas', { keyPath: 'id' });
      if (!ventas.indexNames.contains('fecha')) ventas.createIndex('fecha', 'fecha');
      if (!ventas.indexNames.contains('numero')) ventas.createIndex('numero', 'numero');
      if (!ventas.indexNames.contains('punto_numero')) ventas.createIndex('punto_numero', ['punto', 'numero']);
      crear('insumos', { keyPath: 'id' });
      const movs = crear('movimientos', { keyPath: 'id' });
      if (!movs.indexNames.contains('fecha')) movs.createIndex('fecha', 'fecha');
      const turnos = crear('turnos', { keyPath: 'id' });
      if (!turnos.indexNames.contains('apertura')) turnos.createIndex('apertura', 'apertura');
      crear('espera', { keyPath: 'id' });
      crear('salida', { keyPath: 'clave' });
      // Ventas de versiones anteriores: pertenecen al punto 001 (la caja principal)
      if (viejo > 0 && viejo < 3) {
        const c = ventas.openCursor();
        c.onsuccess = () => {
          const cur = c.result;
          if (!cur) return;
          const v = cur.value as Venta;
          if (!v.punto) cur.update({ ...v, punto: '001' });
          cur.continue();
        };
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Si otra pestaña actualiza la base, esta cierra su conexión para no bloquearla
      db.onversionchange = () => {
        db.close();
        conexion = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      conexion = null;
      reject(req.error);
    };
  });
  return conexion;
}

function esperar<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function fin(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function kvLeer<T>(clave: string): Promise<T | undefined> {
  const db = await abrir();
  return esperar(db.transaction('kv').objectStore('kv').get(clave)) as Promise<T | undefined>;
}

export async function kvGuardar(clave: string, valor: unknown): Promise<void> {
  const db = await abrir();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put(valor, clave);
  return fin(tx);
}

export async function kvBorrar(clave: string): Promise<void> {
  const db = await abrir();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').delete(clave);
  return fin(tx);
}

export async function leerTodo<T>(almacen: AlmacenDatos): Promise<T[]> {
  const db = await abrir();
  return esperar(db.transaction(almacen).objectStore(almacen).getAll()) as Promise<T[]>;
}

/** Lee varios registros por su id (los que no existen no aparecen) */
export async function leerVarios<T extends { id: string }>(almacen: AlmacenDatos, ids: string[]): Promise<Map<string, T>> {
  const out = new Map<string, T>();
  if (!ids.length) return out;
  const db = await abrir();
  const st = db.transaction(almacen).objectStore(almacen);
  const lista = await Promise.all(ids.map((id) => esperar(st.get(id)) as Promise<T | undefined>));
  for (const x of lista) if (x) out.set(x.id, x);
  return out;
}

export async function guardar(almacen: AlmacenDatos, valor: unknown): Promise<void> {
  return guardarVarios(almacen, [valor]);
}

export async function guardarVarios(almacen: AlmacenDatos, valores: unknown[]): Promise<void> {
  if (!valores.length) return;
  const db = await abrir();
  const tx = db.transaction(almacen, 'readwrite');
  const st = tx.objectStore(almacen);
  for (const v of valores) st.put(v);
  return fin(tx);
}

export async function borrar(almacen: AlmacenDatos, id: string): Promise<void> {
  const db = await abrir();
  const tx = db.transaction(almacen, 'readwrite');
  tx.objectStore(almacen).delete(id);
  return fin(tx);
}

export async function vaciar(almacen: Almacen): Promise<void> {
  const db = await abrir();
  const tx = db.transaction(almacen, 'readwrite');
  tx.objectStore(almacen).clear();
  return fin(tx);
}

export async function vaciarTodo(): Promise<void> {
  const db = await abrir();
  const nombres: Almacen[] = ['kv', 'productos', 'categorias', 'ventas', 'insumos', 'movimientos', 'turnos', 'espera', 'salida'];
  const tx = db.transaction(nombres, 'readwrite');
  for (const n of nombres) tx.objectStore(n).clear();
  return fin(tx);
}

export async function contar(almacen: AlmacenDatos | 'salida'): Promise<number> {
  const db = await abrir();
  return esperar(db.transaction(almacen).objectStore(almacen).count());
}

/* ───────── Ventas ───────── */

/** Ventas con fecha en [desde, hasta) usando el índice (no recorre todo el historial) */
export async function ventasEntre(desde: number, hasta: number): Promise<Venta[]> {
  const db = await abrir();
  const rango = Number.isFinite(hasta) ? IDBKeyRange.bound(desde, hasta, false, true) : IDBKeyRange.lowerBound(desde);
  return esperar(db.transaction('ventas').objectStore('ventas').index('fecha').getAll(rango)) as Promise<Venta[]>;
}

export async function ventasPorNumero(numero: number): Promise<Venta[]> {
  const db = await abrir();
  return esperar(db.transaction('ventas').objectStore('ventas').index('numero').getAll(numero)) as Promise<Venta[]>;
}

/** Número de comprobante más alto guardado para un punto de emisión (0 si no hay) */
export async function mayorNumero(punto: string): Promise<number> {
  const db = await abrir();
  const rango = IDBKeyRange.bound([punto, -Infinity], [punto, Infinity]);
  const cursor = await esperar(db.transaction('ventas').objectStore('ventas').index('punto_numero').openCursor(rango, 'prev'));
  return cursor ? (cursor.value as Venta).numero : 0;
}

/** Ids de las ventas de ejemplo */
export async function idsDemo(almacen: 'ventas' | 'movimientos'): Promise<string[]> {
  const db = await abrir();
  const ids: string[] = [];
  await new Promise<void>((resolve, reject) => {
    const req = db.transaction(almacen).objectStore(almacen).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve();
      if ((c.value as { demo?: boolean }).demo) ids.push(c.value.id);
      c.continue();
    };
    req.onerror = () => reject(req.error);
  });
  return ids;
}

export async function borrarVarios(almacen: AlmacenDatos, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await abrir();
  const tx = db.transaction(almacen, 'readwrite');
  const st = tx.objectStore(almacen);
  for (const id of ids) st.delete(id);
  return fin(tx);
}

/* ───────── Inventario y caja ───────── */

export async function movimientosEntre(desde: number, hasta: number): Promise<Movimiento[]> {
  const db = await abrir();
  const rango = Number.isFinite(hasta) ? IDBKeyRange.bound(desde, hasta, false, true) : IDBKeyRange.lowerBound(desde);
  return esperar(db.transaction('movimientos').objectStore('movimientos').index('fecha').getAll(rango)) as Promise<Movimiento[]>;
}

/** Suma todos los movimientos para obtener el stock de cada insumo (se usa solo si falta el resumen) */
export async function sumarStock(): Promise<Record<string, number>> {
  const db = await abrir();
  const stock: Record<string, number> = {};
  await new Promise<void>((resolve, reject) => {
    const req = db.transaction('movimientos').objectStore('movimientos').openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve();
      for (const it of (c.value as Movimiento).items) stock[it.insumoId] = (stock[it.insumoId] ?? 0) + it.cantidad;
      c.continue();
    };
    req.onerror = () => reject(req.error);
  });
  return stock;
}

export async function turnosDesde(desde: number): Promise<TurnoCaja[]> {
  const db = await abrir();
  return esperar(db.transaction('turnos').objectStore('turnos').index('apertura').getAll(IDBKeyRange.lowerBound(desde))) as Promise<TurnoCaja[]>;
}

/* ───────── Cola de envío (cambios que faltan mandar a la caja principal) ───────── */

export interface Pendiente extends Cambio {
  clave: string;
}

export async function salidaPoner(cambios: Cambio[]): Promise<void> {
  if (!cambios.length) return;
  const db = await abrir();
  const tx = db.transaction('salida', 'readwrite');
  const st = tx.objectStore('salida');
  for (const c of cambios) st.put({ ...c, clave: `${c.coleccion}/${c.id}` });
  return fin(tx);
}

export async function salidaLeer(limite: number): Promise<Pendiente[]> {
  const db = await abrir();
  return esperar(db.transaction('salida').objectStore('salida').getAll(undefined, limite)) as Promise<Pendiente[]>;
}

export async function salidaClaves(): Promise<Set<string>> {
  const db = await abrir();
  const claves = (await esperar(db.transaction('salida').objectStore('salida').getAllKeys())) as string[];
  return new Set(claves);
}

/** Quita de la cola lo que ya se envió (si no cambió mientras tanto) */
export async function salidaQuitar(enviados: Pendiente[]): Promise<void> {
  if (!enviados.length) return;
  const db = await abrir();
  const tx = db.transaction('salida', 'readwrite');
  const st = tx.objectStore('salida');
  for (const p of enviados) {
    const req = st.get(p.clave);
    req.onsuccess = () => {
      const actual = req.result as Pendiente | undefined;
      if (actual && actual.actualizado === p.actualizado) st.delete(p.clave);
    };
  }
  return fin(tx);
}

const ALMACEN_DE: Record<Coleccion, AlmacenDatos | 'kv'> = {
  ventas: 'ventas',
  productos: 'productos',
  categorias: 'categorias',
  insumos: 'insumos',
  movimientos: 'movimientos',
  turnos: 'turnos',
  espera: 'espera',
  ajustes: 'kv',
};

/** Guarda en este equipo los cambios que llegaron de la caja principal */
export async function aplicarCambios(cambios: Cambio[]): Promise<void> {
  if (!cambios.length) return;
  const db = await abrir();
  const almacenes = [...new Set(cambios.map((c) => ALMACEN_DE[c.coleccion]))];
  const tx = db.transaction(almacenes, 'readwrite');
  for (const c of cambios) {
    const st = tx.objectStore(ALMACEN_DE[c.coleccion]);
    if (c.coleccion === 'ajustes') {
      if (!c.borrado) st.put(c.datos, 'ajustes');
    } else if (c.borrado) st.delete(c.id);
    else st.put(c.datos);
  }
  return fin(tx);
}

/* ───────── Espacio ───────── */

/** Pide al navegador que no borre los datos aunque falte espacio en el equipo */
export async function pedirAlmacenamientoPersistente(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function espacioUsado(): Promise<{ usado: number; total: number } | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const e = await navigator.storage.estimate();
    return { usado: e.usage ?? 0, total: e.quota ?? 0 };
  } catch {
    return null;
  }
}
