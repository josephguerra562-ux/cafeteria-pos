/* Sincronización con la CAJA PRINCIPAL (servidor en la computadora del local, por WiFi/LAN).
   - Cada cambio se guarda primero en este equipo y queda en una cola de envío.
   - Si hay conexión, se envía al momento; si no, se envía cuando vuelva.
   - Los cambios de los otros equipos llegan al instante (avisos en vivo) y se aplican aquí. */
import * as db from './db';
import { useTienda } from './store';
import type { Cambio, Coleccion } from './tipos';

export type EstadoRed = 'solo' | 'buscando' | 'conectado' | 'sin-conexion';

export interface InfoServidor {
  app: string;
  servidorId: string;
  seq: number;
  ahora: number;
  registros: number;
  direcciones: string[];
}

let activa = false;
let desfase = 0;
let fuente: EventSource | null = null;
let subiendo = false;
let bajando = false;
let bajarOtraVez = false;
let temporizadorSubida: ReturnType<typeof setTimeout> | undefined;
let temporizadorReintento: ReturnType<typeof setTimeout> | undefined;
let intentos = 0;
let vigilando = false;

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
    const r = await fetch(`./${ruta}`, { ...opciones, signal: control.signal, headers: { 'Content-Type': 'application/json' }, cache: 'no-store' });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { codigo: r.status });
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

/** ¿La app la está sirviendo una caja principal? (null si no hay servidor) */
export async function buscarServidor(espera = 2500): Promise<InfoServidor | null> {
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
  if (!activa || subiendo) return;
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
  } catch {
    estado('sin-conexion');
    reintentar();
  } finally {
    subiendo = false;
    void contarPendientes();
  }
}

/** Trae lo que cambió en los otros equipos desde la última vez */
export async function bajar(): Promise<void> {
  if (!activa) return;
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
  } catch {
    estado('sin-conexion');
    reintentar();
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
  fuente = new EventSource('./api/eventos');
  fuente.onmessage = () => void bajar();
  fuente.onopen = () => {
    void subir();
    void bajar();
  };
  fuente.onerror = () => estado('sin-conexion');
}

function reintentar() {
  clearTimeout(temporizadorReintento);
  intentos++;
  const ms = Math.min(30000, 2000 * intentos);
  temporizadorReintento = setTimeout(() => void reconectar(), ms);
}

async function reconectar() {
  const info = await buscarServidor();
  if (!info) return reintentar();
  desfase = info.ahora - Date.now();
  await registrarEquipo();
  void subir();
  void bajar();
}

/** Registra este equipo y obtiene su punto de emisión (001, 002…) */
async function registrarEquipo() {
  const { dispositivo, guardarDispositivo } = useTienda.getState();
  const r = await pedir<{ punto: string; mayorNumero: number }>('api/registrar', { method: 'POST', body: JSON.stringify({ id: dispositivo.id, nombre: dispositivo.nombre }) });
  const local = await db.mayorNumero(r.punto);
  const minimo = Math.max(r.mayorNumero, local) + 1;
  if (r.punto !== dispositivo.punto || dispositivo.siguienteNumero < minimo) {
    guardarDispositivo({ punto: r.punto, siguienteNumero: r.punto !== dispositivo.punto ? minimo : Math.max(dispositivo.siguienteNumero, minimo) });
  }
}

/**
 * Se llama al abrir la app. Si la sirve una caja principal, este equipo se une a ella.
 * - Caja principal vacía (primera vez): se suben los datos de este equipo.
 * - Caja principal con datos y este equipo nuevo: se descarga todo (lo propio que no sea de ejemplo se conserva y se sube).
 */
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
  estado('buscando', { direcciones: info.direcciones });
  const guardado = await db.kvLeer<string>('servidorId');
  activa = true;
  if (guardado !== info.servidorId) {
    if (info.registros === 0) await useTienda.getState().subirTodo();
    else await useTienda.getState().adoptarServidor();
    await db.kvGuardar('servidorId', info.servidorId);
  }
  try {
    await registrarEquipo();
  } catch {
    estado('sin-conexion');
    reintentar();
    return;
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

export async function listarEquipos(): Promise<{ equipos: { id: string; nombre: string; punto: string; visto: number; direccion: string }[]; conectados: number } | null> {
  try {
    return await pedir('api/equipos', { espera: 4000 });
  } catch {
    return null;
  }
}

/** Para desconectar este equipo (al volver a descargar todo) */
export function desactivar() {
  activa = false;
  fuente?.close();
  fuente = null;
}
