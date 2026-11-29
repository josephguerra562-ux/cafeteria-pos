import { create } from 'zustand';
import * as db from './db';
import * as sincro from './sincro';
import { calcularTotales, inicioDelDia, r2, uid } from './calculos';
import { consumoDeLineas, faltantes } from './inventario';
import { resumenTurno } from './caja';
import { ajustesIniciales, CATEGORIAS, dispositivoInicial, insumosIniciales, productosIniciales, recetasDeEjemplo } from '../data/semilla';
import { ventasDemo } from '../data/demo';
import type {
  Ajustes,
  Cambio,
  Categoria,
  Coleccion,
  Descuento,
  Dispositivo,
  EstadoPreparacion,
  GrupoMod,
  Insumo,
  ItemMovimiento,
  LineaPedido,
  Movimiento,
  MovimientoCaja,
  Pago,
  Pedido,
  Producto,
  SeleccionMod,
  TipoMovimiento,
  TurnoCaja,
  Venta,
  Vista,
} from './tipos';
import type { EstadoRed } from './sincro';
import type { AnalisisPase } from './emergencia';

/** Días de ventas que se mantienen en memoria; lo más antiguo se lee de la base solo cuando se pide */
export const DIAS_EN_MEMORIA = 62;
const DIA = 86_400_000;

function pedidoVacio(): Pedido {
  return { id: uid(), tipo: 'local', cliente: '', mesa: '', lineas: [], descuento: null, nota: '', creado: Date.now() };
}

export function modsPorDefecto(p: Producto, grupos: GrupoMod[]): SeleccionMod[] {
  const out: SeleccionMod[] = [];
  for (const gid of p.modificadores) {
    const g = grupos.find((x) => x.id === gid);
    if (!g || g.tipo !== 'unico') continue;
    const op = g.opciones.find((o) => o.id === g.defecto) ?? g.opciones[0];
    if (!op) continue;
    out.push({ grupoId: g.id, grupo: g.nombre, opcionId: op.id, nombre: op.nombre, precio: op.precio, defecto: true });
  }
  return out;
}

function firmaMods(mods: SeleccionMod[]): string {
  return mods
    .map((m) => `${m.grupoId}:${m.opcionId}`)
    .sort()
    .join('|');
}

export interface Aviso {
  id: string;
  texto: string;
  tipo: 'ok' | 'error' | 'info';
}

export interface Confirmacion {
  titulo: string;
  texto: string;
  boton: string;
  peligro?: boolean;
  resolver: (ok: boolean) => void;
}

export interface Red {
  estado: EstadoRed;
  pendientes: number;
  ultimaSincro: number | null;
  direcciones: string[];
  /** solo en la computadora de la caja */
  redes?: { ip: string; mac: string; adaptador: string }[];
  direccionAnterior?: string;
}

type Impresion = { tipo: 'venta'; venta: Venta } | { tipo: 'resumen'; ventas: Venta[]; titulo: string } | { tipo: 'turno'; turno: TurnoCaja; ventas: Venta[] };

interface Estado {
  cargado: boolean;
  mensajeCarga: string;
  ajustes: Ajustes;
  dispositivo: Dispositivo;
  categorias: Categoria[];
  productos: Producto[];
  insumos: Insumo[];
  /** stock actual de cada insumo (suma de movimientos) */
  stock: Record<string, number>;
  /** Solo las ventas recientes (desde `corte`) */
  ventas: Venta[];
  corte: number;
  /** Cambia cada vez que se modifica alguna venta o movimiento (para recargar listas) */
  versionVentas: number;
  turnos: TurnoCaja[];
  hayDemo: boolean;
  ultimoRespaldo: number | null;
  /** caja de emergencia: cuándo se pasaron las ventas a la caja por última vez */
  ultimoPase: number | null;
  hayActualizacion: boolean;
  red: Red;
  /** mostrar la ventana para escribir el código de enlace */
  verEnlace: boolean;
  enEspera: Pedido[];
  pedido: Pedido;
  vista: Vista;
  avisos: Aviso[];
  confirmacion: Confirmacion | null;
  impresion: Impresion | null;

  iniciar: () => Promise<void>;
  irA: (v: Vista) => void;
  avisar: (texto: string, tipo?: Aviso['tipo']) => void;
  confirmar: (c: Omit<Confirmacion, 'resolver'>) => Promise<boolean>;

  agregar: (p: Producto, opciones?: { mods?: SeleccionMod[]; nota?: string; cantidad?: number }) => void;
  actualizarLinea: (uid: string, cambios: Partial<LineaPedido>) => void;
  cambiarCantidad: (uid: string, delta: number) => void;
  quitarLinea: (uid: string) => void;
  editarPedido: (cambios: Partial<Pedido>) => void;
  ponerDescuento: (d: Descuento | null) => void;
  limpiarPedido: () => void;
  ponerEnEspera: () => void;
  retomar: (id: string) => void;
  borrarEspera: (id: string) => void;
  cobrar: (pago: Pago, cliente: { nombre: string; doc: string; email: string }) => Venta | null;

  anularVenta: (v: Venta, motivo: string) => Promise<void>;
  cambiarPreparacion: (v: Venta, estado: EstadoPreparacion) => void;
  imprimir: (i: Impresion) => void;
  imprimirVenta: (v: Venta) => void;

  abrirCaja: (fondo: number) => TurnoCaja;
  movimientoCaja: (tipo: MovimientoCaja['tipo'], monto: number, motivo: string) => void;
  cerrarCaja: (contado: number, desglose: Record<string, number>, nota: string) => TurnoCaja | null;

  guardarInsumo: (i: Insumo, stockInicial?: number) => void;
  borrarInsumo: (id: string) => void;
  registrarMovimiento: (tipo: TipoMovimiento, items: ItemMovimiento[], nota: string) => void;
  recalcularStock: () => Promise<void>;

  guardarProducto: (p: Producto) => Promise<void>;
  borrarProducto: (id: string) => Promise<void>;
  guardarCategoria: (c: Categoria) => Promise<void>;
  borrarCategoria: (id: string) => Promise<boolean>;
  guardarAjustes: (cambios: Partial<Ajustes>) => void;
  guardarDispositivo: (cambios: Partial<Dispositivo>) => void;

