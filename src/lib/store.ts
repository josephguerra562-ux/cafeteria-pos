import { create } from 'zustand';
import * as db from './db';
import { calcularTotales, r2, uid } from './calculos';
import { ajustesIniciales, CATEGORIAS, productosIniciales } from '../data/semilla';
import { ventasDemo } from '../data/demo';
import type { Ajustes, Categoria, Descuento, EstadoPreparacion, GrupoMod, LineaPedido, Pago, Pedido, Producto, SeleccionMod, Venta, Vista } from './tipos';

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
  ventas: Venta[];
  enEspera: Pedido[];
  pedido: Pedido;
  vista: Vista;
  avisos: Aviso[];
  confirmacion: Confirmacion | null;
  ventaParaImprimir: Venta | null;
  cierreParaImprimir: { desde: number; hasta: number; titulo: string } | null;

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
  cobrar: (pago: Pago, cliente: { nombre: string; doc: string; email: string }) => Venta;

  anularVenta: (id: string, motivo: string) => Promise<void>;
  cambiarPreparacion: (id: string, estado: EstadoPreparacion) => void;
  imprimirVenta: (v: Venta) => void;
  imprimirCierre: (desde: number, hasta: number, titulo: string) => void;

  guardarProducto: (p: Producto) => Promise<void>;
  borrarProducto: (id: string) => Promise<void>;
  guardarCategoria: (c: Categoria) => Promise<void>;
  borrarCategoria: (id: string) => Promise<boolean>;
  guardarAjustes: (cambios: Partial<Ajustes>) => Promise<void>;

  borrarVentasDemo: () => Promise<void>;
  borrarTodasLasVentas: () => Promise<void>;
  restablecerTodo: () => Promise<void>;
  exportarRespaldo: () => string;
  importarRespaldo: (json: string) => Promise<void>;
}

let escuchandoHash = false;
let promesaInicio: Promise<void> | null = null;
const VISTAS: Vista[] = ['vender', 'pedidos', 'productos', 'reportes', 'ajustes'];
function vistaDesdeHash(): Vista {
  const h = location.hash.replace('#/', '').replace('#', '') as Vista;
  return VISTAS.includes(h) ? h : 'vender';
}

