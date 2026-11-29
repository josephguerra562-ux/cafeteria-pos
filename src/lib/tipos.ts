export type Arte =
  | 'espresso'
  | 'americano'
  | 'cappuccino'
  | 'latte'
  | 'mocaccino'
  | 'frio'
  | 'frappe'
  | 'te'
  | 'infusion'
  | 'chocolate'
  | 'jugo'
  | 'croissant'
  | 'pastel'
  | 'galleta'
  | 'muffin'
  | 'sanduche'
  | 'empanada'
  | 'pan'
  | 'granos';

export interface Categoria {
  id: string;
  nombre: string;
  arte: Arte;
  orden: number;
}

/* ───────── Inventario ───────── */

export type Unidad = 'g' | 'ml' | 'unid';

export interface ItemReceta {
  insumoId: string;
  cantidad: number;
}

export interface Insumo {
  id: string;
  nombre: string;
  unidad: Unidad;
  stockMinimo: number;
  /** costo por unidad (por gramo, por ml o por unidad) */
  costo: number;
  /** true: no deja vender si no alcanza (útil para postres contados); false: solo avisa */
  bloquear: boolean;
  orden: number;
}

export type TipoMovimiento = 'inicial' | 'compra' | 'venta' | 'anulacion' | 'ajuste' | 'merma';

export interface ItemMovimiento {
  insumoId: string;
  /** positivo entra, negativo sale */
  cantidad: number;
  /** costo por unidad al momento (compras) */
  costo?: number;
}

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  fecha: number;
  dispositivo: string;
  cajero: string;
  ventaId?: string;
  nota: string;
  items: ItemMovimiento[];
  demo?: boolean;
}

/* ───────── Menú ───────── */

export interface OpcionMod {
  id: string;
  nombre: string;
  precio: number;
  /** multiplica toda la receta (tamaños: grande 1,33…) */
  factor?: number;
  /** insumos extra que agrega (shot, crema, jarabe…) */
  receta?: ItemReceta[];
  /** cambia un insumo de la receta por otro (leche entera → leche de avena) */
  reemplaza?: { de: string; a: string };
}

export interface GrupoMod {
  id: string;
  nombre: string;
  tipo: 'unico' | 'multiple';
  opciones: OpcionMod[];
  /** id de la opción por defecto (solo grupos de tipo único) */
  defecto?: string;
}

export interface Producto {
  id: string;
  nombre: string;
  categoriaId: string;
  precio: number;
  descripcion: string;
  /** Foto subida por el usuario (dataURL JPEG reducido) */
  foto?: string;
  arte: Arte;
  /** Color del líquido / relleno de la ilustración */
  tono?: string;
  modificadores: string[];
  disponible: boolean;
  /** insumos que gasta una unidad (tamaño normal) */
  receta: ItemReceta[];
  orden: number;
  /** Versión anterior (inventario por producto); se migra a insumos */
  controlStock?: boolean;
  stock?: number;
  stockMinimo?: number;
}

export interface SeleccionMod {
  grupoId: string;
  grupo: string;
  opcionId: string;
  nombre: string;
  precio: number;
  /** true si es la opción por defecto del grupo (no se muestra en el ticket) */
  defecto?: boolean;
}

export interface LineaPedido {
  uid: string;
  productoId: string;
  nombre: string;
  precioBase: number;
  mods: SeleccionMod[];
  nota: string;
  cantidad: number;
}

export type TipoPedido = 'local' | 'llevar' | 'domicilio';

export interface Descuento {
  tipo: 'porcentaje' | 'monto';
  valor: number;
  motivo: string;
}

export interface Pedido {
  id: string;
  tipo: TipoPedido;
  cliente: string;
  mesa: string;
  lineas: LineaPedido[];
  descuento: Descuento | null;
  nota: string;
  creado: number;
  /** quién lo dejó en espera (equipo) */
  dispositivo?: string;
  nombreDispositivo?: string;
}

/* ───────── Cobro ───────── */

export type MetodoPago = 'efectivo' | 'tarjeta' | 'transferencia';