  aplicarRemotos: (cambios: Cambio[], completo: boolean) => void;
  subirTodo: () => Promise<void>;
  adoptarServidor: () => Promise<void>;

  borrarVentasDemo: () => Promise<void>;
  borrarTodasLasVentas: () => Promise<void>;
  restablecerTodo: () => Promise<void>;
  exportarRespaldo: () => Promise<string>;
  importarRespaldo: (json: string) => Promise<void>;

  activarEmergencia: (o: { punto: string; nombre: string; respaldo?: string }) => Promise<void>;
  salirDeEmergencia: () => void;
  marcarPase: () => Promise<void>;
  recibirPase: (a: AnalisisPase) => Promise<void>;
}

let escuchandoHash = false;
let promesaInicio: Promise<void> | null = null;
const VISTAS: Vista[] = ['vender', 'pedidos', 'caja', 'inventario', 'productos', 'reportes', 'ajustes'];
function vistaDesdeHash(): Vista {
  const h = location.hash.replace('#/', '').replace('#', '') as Vista;
  return VISTAS.includes(h) ? h : 'vender';
}

/* ───────── Guardado agrupado ─────────
   Tocar "+" muchas veces seguidas no escribe en la base cada vez: se agrupa y se
   guarda a los 400 ms, o de inmediato si la app se cierra o pasa a segundo plano. */
const pendientes = new Map<string, () => Promise<void>>();
let temporizador: ReturnType<typeof setTimeout> | undefined;

function errorAlGuardar(e: unknown) {
  console.error(e);
  useTienda.getState().avisar('No se pudo guardar en el dispositivo. Revisa el espacio libre.', 'error');
}

function seguro(p: Promise<unknown>) {
  p.catch(errorAlGuardar);
}

function programar(clave: string, fn: () => Promise<void>) {
  pendientes.set(clave, fn);
  clearTimeout(temporizador);
  temporizador = setTimeout(guardarPendientes, 400);
}

/** Guarda ya mismo, cancelando lo que estuviera esperando con la misma clave */
function guardarYa(clave: string, fn: () => Promise<void>) {
  pendientes.delete(clave);
  seguro(fn());
}

export function guardarPendientes() {
  clearTimeout(temporizador);
  const fns = [...pendientes.values()];
  pendientes.clear();
  for (const fn of fns) seguro(fn());
}

window.addEventListener('pagehide', guardarPendientes);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') guardarPendientes();
});

const ALMACEN: Record<Exclude<Coleccion, 'ajustes'>, Parameters<typeof db.guardarVarios>[0]> = {
  ventas: 'ventas',
  productos: 'productos',
  categorias: 'categorias',
  insumos: 'insumos',
  movimientos: 'movimientos',
  turnos: 'turnos',
  espera: 'espera',
};

/** Guarda registros en este equipo y los pone en la cola para la caja principal */
async function persistir(coleccion: Exclude<Coleccion, 'ajustes'>, registros: { id: string }[]) {
  await db.guardarVarios(ALMACEN[coleccion], registros);
  await sincro.encolar(registros.map((r) => ({ coleccion, id: r.id, datos: r })));
}

async function eliminar(coleccion: Exclude<Coleccion, 'ajustes'>, ids: string[]) {
  await db.borrarVarios(ALMACEN[coleccion], ids);
  await sincro.encolar(ids.map((id) => ({ coleccion, id, datos: null, borrado: true })));
}

/** Movimientos que este equipo ya sumó al stock (los recibidos de una caja de emergencia): no se suman otra vez cuando la caja principal los reenvía */
const yaSumados = new Set<string>();

function porId<T extends { id: string }>(lista: T[]): Map<string, T> {
  return new Map(lista.map((x) => [x.id, x]));
}

function sumarItems(stock: Record<string, number>, items: ItemMovimiento[], signo = 1): Record<string, number> {
  const nuevo = { ...stock };
  for (const it of items) nuevo[it.insumoId] = Math.round(((nuevo[it.insumoId] ?? 0) + signo * it.cantidad) * 100) / 100;
  return nuevo;
}

