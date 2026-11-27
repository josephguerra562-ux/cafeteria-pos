// Almacenamiento local en el dispositivo (IndexedDB): funciona sin internet.
const NOMBRE_DB = 'cafeteria-pos';
const VERSION = 1;
export type Almacen = 'kv' | 'productos' | 'categorias' | 'ventas';

let conexion: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (conexion) return conexion;
  conexion = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE_DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('productos')) db.createObjectStore('productos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('categorias')) db.createObjectStore('categorias', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('ventas')) db.createObjectStore('ventas', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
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

export async function leerTodo<T>(almacen: Exclude<Almacen, 'kv'>): Promise<T[]> {
  const db = await abrir();
  return esperar(db.transaction(almacen).objectStore(almacen).getAll()) as Promise<T[]>;
}

export async function guardar(almacen: Exclude<Almacen, 'kv'>, valor: unknown): Promise<void> {
  const db = await abrir();
  const tx = db.transaction(almacen, 'readwrite');
  tx.objectStore(almacen).put(valor);
  return fin(tx);
}

export async function guardarVarios(almacen: Exclude<Almacen, 'kv'>, valores: unknown[]): Promise<void> {
  const db = await abrir();
  const tx = db.transaction(almacen, 'readwrite');
  const st = tx.objectStore(almacen);
  for (const v of valores) st.put(v);
  return fin(tx);
}

export async function borrar(almacen: Exclude<Almacen, 'kv'>, id: string): Promise<void> {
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
