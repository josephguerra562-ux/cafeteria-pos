import { create } from 'zustand';
import * as db from './db';
import { calcularTotales, inicioDelDia, r2, uid } from './calculos';
import { ajustesIniciales, CATEGORIAS, productosIniciales } from '../data/semilla';
import { ventasDemo } from '../data/demo';
import type { Ajustes, Categoria, Descuento, EstadoPreparacion, GrupoMod, LineaPedido, Pago, Pedido, Producto, SeleccionMod, Venta, Vista } from './tipos';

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

interface Estado {
  cargado: boolean;
  ajustes: Ajustes;
  categorias: Categoria[];
  productos: Producto[];
  /** Solo las ventas recientes (desde `corte`) */
  ventas: Venta[];
  corte: number;
  /** Cambia cada vez que se modifica alguna venta (para recargar listas antiguas) */
  versionVentas: number;
  mayorNumero: number;
  hayDemo: boolean;
  ultimoRespaldo: number | null;
  hayActualizacion: boolean;
  enEspera: Pedido[];
  pedido: Pedido;
  vista: Vista;
  avisos: Aviso[];
  confirmacion: Confirmacion | null;
  ventaParaImprimir: Venta | null;
  cierreParaImprimir: { ventas: Venta[]; titulo: string } | null;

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
  imprimirVenta: (v: Venta) => void;
  imprimirCierre: (ventas: Venta[], titulo: string) => void;

  guardarProducto: (p: Producto) => Promise<void>;
  borrarProducto: (id: string) => Promise<void>;
  guardarCategoria: (c: Categoria) => Promise<void>;
  borrarCategoria: (id: string) => Promise<boolean>;
  guardarAjustes: (cambios: Partial<Ajustes>) => void;

  borrarVentasDemo: () => Promise<void>;
  borrarTodasLasVentas: () => Promise<void>;
  restablecerTodo: () => Promise<void>;
  exportarRespaldo: () => Promise<string>;
  importarRespaldo: (json: string) => Promise<void>;
}

let escuchandoHash = false;
let promesaInicio: Promise<void> | null = null;
const VISTAS: Vista[] = ['vender', 'pedidos', 'productos', 'reportes', 'ajustes'];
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