export const useTienda = create<Estado>()((set, get) => {
  const guardarPedido = () => programar('pedido', () => db.kvGuardar('pedido', get().pedido));
  const guardarStock = () => programar('stock', () => db.kvGuardar('stock', get().stock));
  const guardarAjustesBD = () =>
    programar('ajustes', async () => {
      const a = get().ajustes;
      await db.kvGuardar('ajustes', a);
      await sincro.encolar([{ coleccion: 'ajustes', id: 'ajustes', datos: a }]);
    });
  const guardarDispositivoYa = () => guardarYa('dispositivo', () => db.kvGuardar('dispositivo', get().dispositivo));

  /** Revisa que alcancen los insumos "contados" para el pedido con un cambio extra */
  const alcanza = (lineas: LineaPedido[]): boolean => {
    const { productos, ajustes, insumos, stock } = get();
    const consumo = consumoDeLineas(lineas, productos, ajustes.gruposMod);
    const falta = faltantes(consumo, stock, porId(insumos));
    if (falta.length) {
      const f = falta[0];
      const hay = Math.max(0, stock[f.id] ?? 0);
      get().avisar(hay <= 0 ? `Se acabó: ${f.nombre}` : `No alcanza ${f.nombre} (quedan ${hay})`, 'error');
      return false;
    }
    return true;
  };

  const setPedido = (fn: (p: Pedido) => Pedido) => {
    set((s) => ({ pedido: fn(s.pedido) }));
    guardarPedido();
  };

  const actualizarVenta = (nueva: Venta) => {
    set((s) => ({ ventas: s.ventas.map((x) => (x.id === nueva.id ? nueva : x)), versionVentas: s.versionVentas + 1 }));
    seguro(persistir('ventas', [nueva]));
  };

  const guardarTurno = (t: TurnoCaja) => {
    set((s) => ({ turnos: s.turnos.some((x) => x.id === t.id) ? s.turnos.map((x) => (x.id === t.id ? t : x)) : [...s.turnos, t] }));
    seguro(persistir('turnos', [t]));
  };

  const crearMovimiento = (tipo: TipoMovimiento, items: ItemMovimiento[], nota: string, extra: Partial<Movimiento> = {}): Movimiento | null => {
    const limpios = items.filter((i) => i.cantidad !== 0);
    if (!limpios.length) return null;
    const { dispositivo } = get();
    const mov: Movimiento = { id: uid(), tipo, fecha: Date.now(), dispositivo: dispositivo.id, cajero: dispositivo.cajeroActual, nota, items: limpios, ...extra };
    set((s) => ({ stock: sumarItems(s.stock, limpios), versionVentas: s.versionVentas + 1 }));
    seguro(persistir('movimientos', [mov]));
    guardarStock();
    return mov;
  };

  /** Pasa el inventario por producto (versión anterior) a insumos con recetas */
  const migrarInventario = async (productos: Producto[]): Promise<{ productos: Producto[]; insumos: Insumo[] }> => {
    const base = insumosIniciales();
    const insumos = [...base.insumos];
    const stock = { ...base.stock };
    const recetas = recetasDeEjemplo();
    const nuevos = productos.map((p) => {
      if (Array.isArray(p.receta)) return p;
      let receta = recetas.get(p.id) ?? [];
      if (!receta.length && p.controlStock) {
        const ins: Insumo = { id: uid(), nombre: p.nombre, unidad: 'unid', stockMinimo: p.stockMinimo ?? 0, costo: 0, bloquear: true, orden: insumos.length + 1 };
        insumos.push(ins);
        receta = [{ insumoId: ins.id, cantidad: 1 }];
      }
      if (p.controlStock && receta.length === 1) stock[receta[0].insumoId] = p.stock ?? 0;
      const { controlStock: _a, stock: _b, stockMinimo: _c, ...resto } = p;
      return { ...resto, receta };
    });
    await db.guardarVarios('insumos', insumos);
    await db.guardarVarios('productos', nuevos);
    const mov: Movimiento = { id: uid(), tipo: 'inicial', fecha: Date.now(), dispositivo: get().dispositivo.id, cajero: '', nota: 'Inventario inicial de ejemplo', items: Object.entries(stock).map(([insumoId, cantidad]) => ({ insumoId, cantidad })), demo: true };
    await db.guardar('movimientos', mov);
    await db.kvGuardar('stock', await db.sumarStock());
    return { productos: nuevos, insumos };
  };

  const cargarTodo = async () => {
    // Equipo: identificador propio y ajustes de este equipo
    let dispositivo = await db.kvLeer<Dispositivo>('dispositivo');
    let ajustes = await db.kvLeer<Ajustes>('ajustes');
    let infoServidor: sincro.InfoServidor | null | undefined;

    if (!dispositivo) {
      dispositivo = dispositivoInicial(uid() + uid());
      // Versión anterior: estos datos estaban en los ajustes generales
      if (ajustes) {
        dispositivo = {
          ...dispositivo,
          siguienteNumero: ajustes.siguienteNumero ?? 1,
          anchoRecibo: ajustes.anchoRecibo ?? 80,
          imprimirAlCobrar: ajustes.imprimirAlCobrar ?? false,
          cajeroActual: ajustes.cajeroActual ?? dispositivo.cajeroActual,
        };
      }
      await db.kvGuardar('dispositivo', dispositivo);
    }
    set({ dispositivo });

    if (!ajustes) {
      // Primera vez en este equipo: ¿hay una caja principal con datos en la red?
      set({ mensajeCarga: 'Buscando la caja principal…' });
      infoServidor = await sincro.buscarServidor(2000);
      if (infoServidor && infoServidor.registros > 0) {
        set({ mensajeCarga: 'Descargando el menú y las ventas…' });
        // Si este equipo todavía no está enlazado, se pedirá el código y se descargará después
        await db.kvGuardar('inventarioListo', true);
        await sincro.iniciarSincro(infoServidor);
        ajustes = (await db.kvLeer<Ajustes>('ajustes')) ?? ajustesIniciales();
      } else {
        // Sin caja principal (o vacía): menú, inventario y ventas de ejemplo
        ajustes = ajustesIniciales();
        const productos = productosIniciales();
        const { insumos, stock } = insumosIniciales();
        const demo = ventasDemo(productos, ajustes);
        dispositivo = { ...dispositivo, siguienteNumero: demo.siguiente };
        await db.guardarVarios('categorias', CATEGORIAS);
        await db.guardarVarios('productos', productos);
        await db.guardarVarios('insumos', insumos);
        await db.guardar('movimientos', { id: uid(), tipo: 'inicial', fecha: Date.now(), dispositivo: dispositivo.id, cajero: '', nota: 'Inventario inicial de ejemplo', items: Object.entries(stock).map(([insumoId, cantidad]) => ({ insumoId, cantidad })), demo: true } satisfies Movimiento);
        await db.kvGuardar('stock', stock);
        await db.guardarVarios('ventas', demo.ventas);
        await db.kvGuardar('hayDemo', demo.ventas.length > 0);
        await db.kvGuardar('inventarioListo', true);
        await db.kvGuardar('ajustes', ajustes);
        await db.kvGuardar('dispositivo', dispositivo);
      }
    }

    // Migraciones de versiones anteriores
    if (ajustes.siguienteNumero !== undefined || ajustes.cajeroActual !== undefined) {
      const { siguienteNumero: _a, anchoRecibo: _b, imprimirAlCobrar: _c, cajeroActual: _d, ...limpio } = ajustes;
      ajustes = limpio;
      await db.kvGuardar('ajustes', ajustes);
    }
    ajustes = { ...ajustesIniciales(), ...ajustes, negocio: { ...ajustesIniciales().negocio, ...ajustes.negocio } };
    const esperaVieja = await db.kvLeer<Pedido[]>('enEspera');
    if (esperaVieja) {
      await db.guardarVarios('espera', esperaVieja);
      await db.kvBorrar('enEspera');
    }

    const corte = inicioDelDia() - DIAS_EN_MEMORIA * DIA;
    let [categorias, productos, insumos] = await Promise.all([db.leerTodo<Categoria>('categorias'), db.leerTodo<Producto>('productos'), db.leerTodo<Insumo>('insumos')]);
    if (!(await db.kvLeer<boolean>('inventarioListo')) && !insumos.length) {
      const m = await migrarInventario(productos);
      productos = m.productos;
      insumos = m.insumos;
      await db.kvGuardar('inventarioListo', true);
    }
    const ultimoPase = (await db.kvLeer<number>('ultimoPase')) ?? null;
    const [ventas, turnos, enEspera, hayDemoGuardado, ultimoRespaldo, pedidoGuardado, stockGuardado, dispActual] = await Promise.all([
      db.ventasEntre(corte, Infinity),
      db.turnosDesde(corte),
      db.leerTodo<Pedido>('espera'),
      db.kvLeer<boolean>('hayDemo'),
      db.kvLeer<number>('ultimoRespaldo'),
      db.kvLeer<Pedido>('pedido'),
      db.kvLeer<Record<string, number>>('stock'),
      db.kvLeer<Dispositivo>('dispositivo'),
    ]);
    dispositivo = { ...dispositivoInicial(dispositivo.id), ...(dispActual ?? dispositivo) };
    // Nunca repetir un número de comprobante en este equipo
    const mayor = await db.mayorNumero(dispositivo.punto);
    if (dispositivo.siguienteNumero <= mayor) dispositivo = { ...dispositivo, siguienteNumero: mayor + 1 };
    if (!ajustes.cajeros.includes(dispositivo.cajeroActual) && ajustes.cajeros.length) dispositivo = { ...dispositivo, cajeroActual: ajustes.cajeros[0] };
    await db.kvGuardar('dispositivo', dispositivo);

    categorias.sort((a, b) => a.orden - b.orden);
    productos.sort((a, b) => a.orden - b.orden);
    insumos.sort((a, b) => a.orden - b.orden);
    enEspera.sort((a, b) => a.creado - b.creado);
    ventas.sort((a, b) => a.fecha - b.fecha);
    set({
      cargado: true,
      ajustes,
      dispositivo,
      categorias,
      productos,
      insumos,
      stock: stockGuardado ?? (await db.sumarStock()),
      ventas,
      corte,
      turnos,
      hayDemo: hayDemoGuardado ?? ventas.some((v) => v.demo),
      ultimoRespaldo: ultimoRespaldo ?? null,
      ultimoPase,
      pedido: pedidoGuardado ?? pedidoVacio(),
      enEspera,
      versionVentas: get().versionVentas + 1,
    });
    void db.pedirAlmacenamientoPersistente();
    // Conexión con la caja principal en segundo plano (no demora la apertura)
    if (infoServidor === undefined) void sincro.iniciarSincro();
    else if (!infoServidor || infoServidor.registros === 0) void sincro.iniciarSincro(infoServidor);
    // Revisa el stock con calma, por si quedó algo a medias
    setTimeout(() => void get().recalcularStock(), 4000);
    if (!escuchandoHash) {
      escuchandoHash = true;
      window.addEventListener('hashchange', () => {
        set({ vista: vistaDesdeHash() });
        window.scrollTo(0, 0);
      });
    }
  };

  const recargar = async () => {
    guardarPendientes();
    set({ cargado: false });
    promesaInicio = null;
    await get().iniciar();
  };

  return {
    cargado: false,
    mensajeCarga: '',
    ajustes: ajustesIniciales(),
    dispositivo: dispositivoInicial('temporal'),
    categorias: [],
    productos: [],
    insumos: [],
    stock: {},
    ventas: [],
    corte: 0,
    versionVentas: 0,
    turnos: [],
    hayDemo: false,
    ultimoRespaldo: null,
    ultimoPase: null,
    hayActualizacion: false,
    red: { estado: 'buscando', pendientes: 0, ultimaSincro: null, direcciones: [] },
    verEnlace: true,
    enEspera: [],
    pedido: pedidoVacio(),
    vista: vistaDesdeHash(),
    avisos: [],
    confirmacion: null,
    impresion: null,

    iniciar: () => {
      if (!promesaInicio) promesaInicio = cargarTodo();
      return promesaInicio;
    },

    irA: (v) => {
      if (location.hash !== `#/${v}`) location.hash = `#/${v}`;
      set({ vista: v });
      window.scrollTo(0, 0);
    },

    avisar: (texto, tipo = 'ok') => {
      const id = uid();
      set((s) => ({ avisos: [...s.avisos.slice(-2), { id, texto, tipo }] }));
      setTimeout(() => set((s) => ({ avisos: s.avisos.filter((a) => a.id !== id) })), tipo === 'error' ? 4000 : 2600);
    },

    confirmar: (c) =>
      new Promise<boolean>((resolve) => {
        set({
          confirmacion: {
            ...c,
            resolver: (ok) => {
              set({ confirmacion: null });
              resolve(ok);
            },
          },
        });
      }),

    /* ───────── Pedido ───────── */

    agregar: (p, op = {}) => {
      const mods = op.mods ?? modsPorDefecto(p, get().ajustes.gruposMod);
      const nota = op.nota ?? '';
      const cantidad = op.cantidad ?? 1;
      const ped = get().pedido;
      const firma = firmaMods(mods);
      const igual = ped.lineas.find((l) => l.productoId === p.id && firmaMods(l.mods) === firma && l.nota === nota);
      const lineas = igual
        ? ped.lineas.map((l) => (l.uid === igual.uid ? { ...l, cantidad: l.cantidad + cantidad } : l))
        : [...ped.lineas, { uid: uid(), productoId: p.id, nombre: p.nombre, precioBase: p.precio, mods, nota, cantidad }];
      if (!alcanza(lineas)) return;
      setPedido((x) => ({ ...x, lineas }));
    },

    actualizarLinea: (id, cambios) => {
      const ped = get().pedido;
      const l = ped.lineas.find((x) => x.uid === id);
      if (!l) return;
      const lineas = ped.lineas.map((x) => (x.uid === id ? { ...x, ...cambios } : x));
      if ((cambios.cantidad !== undefined && cambios.cantidad > l.cantidad) || cambios.mods) {
        if (!alcanza(lineas)) return;
      }
      setPedido((x) => ({ ...x, lineas }));
    },

    cambiarCantidad: (id, delta) => {
      const ped = get().pedido;
      const lineas = ped.lineas.map((l) => (l.uid === id ? { ...l, cantidad: l.cantidad + delta } : l)).filter((l) => l.cantidad > 0);
      if (delta > 0 && !alcanza(lineas)) return;
      setPedido((x) => ({ ...x, lineas }));
    },

    quitarLinea: (id) => setPedido((ped) => ({ ...ped, lineas: ped.lineas.filter((l) => l.uid !== id) })),

    editarPedido: (cambios) => setPedido((ped) => ({ ...ped, ...cambios })),

    ponerDescuento: (d) => setPedido((ped) => ({ ...ped, descuento: d })),

    limpiarPedido: () => {
      set({ pedido: pedidoVacio() });
      guardarPedido();
    },

    ponerEnEspera: () => {
      const { pedido, dispositivo } = get();
      if (pedido.lineas.length === 0) return;
      const guardado: Pedido = { ...pedido, creado: Date.now(), dispositivo: dispositivo.id, nombreDispositivo: dispositivo.nombre };
      set((s) => ({ enEspera: [...s.enEspera.filter((x) => x.id !== guardado.id), guardado], pedido: pedidoVacio() }));
      seguro(persistir('espera', [guardado]));
      guardarYa('pedido', () => db.kvGuardar('pedido', get().pedido));
      get().avisar('Pedido guardado en espera', 'info');
    },

    retomar: (id) => {
      const { enEspera, pedido, dispositivo } = get();
      const elegido = enEspera.find((p) => p.id === id);
      if (!elegido) return;
      let resto = enEspera.filter((p) => p.id !== id);
      const aGuardar: Pedido[] = [];
      // Si había un pedido en curso, se guarda en espera para no perderlo
      if (pedido.lineas.length > 0) {
        const actual = { ...pedido, creado: Date.now(), dispositivo: dispositivo.id, nombreDispositivo: dispositivo.nombre };
        resto = [...resto, actual];
        aGuardar.push(actual);
      }
      set({ pedido: elegido, enEspera: resto });
      seguro(eliminar('espera', [id]));
      if (aGuardar.length) seguro(persistir('espera', aGuardar));
      guardarYa('pedido', () => db.kvGuardar('pedido', get().pedido));
    },

    borrarEspera: (id) => {
      set((s) => ({ enEspera: s.enEspera.filter((p) => p.id !== id) }));
      seguro(eliminar('espera', [id]));
    },

    cobrar: (pago, cliente) => {
      const { pedido, ajustes, productos, dispositivo, turnos } = get();
      // Protección contra doble toque: un pedido vacío nunca se cobra
      if (pedido.lineas.length === 0) return null;
      const totales = calcularTotales(pedido, ajustes);
      const consumo = consumoDeLineas(pedido.lineas, productos, ajustes.gruposMod);
      const turno = turnos.find((t) => t.dispositivo === dispositivo.id && t.estado === 'abierta');
      const venta: Venta = {
        id: uid(),
        numero: dispositivo.siguienteNumero,
        punto: dispositivo.punto,
        fecha: Date.now(),
        cajero: dispositivo.cajeroActual,
        dispositivo: dispositivo.id,
        turnoId: turno?.id,
        tipo: pedido.tipo,
        cliente: cliente.nombre.trim() || pedido.cliente.trim(),
        clienteDoc: cliente.doc.trim(),
        clienteEmail: cliente.email.trim(),
        mesa: pedido.mesa.trim(),
        lineas: pedido.lineas,
        descuento: pedido.descuento,
        nota: pedido.nota,
        totales,
        pago: { ...pago, cambio: r2(pago.cambio) },
        estado: 'pagado',
        preparacion: 'preparando',
        consumo: [...consumo].map(([insumoId, cantidad]) => ({ insumoId, cantidad })),
      };
      set((s) => ({
        ventas: [...s.ventas, venta],
        dispositivo: { ...s.dispositivo, siguienteNumero: s.dispositivo.siguienteNumero + 1 },
        pedido: pedidoVacio(),
        versionVentas: s.versionVentas + 1,
      }));
      // Lo importante se guarda de inmediato: la venta, la numeración y el carrito vacío
      seguro(persistir('ventas', [venta]));
      guardarDispositivoYa();
      guardarYa('pedido', () => db.kvGuardar('pedido', get().pedido));
      // Descuenta los insumos
      if (venta.consumo?.length) crearMovimiento('venta', venta.consumo.map((c) => ({ insumoId: c.insumoId, cantidad: -c.cantidad })), `Venta ${venta.punto}-${venta.numero}`, { ventaId: venta.id });
      return venta;
    },

    anularVenta: async (v, motivo) => {
      if (v.estado === 'anulado') return;
      const nueva: Venta = { ...v, estado: 'anulado', motivoAnulacion: motivo };
      actualizarVenta(nueva);
      // Devuelve los insumos que se gastaron
      if (!v.demo && v.consumo?.length) crearMovimiento('anulacion', v.consumo, `Anulación ${v.punto ?? ''}-${v.numero}`, { ventaId: v.id });
      get().avisar(`Venta #${String(v.numero).padStart(6, '0')} anulada`, 'info');
    },

    cambiarPreparacion: (v, estado) => actualizarVenta({ ...v, preparacion: estado }),

    imprimir: (i) => {
      set({ impresion: i });
      setTimeout(() => window.print(), 80);
    },

    imprimirVenta: (v) => get().imprimir({ tipo: 'venta', venta: v }),

    /* ───────── Caja ───────── */

    abrirCaja: (fondo) => {
      const { dispositivo } = get();
      const turno: TurnoCaja = {
        id: uid(),
        punto: dispositivo.punto,
        dispositivo: dispositivo.id,
        nombreDispositivo: dispositivo.nombre,
        abiertoPor: dispositivo.cajeroActual,
        apertura: Date.now(),
        fondoInicial: r2(fondo),
        movimientos: [],
        estado: 'abierta',
      };
      guardarTurno(turno);
      get().avisar('Caja abierta', 'ok');
      return turno;
    },

    movimientoCaja: (tipo, monto, motivo) => {
      const { turnos, dispositivo } = get();
      const t = turnos.find((x) => x.dispositivo === dispositivo.id && x.estado === 'abierta');
      if (!t) return;
      const mv: MovimientoCaja = { id: uid(), tipo, monto: r2(monto), motivo, fecha: Date.now(), cajero: dispositivo.cajeroActual };
      guardarTurno({ ...t, movimientos: [...t.movimientos, mv] });
      get().avisar(tipo === 'retiro' ? 'Retiro registrado' : 'Ingreso registrado', 'info');
    },

    cerrarCaja: (contado, desglose, nota) => {
      const { turnos, dispositivo, ventas } = get();
      const t = turnos.find((x) => x.dispositivo === dispositivo.id && x.estado === 'abierta');
      if (!t) return null;
      const resumen = resumenTurno(t, ventas);
      const cerrado: TurnoCaja = {
        ...t,
        estado: 'cerrada',
        cierre: { fecha: Date.now(), cerradoPor: dispositivo.cajeroActual, contado: r2(contado), diferencia: r2(contado - resumen.esperado), nota, desglose, resumen },
      };
      guardarTurno(cerrado);
      return cerrado;
    },

    /* ───────── Inventario ───────── */

    guardarInsumo: (i, stockInicial) => {
      const existe = get().insumos.some((x) => x.id === i.id);
      set((s) => ({ insumos: (existe ? s.insumos.map((x) => (x.id === i.id ? i : x)) : [...s.insumos, i]).sort((a, b) => a.orden - b.orden) }));
      seguro(persistir('insumos', [i]));
      if (!existe && stockInicial) crearMovimiento('inicial', [{ insumoId: i.id, cantidad: stockInicial, costo: i.costo }], 'Stock inicial');
    },

    borrarInsumo: (id) => {
      set((s) => ({ insumos: s.insumos.filter((x) => x.id !== id) }));
      seguro(eliminar('insumos', [id]));
    },

    registrarMovimiento: (tipo, items, nota) => {
      // Las compras actualizan el costo por unidad del insumo
      if (tipo === 'compra') {
        const cambiados: Insumo[] = [];
        const insumos = get().insumos.map((ins) => {
          const it = items.find((x) => x.insumoId === ins.id && x.costo !== undefined && x.costo > 0);
          if (!it) return ins;
          const n = { ...ins, costo: it.costo! };
          cambiados.push(n);
          return n;
        });
        if (cambiados.length) {
          set({ insumos });
          seguro(persistir('insumos', cambiados));
        }
      }
      crearMovimiento(tipo, items, nota);
    },

    recalcularStock: async () => {
      const real = await db.sumarStock();
      const actual = get().stock;
      const claves = new Set([...Object.keys(real), ...Object.keys(actual)]);
      const distinto = [...claves].some((k) => Math.abs((real[k] ?? 0) - (actual[k] ?? 0)) > 0.001);
      if (distinto) {
        set({ stock: real });
        await db.kvGuardar('stock', real);
      }
    },

    /* ───────── Menú y ajustes ───────── */

    guardarProducto: async (p) => {
      const existe = get().productos.some((x) => x.id === p.id);
      set((s) => ({ productos: existe ? s.productos.map((x) => (x.id === p.id ? p : x)) : [...s.productos, p] }));
      await persistir('productos', [p]).catch(errorAlGuardar);
    },

    borrarProducto: async (id) => {
      set((s) => ({ productos: s.productos.filter((x) => x.id !== id) }));
      await eliminar('productos', [id]).catch(errorAlGuardar);
    },

    guardarCategoria: async (c) => {
      const existe = get().categorias.some((x) => x.id === c.id);
      set((s) => ({
        categorias: (existe ? s.categorias.map((x) => (x.id === c.id ? c : x)) : [...s.categorias, c]).sort((a, b) => a.orden - b.orden),
      }));
      await persistir('categorias', [c]).catch(errorAlGuardar);
    },

    borrarCategoria: async (id) => {
      if (get().productos.some((p) => p.categoriaId === id)) return false;
      set((s) => ({ categorias: s.categorias.filter((x) => x.id !== id) }));
      await eliminar('categorias', [id]).catch(errorAlGuardar);
      return true;
    },

    guardarAjustes: (cambios) => {
      set({ ajustes: { ...get().ajustes, ...cambios } });
      guardarAjustesBD();
    },

    guardarDispositivo: (cambios) => {
      set({ dispositivo: { ...get().dispositivo, ...cambios } });
      guardarDispositivoYa();
    },

    /* ───────── Sincronización ───────── */

    aplicarRemotos: (cambios, completo) => {
      if (!cambios.length) return;
      const s = get();
      const mapas = {
        productos: porId(s.productos),
        categorias: porId(s.categorias),
        insumos: porId(s.insumos),
        turnos: porId(s.turnos),
        espera: porId(s.enEspera),
        ventas: null as Map<string, Venta> | null,
      };
      let ajustes = s.ajustes;
      let stock = s.stock;
      let tocoVentas = false;
      const miId = s.dispositivo.id;
      for (const c of cambios) {
        switch (c.coleccion) {
          case 'ajustes':
            if (!c.borrado && c.datos) ajustes = { ...ajustes, ...(c.datos as Ajustes) };
            break;
          case 'ventas': {
            mapas.ventas ??= porId(s.ventas);
            tocoVentas = true;
            if (c.borrado) mapas.ventas.delete(c.id);
            else if ((c.datos as Venta).fecha >= s.corte) mapas.ventas.set(c.id, c.datos as Venta);
            break;
          }
          case 'movimientos':
            tocoVentas = true;
            // Los movimientos propios ya se sumaron al crearlos
            if (!completo && !c.borrado && (c.datos as Movimiento).dispositivo !== miId && !yaSumados.has(c.id)) stock = sumarItems(stock, (c.datos as Movimiento).items);
            if (c.borrado) setTimeout(() => void get().recalcularStock(), 500);
            break;
          default: {
            const m = mapas[c.coleccion as 'productos' | 'categorias' | 'insumos' | 'turnos' | 'espera'] as Map<string, unknown>;
            if (c.borrado) m.delete(c.id);
            else m.set(c.id, c.datos);
          }
        }
      }
      // Si el pedido que tengo abierto lo retomó otro equipo, no se toca (es mi copia)
      set({
        ajustes,
        stock,
        productos: [...mapas.productos.values()].sort((a, b) => a.orden - b.orden),
        categorias: [...mapas.categorias.values()].sort((a, b) => a.orden - b.orden),
        insumos: [...mapas.insumos.values()].sort((a, b) => a.orden - b.orden),
        turnos: [...mapas.turnos.values()],
        enEspera: [...mapas.espera.values()].sort((a, b) => a.creado - b.creado),
        ...(mapas.ventas ? { ventas: [...mapas.ventas.values()].sort((a, b) => a.fecha - b.fecha) } : {}),
        ...(tocoVentas ? { versionVentas: s.versionVentas + 1 } : {}),
      });
      if (stock !== s.stock) guardarStock();
    },

    /** Primera vez con una caja principal vacía: se suben todos los datos de este equipo */
    subirTodo: async () => {
      guardarPendientes();
      const [productos, categorias, insumos, movimientos, turnos, espera, ventas, ajustes] = await Promise.all([
        db.leerTodo<Producto>('productos'),
        db.leerTodo<Categoria>('categorias'),
        db.leerTodo<Insumo>('insumos'),
        db.leerTodo<Movimiento>('movimientos'),
        db.leerTodo<TurnoCaja>('turnos'),
        db.leerTodo<Pedido>('espera'),
        db.leerTodo<Venta>('ventas'),
        db.kvLeer<Ajustes>('ajustes'),
      ]);
      const lotes: [Coleccion, { id: string }[]][] = [
        ['categorias', categorias],
        ['productos', productos],
        ['insumos', insumos],
        ['movimientos', movimientos],
        ['turnos', turnos],
        ['espera', espera],
        ['ventas', ventas],
      ];
      if (ajustes) await sincro.encolar([{ coleccion: 'ajustes', id: 'ajustes', datos: ajustes }]);
      for (const [coleccion, lista] of lotes) {
        for (let i = 0; i < lista.length; i += 500) await sincro.encolar(lista.slice(i, i + 500).map((r) => ({ coleccion, id: r.id, datos: r })));
      }
      await db.kvGuardar('hayDemo', ventas.some((v) => v.demo));
    },

    /** Equipo nuevo en una caja principal con datos: se descarga todo; lo propio (no de ejemplo) se conserva */
    adoptarServidor: async () => {
      guardarPendientes();
      const [ventas, movimientos, turnos, espera, dispositivo, pedido, llave] = await Promise.all([
        db.leerTodo<Venta>('ventas'),
        db.leerTodo<Movimiento>('movimientos'),
        db.leerTodo<TurnoCaja>('turnos'),
        db.leerTodo<Pedido>('espera'),
        db.kvLeer<Dispositivo>('dispositivo'),
        db.kvLeer<Pedido>('pedido'),
        db.kvLeer<string>('llave'),
      ]);
      const propias = ventas.filter((v) => !v.demo);
      const movsPropios = movimientos.filter((m) => !m.demo);
      await db.vaciarTodo();
      if (dispositivo) await db.kvGuardar('dispositivo', dispositivo);
      if (pedido) await db.kvGuardar('pedido', pedido);
      if (llave) await db.kvGuardar('llave', llave);
      await db.kvGuardar('inventarioListo', true);
      set({ productos: [], categorias: [], insumos: [], ventas: [], turnos: [], enEspera: [], stock: {} });
      await sincro.bajar();
      const lotes: [Exclude<Coleccion, 'ajustes'>, { id: string }[]][] = [
        ['ventas', propias],
        ['movimientos', movsPropios],
        ['turnos', turnos],
        ['espera', espera],
      ];
      for (const [coleccion, lista] of lotes) if (lista.length) await persistir(coleccion, lista);
      const hayDemo = (await db.idsDemo('ventas')).length > 0;
      await db.kvGuardar('hayDemo', hayDemo);
      if (get().cargado) await recargar();
    },

    /* ───────── Datos ───────── */

    borrarVentasDemo: async () => {
      const ids = await db.idsDemo('ventas');
      for (let i = 0; i < ids.length; i += 500) await eliminar('ventas', ids.slice(i, i + 500));
      await db.kvGuardar('hayDemo', false);
      const { dispositivo } = get();
      const mayor = await db.mayorNumero(dispositivo.punto);
      set((s) => ({
        ventas: s.ventas.filter((v) => !v.demo),
        hayDemo: false,
        dispositivo: { ...s.dispositivo, siguienteNumero: mayor + 1 },
        versionVentas: s.versionVentas + 1,
      }));
      guardarDispositivoYa();
    },

    borrarTodasLasVentas: async () => {
      const ids = (await db.leerTodo<Venta>('ventas')).map((v) => v.id);
      for (let i = 0; i < ids.length; i += 500) await eliminar('ventas', ids.slice(i, i + 500));
      await db.kvGuardar('hayDemo', false);
      set((s) => ({ ventas: [], hayDemo: false, dispositivo: { ...s.dispositivo, siguienteNumero: 1 }, versionVentas: s.versionVentas + 1 }));
      guardarDispositivoYa();
    },

    restablecerTodo: async () => {
      pendientes.clear();
      const dispositivo = get().dispositivo;
      const llave = await db.kvLeer<string>('llave');
      sincro.desactivar();
      await db.vaciarTodo();
      // Se conserva la identidad del equipo (su punto de emisión y su enlace) para no repetir números
      await db.kvGuardar('dispositivo', { ...dispositivo, siguienteNumero: 1 });
      if (llave) await db.kvGuardar('llave', llave);
      await recargar();
    },

    exportarRespaldo: async () => {
      guardarPendientes();
      const { ajustes, dispositivo } = get();
      const [categorias, productos, insumos, movimientos, turnos, espera, ventas] = await Promise.all([
        db.leerTodo<Categoria>('categorias'),
        db.leerTodo<Producto>('productos'),
        db.leerTodo<Insumo>('insumos'),
        db.leerTodo<Movimiento>('movimientos'),
        db.leerTodo<TurnoCaja>('turnos'),
        db.leerTodo<Pedido>('espera'),
        db.leerTodo<Venta>('ventas'),
      ]);
      const ahora = Date.now();
      await db.kvGuardar('ultimoRespaldo', ahora);
      set({ ultimoRespaldo: ahora });
      return JSON.stringify({ app: 'cafeteria-pos', version: 3, fecha: new Date(ahora).toISOString(), equipo: dispositivo.nombre, ajustes, categorias, productos, insumos, movimientos, turnos, enEspera: espera, ventas });
    },

    importarRespaldo: async (json) => {
      // Se carga solo cuando hace falta (no pesa en la apertura de la app)
      const { leerRespaldo, ventasPropias } = await import('./emergencia');
      const d = leerRespaldo(json);
      const ventas: Venta[] = d.ventas.map((v) => ({ ...v, punto: v.punto ?? '001' }));
      const dispositivo = get().dispositivo;
      guardarPendientes();
      // La caja de emergencia conserva lo que vendió (todavía tiene que pasarlo a la caja)
      const propios = dispositivo.emergencia ? await ventasPropias(dispositivo) : null;
      pendientes.clear();
      const servidorId = await db.kvLeer<string>('servidorId');
      const seq = await db.kvLeer<number>('seqServidor');
      const llave = await db.kvLeer<string>('llave');
      const ultimoPase = await db.kvLeer<number>('ultimoPase');
      await db.vaciarTodo();
      await db.kvGuardar('dispositivo', dispositivo);
      if (llave) await db.kvGuardar('llave', llave);
      if (servidorId) await db.kvGuardar('servidorId', servidorId);
      if (seq) await db.kvGuardar('seqServidor', seq);
      if (ultimoPase) await db.kvGuardar('ultimoPase', ultimoPase);
      await db.kvGuardar('ajustes', d.ajustes);
      await db.kvGuardar('hayDemo', ventas.some((v) => v.demo));
      await db.kvGuardar('ultimoRespaldo', Date.now());
      await db.guardarVarios('categorias', d.categorias);
      await db.guardarVarios('productos', d.productos);
      await db.guardarVarios('espera', d.enEspera);
      await db.guardarVarios('ventas', ventas);
      if (d.insumos) {
        await db.guardarVarios('insumos', d.insumos);
        await db.guardarVarios('movimientos', d.movimientos);
        await db.guardarVarios('turnos', d.turnos);
        await db.kvGuardar('inventarioListo', true);
      }
      if (propios) {
        await db.guardarVarios('ventas', propios.ventas);
        await db.guardarVarios('movimientos', propios.movimientos);
        await db.guardarVarios('turnos', propios.turnos);
      }
      await db.kvGuardar('stock', await db.sumarStock());
      // Conectado a una caja principal: el respaldo también se le envía
      if (sincro.sincroActiva()) await get().subirTodo();
      await recargar();
    },

    /* ───────── Caja de emergencia ───────── */

    activarEmergencia: async ({ punto, nombre, respaldo }) => {
      const mayor = await db.mayorNumero(punto);
      set((s) => ({ dispositivo: { ...s.dispositivo, emergencia: true, punto, nombre: nombre.trim() || 'Caja de emergencia', siguienteNumero: mayor + 1 } }));
      await db.kvGuardar('dispositivo', get().dispositivo);
      if (respaldo) await get().importarRespaldo(respaldo);
      else if (get().hayDemo) await get().borrarVentasDemo();
    },

    salirDeEmergencia: () => {
      set((s) => ({ dispositivo: { ...s.dispositivo, emergencia: false } }));
      guardarDispositivoYa();
    },

    marcarPase: async () => {
      const ahora = Date.now();
      await db.kvGuardar('ultimoPase', ahora);
      set({ ultimoPase: ahora });
    },

    /** La caja recibe las ventas de un equipo de emergencia (y las comparte con los demás equipos) */
    recibirPase: async (a) => {
      guardarPendientes();
      if (a.ventas.length) await persistir('ventas', a.ventas);
      if (a.turnos.length) await persistir('turnos', a.turnos);
      if (a.movimientos.length) {
        for (const m of a.movimientos) yaSumados.add(m.id);
        await persistir('movimientos', a.movimientos);
      }
      set((s) => {
        const ventas = porId(s.ventas);
        for (const v of a.ventas) if (v.fecha >= s.corte) ventas.set(v.id, v);
        const turnos = porId(s.turnos);
        for (const x of a.turnos) turnos.set(x.id, x);
        let stock = s.stock;
        for (const m of a.movimientos) stock = sumarItems(stock, m.items);
        return { ventas: [...ventas.values()].sort((x, y) => x.fecha - y.fecha), turnos: [...turnos.values()], stock, versionVentas: s.versionVentas + 1 };
      });
      guardarStock();
    },
  };
});

