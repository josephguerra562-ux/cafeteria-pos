/* Sincronización con la CAJA PRINCIPAL (servidor en la computadora del local, por WiFi/LAN).
   - Cada cambio se guarda primero en este equipo y queda en una cola de envío.
   - Si hay conexión, se envía al momento; si no, se envía cuando vuelva.
   - Los cambios de los otros equipos llegan al instante (avisos en vivo) y se aplican aquí.
   - Un equipo nuevo se enlaza UNA vez con el código de 6 números que muestra la caja principal. */
import * as db from './db';
import { useTienda } from './store';
import type { Cambio, Coleccion } from './tipos';

export type EstadoRed = 'solo' | 'buscando' | 'conectado' | 'sin-conexion' | 'pide-codigo';

export interface InfoServidor {
  app: string;
  servidorId: string;
  seq: number;
  ahora: number;
  registros: number;
  direcciones: string[];
  autorizado?: boolean;
  local?: boolean;
  /** solo en la computadora de la caja: sus tarjetas de red (para fijar la dirección en el router) */
  redes?: { ip: string; mac: string; adaptador: string }[];
  direccionAnterior?: string;
}

export interface EquipoRed {
  id: string;
  nombre: string;
  punto: string;
  visto: number;
  direccion: string;
  conAcceso?: boolean;
}

let activa = false;
let desfase = 0;
let llave = '';
let fuente: EventSource | null = null;
let subiendo = false;
let bajando = false;
let bajarOtraVez = false;
let temporizadorSubida: ReturnType<typeof setTimeout> | undefined;
let temporizadorReintento: ReturnType<typeof setTimeout> | undefined;
let intentos = 0;
let vigilando = false;
let infoPendiente: InfoServidor | null = null;

class SinPermiso extends Error {}

/** Hora corregida con el reloj de la caja principal (así todos los equipos coinciden) */
export function ahora(): number {
  return Date.now() + desfase;
}

export function sincroActiva(): boolean {
  return activa;
}

function estado(e: EstadoRed, extra: Partial<ReturnType<typeof useTienda.getState>['red']> = {}) {
  useTienda.setState((s) => ({ red: { ...s.red, estado: e, ...extra } }));
}