export const useTienda = create<Estado>()((set, get) => {
  const guardarPedido = () => programar('pedido', () => db.kvGuardar('pedido', get().pedido));
  const guardarEspera = () => programar('enEspera', () => db.kvGuardar('enEspera', get().enEspera));
  const guardarAjustesBD = () => programar('ajustes', () => db.kvGuardar('ajustes', get().ajustes));

  /** Revisa que haya unidades suficientes de un producto con control de stock */
  const hayStock = (productoId: string, extra: number): boolean => {
    const p = get().productos.find((x) => x.id === productoId);
    if (!p || !p.controlStock) return true;
    const enCarrito = get().pedido.lineas.filter((l) => l.productoId === productoId).reduce((s, l) => s + l.cantidad, 0);
    if (enCarrito + extra > p.stock) {
      get().avisar(p.stock <= 0 ? `${p.nombre} está agotado` : `Solo quedan ${p.stock} de ${p.nombre}`, 'error');
      return false;
    }
    return true;
  };

  const setPedido = (fn: (p: Pedido) => Pedido) => {
    set((s) => ({ pedido: fn(s.pedido) }));
    guardarPedido();
  };

  /** Reemplaza una venta en memoria (si está) y la guarda */
  const actualizarVenta = (nueva: Venta) => {
    set((s) => ({ ventas: s.ventas.map((x) => (x.id === nueva.id ? nueva : x)), versionVentas: s.versionVentas + 1 }));
    seguro(db.guardar('ventas', nueva));
  };

  const cargarTodo = async () => {
    let ajustes = await db.kvLeer<Ajustes>('ajustes');
    let categorias = await db.leerTodo<Categoria>('categorias');
    let productos = await db.leerTodo<Producto>('productos');
    const corte = inicioDelDia() - DIAS_EN_MEMORIA * DIA;
    if (!ajustes) {
      // Primera vez: menú y ventas de ejemplo
      ajustes = ajustesIniciales();
      categorias = CATEGORIAS;
      productos = productosIniciales();
      const demo = ventasDemo(productos, ajustes);
      ajustes.siguienteNumero = demo.siguiente;
      await db.guardarVarios('categorias', categorias);
      await db.guardarVarios('productos', productos);
      await db.guardarVarios('ventas', demo.ventas);
      await db.kvGuardar('hayDemo', demo.ventas.length > 0);
      await db.kvGuardar('ajustes', ajustes);
    } else {
      // Completa campos nuevos si la versión guardada es anterior
      ajustes = { ...ajustesIniciales(), ...ajustes, negocio: { ...ajustesIniciales().negocio, ...ajustes.negocio } };
    }
    const [ventas, mayorNumero, hayDemoGuardado, ultimoRespaldo, pedidoGuardado, enEsperaGuardado] = await Promise.all([
      db.ventasEntre(corte, Infinity),
      db.mayorNumero(),
      db.kvLeer<boolean>('hayDemo'),
      db.kvLeer<number>('ultimoRespaldo'),
      db.kvLeer<Pedido>('pedido'),
      db.kvLeer<Pedido[]>('enEspera'),
    ]);
    // Nunca repetir un número de comprobante
    if (ajustes.siguienteNumero <= mayorNumero) ajustes.siguienteNumero = mayorNumero + 1;
    categorias.sort((a, b) => a.orden - b.orden);
    productos.sort((a, b) => a.orden - b.orden);
    set({
      cargado: true,
      ajustes,
      categorias,
      productos,
      ventas,
      corte,
      mayorNumero,
      hayDemo: hayDemoGuardado ?? ventas.some((v) => v.demo),
      ultimoRespaldo: ultimoRespaldo ?? null,
      pedido: pedidoGuardado ?? pedidoVacio(),
      enEspera: enEsperaGuardado ?? [],
      versionVentas: get().versionVentas + 1,
    });
    void db.pedirAlmacenamientoPersistente();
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
    ajustes: ajustesIniciales(),
    categorias: [],
    productos: [],
    ventas: [],
    corte: 0,
    versionVentas: 0,
    mayorNumero: 0,
    hayDemo: false,
    ultimoRespaldo: null,
    hayActualizacion: false,
    enEspera: [],
    pedido: pedidoVacio(),
    vista: vistaDesdeHash(),
    avisos: [],
    confirmacion: null,
    ventaParaImprimir: null,
    cierreParaImprimir: null,

    iniciar: () => {
      // Evita que se ejecute dos veces a la vez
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

    agregar: (p, op = {}) => {
      const mods = op.mods ?? modsPorDefecto(p, get().ajustes.gruposMod);
      const nota = op.nota ?? '';
      const cantidad = op.cantidad ?? 1;
      if (!hayStock(p.id, cantidad)) return;
      setPedido((ped) => {
        const firma = firmaMods(mods);
        const igual = ped.lineas.find((l) => l.productoId === p.id && firmaMods(l.mods) === firma && l.nota === nota);
        if (igual) {
          return { ...ped, lineas: ped.lineas.map((l) => (l.uid === igual.uid ? { ...l, cantidad: l.cantidad + cantidad } : l)) };
        }
        const linea: LineaPedido = { uid: uid(), productoId: p.id, nombre: p.nombre, precioBase: p.precio, mods, nota, cantidad };
        return { ...ped, lineas: [...ped.lineas, linea] };
      });
    },

    actualizarLinea: (id, cambios) => {
      const l = get().pedido.lineas.find((x) => x.uid === id);
      if (!l) return;
      if (cambios.cantidad !== undefined && cambios.cantidad > l.cantidad && !hayStock(l.productoId, cambios.cantidad - l.cantidad)) return;
      setPedido((ped) => ({ ...ped, lineas: ped.lineas.map((x) => (x.uid === id ? { ...x, ...cambios } : x)) }));
    },

    cambiarCantidad: (id, delta) => {
      const linea = get().pedido.lineas.find((l) => l.uid === id);
      if (!linea) return;
      if (delta > 0 && !hayStock(linea.productoId, delta)) return;
      setPedido((ped) => ({
        ...ped,
        lineas: ped.lineas.map((l) => (l.uid === id ? { ...l, cantidad: l.cantidad + delta } : l)).filter((l) => l.cantidad > 0),
      }));
    },

    quitarLinea: (id) => setPedido((ped) => ({ ...ped, lineas: ped.lineas.filter((l) => l.uid !== id) })),

    editarPedido: (cambios) => setPedido((ped) => ({ ...ped, ...cambios })),

    ponerDescuento: (d) => setPedido((ped) => ({ ...ped, descuento: d })),

    limpiarPedido: () => {
      set({ pedido: pedidoVacio() });
      guardarPedido();
    },

    ponerEnEspera: () => {
      const { pedido } = get();
      if (pedido.lineas.length === 0) return;
      set((s) => ({ enEspera: [...s.enEspera, { ...pedido, creado: Date.now() }], pedido: pedidoVacio() }));
      guardarYa('enEspera', () => db.kvGuardar('enEspera', get().enEspera));
      guardarYa('pedido', () => db.kvGuardar('pedido', get().pedido));
      get().avisar('Pedido guardado en espera', 'info');
    },

    retomar: (id) => {
      const { enEspera, pedido } = get();
      const elegido = enEspera.find((p) => p.id === id);
      if (!elegido) return;
      let resto = enEspera.filter((p) => p.id !== id);
      // Si había un pedido en curso, se guarda en espera para no perderlo
      if (pedido.lineas.length > 0) resto = [...resto, { ...pedido, creado: Date.now() }];
      set({ pedido: elegido, enEspera: resto });
      guardarYa('enEspera', () => db.kvGuardar('enEspera', get().enEspera));
      guardarYa('pedido', () => db.kvGuardar('pedido', get().pedido));
    },

    borrarEspera: (id) => {
      set((s) => ({ enEspera: s.enEspera.filter((p) => p.id !== id) }));
      guardarEspera();
    },

    cobrar: (pago, cliente) => {
      const { pedido, ajustes, productos } = get();
      // Protección contra doble toque: un pedido vacío nunca se cobra
      if (pedido.lineas.length === 0) return null;
      const totales = calcularTotales(pedido, ajustes);
      const venta: Venta = {
        id: uid(),
        numero: ajustes.siguienteNumero,
        fecha: Date.now(),
        cajero: ajustes.cajeroActual,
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
      };
      // Descuenta stock de los productos que lo controlan
      const vendidos = new Map<string, number>();
      for (const l of pedido.lineas) vendidos.set(l.productoId, (vendidos.get(l.productoId) ?? 0) + l.cantidad);
      const cambiados: Producto[] = [];
      const nuevosProductos = productos.map((p) => {
        const n = vendidos.get(p.id);
        if (!n || !p.controlStock) return p;
        const np = { ...p, stock: Math.max(0, p.stock - n) };
        cambiados.push(np);
        return np;
      });
      const nuevosAjustes = { ...ajustes, siguienteNumero: ajustes.siguienteNumero + 1 };
      set((s) => ({
        ventas: [...s.ventas, venta],
        productos: nuevosProductos,
        ajustes: nuevosAjustes,
        pedido: pedidoVacio(),
        mayorNumero: Math.max(s.mayorNumero, venta.numero),
        versionVentas: s.versionVentas + 1,
      }));
      // Lo importante se guarda de inmediato (no espera): la venta, el stock, la numeración y el carrito vacío
      seguro(db.guardar('ventas', venta));
      if (cambiados.length) seguro(db.guardarVarios('productos', cambiados));
      guardarYa('ajustes', () => db.kvGuardar('ajustes', get().ajustes));
      guardarYa('pedido', () => db.kvGuardar('pedido', get().pedido));
      return venta;
    },

    anularVenta: async (v, motivo) => {
      if (v.estado === 'anulado') return;
      const nueva: Venta = { ...v, estado: 'anulado', motivoAnulacion: motivo };
      // Devuelve el stock
      const devueltos = new Map<string, number>();
      for (const l of v.lineas) devueltos.set(l.productoId, (devueltos.get(l.productoId) ?? 0) + l.cantidad);
      const cambiados: Producto[] = [];
      const productos = get().productos.map((p) => {
        const n = devueltos.get(p.id);
        if (!n || !p.controlStock || v.demo) return p;
        const np = { ...p, stock: p.stock + n };
        cambiados.push(np);
        return np;
      });
      set({ productos });
      actualizarVenta(nueva);
      if (cambiados.length) seguro(db.guardarVarios('productos', cambiados));
      get().avisar(`Venta #${String(v.numero).padStart(6, '0')} anulada`, 'info');
    },

    cambiarPreparacion: (v, estado) => actualizarVenta({ ...v, preparacion: estado }),

    imprimirVenta: (v) => {
      set({ ventaParaImprimir: v, cierreParaImprimir: null });
      setTimeout(() => window.print(), 80);
    },

    imprimirCierre: (ventas, titulo) => {
      set({ cierreParaImprimir: { ventas, titulo }, ventaParaImprimir: null });
      setTimeout(() => window.print(), 80);
    },

    guardarProducto: async (p) => {
      const existe = get().productos.some((x) => x.id === p.id);
      set((s) => ({ productos: existe ? s.productos.map((x) => (x.id === p.id ? p : x)) : [...s.productos, p] }));
      await db.guardar('productos', p).catch(errorAlGuardar);
    },

    borrarProducto: async (id) => {
      set((s) => ({ productos: s.productos.filter((x) => x.id !== id) }));
      await db.borrar('productos', id).catch(errorAlGuardar);
    },

    guardarCategoria: async (c) => {
      const existe = get().categorias.some((x) => x.id === c.id);
      set((s) => ({
        categorias: (existe ? s.categorias.map((x) => (x.id === c.id ? c : x)) : [...s.categorias, c]).sort((a, b) => a.orden - b.orden),
      }));
      await db.guardar('categorias', c).catch(errorAlGuardar);
    },

    borrarCategoria: async (id) => {
      if (get().productos.some((p) => p.categoriaId === id)) return false;
      set((s) => ({ categorias: s.categorias.filter((x) => x.id !== id) }));
      await db.borrar('categorias', id).catch(errorAlGuardar);
      return true;
    },

    guardarAjustes: (cambios) => {
      set({ ajustes: { ...get().ajustes, ...cambios } });
      guardarAjustesBD();
    },

    borrarVentasDemo: async () => {
      await db.borrarVentasDemo();
      await db.kvGuardar('hayDemo', false);
      const mayor = await db.mayorNumero();
      const ajustes = { ...get().ajustes, siguienteNumero: mayor + 1 };
      guardarYa('ajustes', () => db.kvGuardar('ajustes', ajustes));
      set((s) => ({ ventas: s.ventas.filter((v) => !v.demo), ajustes, mayorNumero: mayor, hayDemo: false, versionVentas: s.versionVentas + 1 }));
    },

    borrarTodasLasVentas: async () => {
      await db.vaciar('ventas');
      await db.kvGuardar('hayDemo', false);
      const ajustes = { ...get().ajustes, siguienteNumero: 1 };
      guardarYa('ajustes', () => db.kvGuardar('ajustes', ajustes));
      set((s) => ({ ventas: [], ajustes, mayorNumero: 0, hayDemo: false, versionVentas: s.versionVentas + 1 }));
    },

    restablecerTodo: async () => {
      pendientes.clear();
      await Promise.all([db.vaciar('kv'), db.vaciar('productos'), db.vaciar('categorias'), db.vaciar('ventas')]);
      await recargar();
    },

    exportarRespaldo: async () => {
      guardarPendientes();
      const { ajustes, categorias, productos, enEspera } = get();
      const ventas = await db.leerTodo<Venta>('ventas');
      const ahora = Date.now();
      await db.kvGuardar('ultimoRespaldo', ahora);
      set({ ultimoRespaldo: ahora });
      return JSON.stringify({ app: 'cafeteria-pos', version: 2, fecha: new Date(ahora).toISOString(), ajustes, categorias, productos, ventas, enEspera });
    },

    importarRespaldo: async (json) => {
      const d = JSON.parse(json);
      if (d.app !== 'cafeteria-pos' || !d.ajustes || !Array.isArray(d.productos)) throw new Error('El archivo no es un respaldo válido de esta app');
      const ventas: Venta[] = Array.isArray(d.ventas) ? d.ventas : [];
      pendientes.clear();
      await Promise.all([db.vaciar('kv'), db.vaciar('productos'), db.vaciar('categorias'), db.vaciar('ventas')]);
      await db.kvGuardar('ajustes', d.ajustes);
      await db.kvGuardar('enEspera', d.enEspera ?? []);
      await db.kvGuardar('hayDemo', ventas.some((v) => v.demo));
      await db.kvGuardar('ultimoRespaldo', Date.now());
      await db.guardarVarios('categorias', d.categorias ?? []);
      await db.guardarVarios('productos', d.productos);
      await db.guardarVarios('ventas', ventas);
      await recargar();
    },
  };
});

/** Productos con stock bajo o agotados (para la campana de avisos) */
export function alertasStock(productos: Producto[]): Producto[] {
  return productos.filter((p) => !p.disponible || (p.controlStock && p.stock <= p.stockMinimo));
}

export function estaAgotado(p: Producto): boolean {
  return !p.disponible || (p.controlStock && p.stock <= 0);
}
