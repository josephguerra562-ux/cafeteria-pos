import { calcularTotales, r2, uid } from '../lib/calculos';
import type { Ajustes, LineaPedido, MetodoPago, Producto, SeleccionMod, TipoPedido, Venta } from '../lib/tipos';

/** Genera ventas de ejemplo de los últimos 7 días para que los reportes se vean con datos */
export function ventasDemo(productos: Producto[], ajustes: Ajustes): { ventas: Venta[]; siguiente: number } {
  let semilla = 42;
  const azar = () => {
    semilla = (semilla * 16807) % 2147483647;
    return (semilla - 1) / 2147483646;
  };
  const elegir = <T,>(arr: T[]): T => arr[Math.floor(azar() * arr.length)];

  const bebidas = productos.filter((p) => !['postres', 'snacks'].includes(p.categoriaId));
  const comidas = productos.filter((p) => ['postres', 'snacks'].includes(p.categoriaId));
  const populares = bebidas.filter((p) => ['Cappuccino', 'Latte', 'Americano', 'Café helado', 'Frappé de café', 'Espresso', 'Mocaccino'].includes(p.nombre));
  const nombres = ['', '', '', 'María', 'José', 'Andrea', 'Luis', 'Sofía', 'Daniel', 'Valeria', 'Pedro'];
  const grupos = new Map(ajustes.gruposMod.map((g) => [g.id, g]));

  const ventas: Venta[] = [];
  let numero = 1;
  const hoy = new Date();
  for (let d = 6; d >= 0; d--) {
    const dia = new Date(hoy);
    dia.setDate(hoy.getDate() - d);
    const esHoy = d === 0;
    // Hoy solo hay ventas de ejemplo hasta la hora actual
    const horaActual = hoy.getHours() + hoy.getMinutes() / 60;
    const cantidad = esHoy ? Math.max(0, Math.min(14, Math.floor((horaActual - 6.5) * 2))) : 18 + Math.floor(azar() * 14);
    for (let i = 0; i < cantidad; i++) {
      // Horario 7:00 - 20:00 con picos en la mañana y la tarde
      const pico = azar() < 0.5 ? 7.5 + azar() * 3 : 15 + azar() * 3;
      let h = azar() < 0.7 ? pico : 6.5 + azar() * 14;
      if (esHoy) h = 6.2 + azar() * Math.max(0.1, horaActual - 6.4);
      const momento = new Date(dia);
      momento.setHours(Math.floor(h), Math.floor((h % 1) * 60), Math.floor(azar() * 60), 0);

      const lineas: LineaPedido[] = [];
      const nItems = 1 + Math.floor(azar() * 3);
      for (let k = 0; k < nItems; k++) {
        const prod = k === 0 && azar() < 0.6 ? elegir(populares) : azar() < 0.7 ? elegir(bebidas) : elegir(comidas);
        const mods: SeleccionMod[] = [];
        for (const gid of prod.modificadores) {
          const g = grupos.get(gid);
          if (!g || g.tipo !== 'unico') continue;
          const op = azar() < 0.75 ? g.opciones.find((o) => o.id === g.defecto) ?? g.opciones[0] : elegir(g.opciones);
          mods.push({ grupoId: g.id, grupo: g.nombre, opcionId: op.id, nombre: op.nombre, precio: op.precio, defecto: op.id === g.defecto });
        }
        const existente = lineas.find((l) => l.productoId === prod.id);
        if (existente) {
          existente.cantidad++;
          continue;
        }
        lineas.push({ uid: uid(), productoId: prod.id, nombre: prod.nombre, precioBase: prod.precio, mods, nota: '', cantidad: azar() < 0.2 ? 2 : 1 });
      }
      const descuento = azar() < 0.08 ? { tipo: 'porcentaje' as const, valor: 10, motivo: 'Cliente frecuente' } : null;
      const totales = calcularTotales({ lineas, descuento }, ajustes);
      const metodo: MetodoPago = elegir(['efectivo', 'efectivo', 'efectivo', 'tarjeta', 'tarjeta', 'transferencia']);
      const recibido = metodo === 'efectivo' ? Math.ceil(totales.total / 5) * 5 : totales.total;
      const tipo: TipoPedido = elegir(['local', 'local', 'local', 'llevar', 'llevar', 'domicilio']);
      ventas.push({
        id: uid(),
        numero: numero++,
        punto: '001',
        fecha: momento.getTime(),
        cajero: elegir(ajustes.cajeros.slice(0, 2)),
        tipo,
        cliente: elegir(nombres),
        clienteDoc: '',
        clienteEmail: '',
        mesa: tipo === 'local' ? `Mesa ${1 + Math.floor(azar() * ajustes.mesas)}` : '',
        lineas,
        descuento,
        nota: '',
        totales,
        pago: { metodo, recibido, cambio: r2(recibido - totales.total), referencia: '' },
        estado: azar() < 0.02 ? 'anulado' : 'pagado',
        motivoAnulacion: undefined,
        preparacion: esHoy && i >= cantidad - 2 ? 'preparando' : 'entregado',
        demo: true,
      });
    }
  }
  ventas.sort((a, b) => a.fecha - b.fecha);
  ventas.forEach((v, i) => (v.numero = i + 1));
  for (const v of ventas) if (v.estado === 'anulado') v.motivoAnulacion = 'Error al registrar';
  return { ventas, siguiente: ventas.length + 1 };
}