async function pedir<T>(ruta: string, opciones: RequestInit & { espera?: number } = {}): Promise<T> {
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), opciones.espera ?? 15000);
  try {
    const encabezados: Record<string, string> = { 'Content-Type': 'application/json', 'X-Cafeteria': '1' };
    if (llave) encabezados['X-Llave'] = llave;
    const r = await fetch(`./${ruta}`, { ...opciones, signal: control.signal, headers: encabezados, cache: 'no-store' });
    if (r.status === 401) throw new SinPermiso('Falta el código de enlace');
    if (!r.ok) {
      let detalle = '';
      try {
        detalle = ((await r.json()) as { error?: string }).error ?? '';
      } catch {
        /* sin detalle */
      }
      throw Object.assign(new Error(detalle || `HTTP ${r.status}`), { codigo: r.status });
    }
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

/** Cuando la caja principal pide el código (equipo nuevo o al que le quitaron el acceso) */
function pedirCodigo() {
  fuente?.close();
  fuente = null;
  estado('pide-codigo');
}

/** ¿La app la está sirviendo una caja principal? (null si no hay servidor) */
export async function buscarServidor(espera = 2500): Promise<InfoServidor | null> {
  if (!llave) llave = (await db.kvLeer<string>('llave')) ?? '';
  try {
    const info = await pedir<InfoServidor>('api/info', { espera });
    return info && info.app === 'cafeteria-pos' ? info : null;
  } catch {
    return null;
  }
}

/** Guarda en la cola de envío y programa el envío */
export async function encolar(cambios: { coleccion: Coleccion; id: string; datos: unknown; borrado?: boolean }[]): Promise<void> {
  if (!activa || !cambios.length) return;
  const dispositivo = useTienda.getState().dispositivo.id;
  const t = ahora();
  await db.salidaPoner(cambios.map((c) => ({ coleccion: c.coleccion, id: c.id, datos: c.borrado ? null : c.datos, borrado: !!c.borrado, actualizado: t, dispositivo })));
  void contarPendientes();
  clearTimeout(temporizadorSubida);
  temporizadorSubida = setTimeout(() => void subir(), 250);
}

async function contarPendientes() {
  const n = await db.contar('salida');
  useTienda.setState((s) => ({ red: { ...s.red, pendientes: n } }));
}

export async function subir(): Promise<void> {
  if (!activa || subiendo || useTienda.getState().red.estado === 'pide-codigo') return;
  subiendo = true;
  try {
    for (;;) {
      const lote = await db.salidaLeer(150);
      if (!lote.length) break;
      await pedir('api/subir', {
        method: 'POST',
        body: JSON.stringify({ dispositivo: useTienda.getState().dispositivo.id, cambios: lote.map(({ clave: _c, ...c }) => c) }),
        espera: 60000,
      });
      await db.salidaQuitar(lote);
    }
    intentos = 0;
    estado('conectado', { ultimaSincro: Date.now() });
  } catch (e) {
    if (e instanceof SinPermiso) pedirCodigo();
    else {
      estado('sin-conexion');
      reintentar();
    }
  } finally {
    subiendo = false;
    void contarPendientes();
  }
}

/** Trae lo que cambió en los otros equipos desde la última vez */
export async function bajar(): Promise<void> {
  if (!activa || useTienda.getState().red.estado === 'pide-codigo') return;
  if (bajando) {
    bajarOtraVez = true;
    return;
  }
  bajando = true;
  try {
    let seq = (await db.kvLeer<number>('seqServidor')) ?? 0;
    const completo = seq === 0;
    for (;;) {
      const r = await pedir<{ cambios: (Cambio & { seq: number })[]; seq: number; hayMas: boolean }>(`api/bajar?desde=${seq}&limite=500`, { espera: 60000 });
      if (r.cambios.length) {
        // Lo que este equipo todavía no envía es más nuevo: no se pisa
        const pendientes = await db.salidaClaves();
        const aplicar = r.cambios.filter((c) => !pendientes.has(`${c.coleccion}/${c.id}`));
        await db.aplicarCambios(aplicar);
        useTienda.getState().aplicarRemotos(aplicar, completo);
      }
      seq = r.seq;
      await db.kvGuardar('seqServidor', seq);
      if (!r.hayMas) break;
    }
    if (completo) await useTienda.getState().recalcularStock();
    intentos = 0;
    estado('conectado', { ultimaSincro: Date.now() });
  } catch (e) {
    if (e instanceof SinPermiso) pedirCodigo();
    else {
      estado('sin-conexion');
      reintentar();
    }
  } finally {
    bajando = false;
    if (bajarOtraVez) {
      bajarOtraVez = false;
      void bajar();
    }
  }
}

function escucharEnVivo() {
  if (fuente || typeof EventSource === 'undefined') return;
  fuente = new EventSource(`./api/eventos${llave ? `?llave=${encodeURIComponent(llave)}` : ''}`);
  fuente.onmessage = () => void bajar();
  fuente.onopen = () => {
    void subir();
    void bajar();
  };
  fuente.onerror = () => {
    if (useTienda.getState().red.estado === 'pide-codigo') return;
    estado('sin-conexion');
    // Si la caja cortó la conexión a propósito (por ejemplo, le quitaron el acceso), se revisa al momento
    if (fuente && fuente.readyState === 2) {
      fuente = null;
      void bajar();
    }
  };
}

function reintentar() {
  clearTimeout(temporizadorReintento);
  intentos++;
  const ms = Math.min(30000, 2000 * intentos);
  temporizadorReintento = setTimeout(() => void reconectar(), ms);
}

async function reconectar() {
  if (useTienda.getState().red.estado === 'pide-codigo') return;
  const info = await buscarServidor();
  if (!info) return reintentar();
  desfase = info.ahora - Date.now();
  try {
    await registrarEquipo();
  } catch (e) {
    if (e instanceof SinPermiso) return pedirCodigo();
    return reintentar();
  }
  escucharEnVivo();
  void subir();
  void bajar();
}

/** Registra este equipo y obtiene su punto de emisión (001, 002…) */
async function registrarEquipo(codigo?: string) {
  const { dispositivo, guardarDispositivo } = useTienda.getState();
  const r = await pedir<{ punto: string; mayorNumero: number; llave?: string }>('api/registrar', {
    method: 'POST',
    body: JSON.stringify({ id: dispositivo.id, nombre: dispositivo.nombre, codigo }),
  });
  if (r.llave && r.llave !== llave) {
    llave = r.llave;
    await db.kvGuardar('llave', llave);
  }
  const local = await db.mayorNumero(r.punto);
  const minimo = Math.max(r.mayorNumero, local) + 1;
  if (r.punto !== dispositivo.punto || dispositivo.siguienteNumero < minimo) {
    guardarDispositivo({ punto: r.punto, siguienteNumero: r.punto !== dispositivo.punto ? minimo : Math.max(dispositivo.siguienteNumero, minimo) });
  }
}

/** Una vez enlazado: primera conexión (subir o descargar todo) y escucha en vivo */
async function continuar(info: InfoServidor) {
  const guardado = await db.kvLeer<string>('servidorId');
  activa = true;
  if (guardado !== info.servidorId) {
    // Caja principal vacía: se sube lo de este equipo. Con datos: se descarga todo.
    if (info.registros === 0) await useTienda.getState().subirTodo();
    else await useTienda.getState().adoptarServidor();
    await db.kvGuardar('servidorId', info.servidorId);
  }
  escucharEnVivo();
  void subir();
  await bajar();
  if (vigilando) return;
  vigilando = true;
  // Respaldo por si los avisos en vivo se cortan sin que el equipo lo note
  setInterval(() => {
    void subir();
    if (!fuente || fuente.readyState !== 1) void bajar();
  }, 20000);
  window.addEventListener('online', () => void reconectar());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void subir();
      void bajar();
    }
  });
}