/** Insumos bajos o agotados (para la campana de avisos) */
export function alertasStock(insumos: Insumo[], stock: Record<string, number>): Insumo[] {
  return insumos.filter((i) => (stock[i.id] ?? 0) <= i.stockMinimo);
}

/** ¿Se puede vender al menos una unidad de este producto? (insumos contados) */
export function estaAgotado(p: Producto, insumos: Map<string, Insumo>, stock: Record<string, number>): boolean {
  if (!p.disponible) return true;
  for (const r of p.receta ?? []) {
    const ins = insumos.get(r.insumoId);
    if (ins?.bloquear && (stock[r.insumoId] ?? 0) < r.cantidad - 1e-9) return true;
  }
  return false;
}

/** ¿Algún insumo de la receta está en o por debajo del mínimo? */
export function insumoBajo(p: Producto, insumos: Map<string, Insumo>, stock: Record<string, number>): Insumo | null {
  for (const r of p.receta ?? []) {
    const ins = insumos.get(r.insumoId);
    if (ins && (stock[r.insumoId] ?? 0) <= ins.stockMinimo) return ins;
  }
  return null;
}

export function turnoAbierto(s: { turnos: TurnoCaja[]; dispositivo: Dispositivo }): TurnoCaja | null {
  return s.turnos.find((t) => t.dispositivo === s.dispositivo.id && t.estado === 'abierta') ?? null;
}
