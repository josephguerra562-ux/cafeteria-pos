// Almacenamiento local en el dispositivo (IndexedDB): funciona sin internet.
import type { Venta } from './tipos';

const NOMBRE_DB = 'cafeteria-pos';
// v2: índices por fecha y número en las ventas (para no cargar todo el historial al abrir)
const VERSION = 2;
export type Almacen = 'kv' | 'productos' | 'categorias' | 'ventas';
type AlmacenDatos = Exclude<Almacen, 'kv'>;

let conexion: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (conexion) return conexion;
  conexion = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE_DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const tx = req.transaction!;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('productos')) db.createObjectStore('productos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('categorias')) db.createObjectStore('categorias', { keyPath: 'id' });
      const ventas = db.objectStoreNames.contains('ventas') ? tx.objectStore('ventas') : db.createObjectStore('ventas', { keyPath: 'id' });
      if (!ventas.indexNames.contains('fecha')) ventas.createIndex('fecha', 'fecha');
      if (!ventas.indexNames.contains('numero')) ventas.createIndex('numero', 'numero');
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

export async function leerTodo<T>(almacen: AlmacenDatos): Promise<T[]> {
  const db = await abrir();
  return esperar(db.transaction(almacen).objectStore(almacen).getAll()) as Promise<T[]>;
}

export async function guardar(almacen: AlmacenDatos, valor: unknown): Promise<void> {
  const db = await abrir();
  const tx = db.transaction(almacen, 'readwrite');
  tx.objectStore(almacen).put(valor);
  return fin(tx);
}

export async function guardarVarios(almacen: AlmacenDatos, valores: unknown[]): Promise<void> {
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

export async function contar(almacen: AlmacenDatos): Promise<number> {
  const db = await abrir();
  return esperar(db.transaction(almacen).objectStore(almacen).count());
}

/** Ventas con fecha en [desde, hasta) usando el índice (no recorre todo el historial) */
export async function ventasEntre(desde: number, hasta: number): Promise<Venta[]> {
  const db = await abrir();
  const rango = Number.isFinite(hasta) ? IDBKeyRange.bound(desde, hasta, false, true) : IDBKeyRange.lowerBound(desde);
  return esperar(db.transaction('ventas').objectStore('ventas').index('fecha').getAll(rango)) as Promise<Venta[]>;
}

export async function ventaPorNumero(numero: number): Promise<Venta | undefined> {
  const db = await abrir();
  return esperar(db.transaction('ventas').objectStore('ventas').index('numero').get(numero)) as Promise<Venta | undefined>;
}

/** Número de comprobante más alto guardado (0 si no hay ventas) */
export async function mayorNumero(): Promise<number> {
  const db = await abrir();
  const cursor = await esperar(db.transaction('ventas').objectStore('ventas').index('numero').openCursor(null, 'prev'));
  return cursor ? (cursor.value as Venta).numero : 0;
}

/** Borra solo las ventas de ejemplo; devuelve cuántas borró */
export async function borrarVentasDemo(): Promise<number> {
  const db = await abrir();
  const tx = db.transaction('ventas', 'readwrite');
  let n = 0;
  const req = tx.objectStore('ventas').openCursor();
  req.onsuccess = () => {
    const c = req.result;
    if (!c) return;
    if ((c.value as Venta).demo) {
      c.delete();
      n++;
    }
    c.continue();
  };
  await fin(tx);
  return n;
}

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