/** Se llama al abrir la app. Si la sirve una caja principal, este equipo se une a ella. */
export async function iniciarSincro(infoPrevia?: InfoServidor | null): Promise<void> {
  const info = infoPrevia === undefined ? await buscarServidor() : infoPrevia;
  if (!info) {
    const guardado = await db.kvLeer<string>('servidorId');
    if (guardado) {
      // Antes estaba conectado: la caja principal está apagada o fuera del WiFi
      activa = true;
      estado('sin-conexion');
      void contarPendientes();
      reintentar();
    } else estado('solo');
    return;
  }
  desfase = info.ahora - Date.now();
  estado('buscando', { direcciones: info.direcciones, redes: info.redes, direccionAnterior: info.direccionAnterior });
  try {
    await registrarEquipo();
  } catch (e) {
    if (e instanceof SinPermiso) {
      infoPendiente = info;
      return pedirCodigo();
    }
    activa = !!(await db.kvLeer<string>('servidorId'));
    estado('sin-conexion');
    reintentar();
    return;
  }
  await continuar(info);
}

/** El usuario escribió el código de enlace de la caja principal */
export async function enlazar(codigo: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const info = infoPendiente ?? (await buscarServidor());
    if (!info) return { ok: false, error: 'No se encuentra la caja principal. Revisa el WiFi.' };
    await registrarEquipo(codigo.trim());
    infoPendiente = null;
    estado('buscando', { direcciones: info.direcciones });
    await continuar(info);
    return { ok: true };
  } catch (e) {
    if (e instanceof SinPermiso) return { ok: false, error: 'Código incorrecto. Revísalo en la computadora de la caja.' };
    return { ok: false, error: e instanceof Error ? e.message : 'No se pudo conectar' };
  }
}

export async function listarEquipos(): Promise<{ equipos: EquipoRed[]; conectados: number } | null> {
  try {
    return await pedir('api/equipos', { espera: 4000 });
  } catch {
    return null;
  }
}

/** Solo en la computadora de la caja: el código para enlazar equipos nuevos */
export async function codigoDeEnlace(nuevo = false): Promise<string | null> {
  try {
    return (await pedir<{ codigo: string }>('api/codigo', { method: nuevo ? 'POST' : 'GET', espera: 4000 })).codigo;
  } catch {
    return null;
  }
}

/** Solo en la computadora de la caja: quitar el acceso a un equipo (tendrá que usar el código otra vez) */
export async function quitarAcceso(id: string): Promise<boolean> {
  try {
    await pedir('api/equipos/quitar', { method: 'POST', body: JSON.stringify({ id }), espera: 4000 });
    return true;
  } catch {
    return false;
  }
}

/** Para desconectar este equipo (al volver a descargar todo) */
export function desactivar() {
  activa = false;
  fuente?.close();
  fuente = null;
}