export const useTienda = create<Estado>()((set, get) => {
  const persistirPedido = () => void db.kvGuardar('pedido', get().pedido);
  const persistirEspera = () => void db.kvGuardar('enEspera', get().enEspera);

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
    persistirPedido();
  };

  const cargarTodo = async () => {
    let ajustes = await db.kvLeer<Ajustes>('ajustes');
    let categorias = await db.leerTodo<Categoria>('categorias');
    let productos = await db.leerTodo<Producto>('productos');
    let ventas = await db.leerTodo<Venta>('ventas');
    if (!ajustes) {
      // Primera vez: datos de ejemplo
      ajustes = ajustesIniciales();
      categorias = CATEGORIAS;
      productos = productosIniciales();
      const demo = ventasDemo(productos, ajustes);
      ventas = demo.ventas;
      ajustes.siguienteNumero = demo.siguiente;
      await db.guardarVarios('categorias', categorias);
      await db.guardarVarios('productos', productos);
      await db.guardarVarios('ventas', ventas);
      await db.kvGuardar('ajustes', ajustes);
    } else {
      // Completa campos nuevos si la versión guardada es anterior
      ajustes = { ...ajustesIniciales(), ...ajustes, negocio: { ...ajustesIniciales().negocio, ...ajustes.negocio } };
    }
    const pedido = (await db.kvLeer<Pedido>('pedido')) ?? pedidoVacio();
    const enEspera = (await db.kvLeer<Pedido[]>('enEspera')) ?? [];
    categorias.sort((a, b) => a.orden - b.orden);
    productos.sort((a, b) => a.orden - b.orden);
    ventas.sort((a, b) => a.fecha - b.fecha);
    set({ cargado: true, ajustes, categorias, productos, ventas, pedido, enEspera });
    if (!escuchandoHash) {
      escuchandoHash = true;
      window.addEventListener('hashchange', () => {
        set({ vista: vistaDesdeHash() });
        window.scrollTo(0, 0);
      });
    }
  };

  return {
    cargado: false,
    ajustes: ajustesIniciales(),
    categorias: [],
    productos: [],
    ventas: [],
    enEspera: [],
    pedido: pedidoVacio(),
    vista: vistaDesdeHash(),
    avisos: [],
    confirmacion: null,
    ventaParaImprimir: null,
    cierreParaImprimir: null,

    iniciar: () => {
      // Evita que se ejecute dos veces a la vez (React en modo estricto)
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
      setTimeout(() => set((s) => ({ avisos: s.avisos.filter((a) => a.id !== id) })), 2600);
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

    actualizarLinea: (id, cambios) => setPedido((ped) => ({ ...ped, lineas: ped.lineas.map((l) => (l.uid === id ? { ...l, ...cambios } : l)) })),

    cambiarCantidad: (id, delta) => {
      const linea = get().pedido.lineas.find((l) => l.uid === id);
      if (linea && delta > 0 && !hayStock(linea.productoId, delta)) return;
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
      persistirPedido();
    },

    ponerEnEspera: () => {
      const { pedido } = get();
      if (pedido.lineas.length === 0) return;
      set((s) => ({ enEspera: [...s.enEspera, { ...pedido, creado: Date.now() }], pedido: pedidoVacio() }));
      persistirEspera();
      persistirPedido();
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
      persistirEspera();
      persistirPedido();
    },

    borrarEspera: (id) => {
      set((s) => ({ enEspera: s.enEspera.filter((p) => p.id !== id) }));
      persistirEspera();
    },

    cobrar: (pago, cliente) => {
      const { pedido, ajustes, productos } = get();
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
        mesa: pedido.tipo === 'local' ? pedido.mesa : '',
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
      set((s) => ({ ventas: [...s.ventas, venta], productos: nuevosProductos, ajustes: nuevosAjustes, pedido: pedidoVacio() }));
      void db.guardar('ventas', venta);
      if (cambiados.length) void db.guardarVarios('productos', cambiados);
      void db.kvGuardar('ajustes', nuevosAjustes);
      persistirPedido();
      return venta;
    },

    anularVenta: async (id, motivo) => {
      const v = get().ventas.find((x) => x.id === id);
      if (!v || v.estado === 'anulado') return;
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
      set((s) => ({ ventas: s.ventas.map((x) => (x.id === id ? nueva : x)), productos }));
      await db.guardar('ventas', nueva);
      if (cambiados.length) await db.guardarVarios('productos', cambiados);
      get().avisar(`Venta #${String(v.numero).padStart(6, '0')} anulada`, 'info');
    },

    cambiarPreparacion: (id, estado) => {
      const v = get().ventas.find((x) => x.id === id);
      if (!v) return;
      const nueva = { ...v, preparacion: estado };
      set((s) => ({ ventas: s.ventas.map((x) => (x.id === id ? nueva : x)) }));
      void db.guardar('ventas', nueva);
    },

    imprimirVenta: (v) => {
      set({ ventaParaImprimir: v, cierreParaImprimir: null });
      setTimeout(() => window.print(), 80);
    },

    imprimirCierre: (desde, hasta, titulo) => {
      set({ cierreParaImprimir: { desde, hasta, titulo }, ventaParaImprimir: null });
      setTimeout(() => window.print(), 80);
    },

    guardarProducto: async (p) => {
      const existe = get().productos.some((x) => x.id === p.id);
      set((s) => ({ productos: existe ? s.productos.map((x) => (x.id === p.id ? p : x)) : [...s.productos, p] }));
      await db.guardar('productos', p);
    },

    borrarProducto: async (id) => {
      set((s) => ({ productos: s.productos.filter((x) => x.id !== id) }));
      await db.borrar('productos', id);
    },

    guardarCategoria: async (c) => {
      const existe = get().categorias.some((x) => x.id === c.id);
      set((s) => ({
        categorias: (existe ? s.categorias.map((x) => (x.id === c.id ? c : x)) : [...s.categorias, c]).sort((a, b) => a.orden - b.orden),
      }));
      await db.guardar('categorias', c);
    },

    borrarCategoria: async (id) => {
      if (get().productos.some((p) => p.categoriaId === id)) return false;
      set((s) => ({ categorias: s.categorias.filter((x) => x.id !== id) }));
      await db.borrar('categorias', id);
      return true;
    },

    guardarAjustes: async (cambios) => {
      const ajustes = { ...get().ajustes, ...cambios };
      set({ ajustes });
      await db.kvGuardar('ajustes', ajustes);
    },

    borrarVentasDemo: async () => {
      const reales = get().ventas.filter((v) => !v.demo);
      await db.vaciar('ventas');
      await db.guardarVarios('ventas', reales);
      const siguiente = reales.length ? Math.max(...reales.map((v) => v.numero)) + 1 : 1;
      const ajustes = { ...get().ajustes, siguienteNumero: siguiente };
      await db.kvGuardar('ajustes', ajustes);
      set({ ventas: reales, ajustes });
    },

    borrarTodasLasVentas: async () => {
      await db.vaciar('ventas');
      const ajustes = { ...get().ajustes, siguienteNumero: 1 };
      await db.kvGuardar('ajustes', ajustes);
      set({ ventas: [], ajustes });
    },

    restablecerTodo: async () => {
      await Promise.all([db.vaciar('kv'), db.vaciar('productos'), db.vaciar('categorias'), db.vaciar('ventas')]);
      set({ cargado: false });
      promesaInicio = null;
      await get().iniciar();
    },

    exportarRespaldo: () => {
      const { ajustes, categorias, productos, ventas, enEspera } = get();
      return JSON.stringify({ app: 'cafeteria-pos', version: 1, fecha: new Date().toISOString(), ajustes, categorias, productos, ventas, enEspera });
    },

    importarRespaldo: async (json) => {
      const d = JSON.parse(json);
      if (d.app !== 'cafeteria-pos' || !d.ajustes || !Array.isArray(d.productos)) throw new Error('El archivo no es un respaldo válido de esta app');
      await Promise.all([db.vaciar('kv'), db.vaciar('productos'), db.vaciar('categorias'), db.vaciar('ventas')]);
      await db.kvGuardar('ajustes', d.ajustes);
      await db.kvGuardar('enEspera', d.enEspera ?? []);
      await db.guardarVarios('categorias', d.categorias ?? []);
      await db.guardarVarios('productos', d.productos);
      await db.guardarVarios('ventas', d.ventas ?? []);
      set({ cargado: false });
      promesaInicio = null;
      await get().iniciar();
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