export interface ParteDePago {
  metodo: MetodoPago;
  /** lo que se aplica a la cuenta (sin el cambio) */
  monto: number;
  referencia: string;
}

export interface Pago {
  metodo: MetodoPago | 'mixto';
  /** efectivo que entregó el cliente */
  recibido: number;
  cambio: number;
  referencia: string;
  partes?: ParteDePago[];
}

export interface Totales {
  /** suma de los productos a precio de lista */
  bruto: number;
  descuento: number;
  /** base imponible (sin IVA) */
  subtotal: number;
  iva: number;
  total: number;
  ivaPorcentaje: number;
}

export type EstadoPreparacion = 'preparando' | 'listo' | 'entregado';

export interface Venta {
  id: string;
  numero: number;
  /** punto de emisión del equipo que vendió (001 = caja principal) */
  punto?: string;
  fecha: number;
  cajero: string;
  dispositivo?: string;
  turnoId?: string;
  tipo: TipoPedido;
  cliente: string;
  clienteDoc: string;
  clienteEmail: string;
  mesa: string;
  lineas: LineaPedido[];
  descuento: Descuento | null;
  nota: string;
  totales: Totales;
  pago: Pago;
  estado: 'pagado' | 'anulado';
  motivoAnulacion?: string;
  preparacion: EstadoPreparacion;
  /** insumos que gastó (para devolverlos exactos si se anula) */
  consumo?: ItemReceta[];
  /** venta generada como ejemplo (se puede borrar desde Ajustes) */
  demo?: boolean;
}

/* ───────── Caja ───────── */

export interface MovimientoCaja {
  id: string;
  tipo: 'ingreso' | 'retiro';
  monto: number;
  motivo: string;
  fecha: number;
  cajero: string;
}

export interface ResumenTurno {
  ventas: number;
  anuladas: number;
  total: number;
  efectivo: number;
  tarjeta: number;
  transferencia: number;
  ingresos: number;
  retiros: number;
  esperado: number;
}

export interface TurnoCaja {
  id: string;
  punto: string;
  dispositivo: string;
  nombreDispositivo: string;
  abiertoPor: string;
  apertura: number;
  fondoInicial: number;
  movimientos: MovimientoCaja[];
  estado: 'abierta' | 'cerrada';
  cierre?: {
    fecha: number;
    cerradoPor: string;
    contado: number;
    diferencia: number;
    nota: string;
    desglose: Record<string, number>;
    resumen: ResumenTurno;
  };
}

/* ───────── Ajustes ───────── */

/** Ajustes del negocio: se comparten entre todos los equipos */
export interface Ajustes {
  negocio: {
    nombre: string;
    ruc: string;
    direccion: string;
    telefono: string;
    pie: string;
  };
  ivaPorcentaje: number;
  preciosIncluyenIva: boolean;
  cajeros: string[];
  mesas: number;
  gruposMod: GrupoMod[];
  /** Versión anterior: estos datos ahora son de cada equipo */
  siguienteNumero?: number;
  anchoRecibo?: 58 | 80;
  imprimirAlCobrar?: boolean;
  cajeroActual?: string;
}

/** Ajustes propios de cada equipo (no se comparten) */
export interface Dispositivo {
  id: string;
  nombre: string;
  /** punto de emisión asignado (001, 002…) */
  punto: string;
  siguienteNumero: number;
  anchoRecibo: 58 | 80;
  imprimirAlCobrar: boolean;
  cajeroActual: string;
  /** pedir abrir caja antes del primer cobro */
  pedirCaja: boolean;
  /** caja de emergencia (versión por internet mientras la computadora de la caja no está): serie 901–909 */
  emergencia?: boolean;
}

/* ───────── Sincronización ───────── */

export type Coleccion = 'ventas' | 'productos' | 'categorias' | 'insumos' | 'movimientos' | 'turnos' | 'espera' | 'ajustes';

export interface Cambio {
  coleccion: Coleccion;
  id: string;
  datos: unknown;
  borrado: boolean;
  actualizado: number;
  dispositivo: string;
}

export type Vista = 'vender' | 'pedidos' | 'caja' | 'inventario' | 'productos' | 'reportes' | 'ajustes';
