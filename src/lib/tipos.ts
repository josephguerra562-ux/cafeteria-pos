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

export interface OpcionMod {
  id: string;
  nombre: string;
  precio: number;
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
  controlStock: boolean;
  stock: number;
  stockMinimo: number;
  orden: number;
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
}

export type MetodoPago = 'efectivo' | 'tarjeta' | 'transferencia';

export interface Pago {
  metodo: MetodoPago;
  recibido: number;
  cambio: number;
  referencia: string;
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
  fecha: number;
  cajero: string;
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
  /** venta generada como ejemplo (se puede borrar desde Ajustes) */
  demo?: boolean;
}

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
  anchoRecibo: 58 | 80;
  imprimirAlCobrar: boolean;
  cajeros: string[];
  cajeroActual: string;
  mesas: number;
  siguienteNumero: number;
  gruposMod: GrupoMod[];
}

export type Vista = 'vender' | 'pedidos' | 'productos' | 'reportes' | 'ajustes';
