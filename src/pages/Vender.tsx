import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bike, ChevronDown, Coffee, ListOrdered, Pause, Percent, Search, ShoppingBag, StickyNote, Trash2, Utensils, ArrowRight, X, SearchX } from 'lucide-react';
import { estaAgotado, insumoBajo, turnoAbierto, useTienda } from '../lib/store';
import { calcularTotales, contarUnidades, dinero, NOMBRE_TIPO, numeroComprobante, precioUnitario, totalLinea, cuantos } from '../lib/calculos';
import type { Arte, LineaPedido, Producto, TipoPedido } from '../lib/tipos';
import { Ilustracion, ImagenProducto } from '../components/Ilustracion';
import { Contador, Modal, useCerrarConAtras } from '../components/comunes';
import { ModalPersonalizar } from '../components/ModalPersonalizar';
import { ModalDescuento } from '../components/ModalDescuento';
import { ModalCobro } from '../components/ModalCobro';
import { ModalEspera } from '../components/ModalEspera';
import { ModalAbrirCaja } from '../components/ModalAbrirCaja';

const ICONO_TIPO: Record<TipoPedido, typeof Utensils> = { local: Utensils, llevar: ShoppingBag, domicilio: Bike };

export function Vender() {
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [personalizar, setPersonalizar] = useState<{ producto: Producto; linea?: LineaPedido } | null>(null);
  // Funciones estables: así las tarjetas no se vuelven a dibujar sin necesidad
  const abrirPersonalizar = useCallback((producto: Producto) => setPersonalizar({ producto }), []);
  const editarLinea = useCallback((producto: Producto, linea: LineaPedido) => setPersonalizar({ producto, linea }), []);
  const cerrarPanel = useCallback(() => setPanelAbierto(false), []);
  const cerrarPersonalizar = useCallback(() => setPersonalizar(null), []);

  return (
    <div className="vender">
      <Catalogo onPersonalizar={abrirPersonalizar} />
      <PanelPedido abierto={panelAbierto} onCerrar={cerrarPanel} onEditarLinea={editarLinea} />
      {!panelAbierto && <BarraCarrito onAbrir={() => setPanelAbierto(true)} />}
      {personalizar && <ModalPersonalizar producto={personalizar.producto} linea={personalizar.linea} onCerrar={cerrarPersonalizar} />}
    </div>
  );
}

/** Barra flotante del celular: solo ella se actualiza con cada producto agregado */
function BarraCarrito({ onAbrir }: { onAbrir: () => void }) {
  const pedido = useTienda((s) => s.pedido);
  const ajustes = useTienda((s) => s.ajustes);
  const unidades = contarUnidades(pedido.lineas);
  if (unidades === 0) return null;
  return (
    <button className="barra-carrito" onClick={onAbrir}>
      <span className="cuenta">{unidades}</span>
      <span className="texto">Ver pedido</span>
      <span className="monto tabular">{dinero(calcularTotales(pedido, ajustes).total)}</span>
    </button>
  );
}

function normalizar(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function Catalogo({ onPersonalizar }: { onPersonalizar: (p: Producto) => void }) {
  const categorias = useTienda((s) => s.categorias);
  const productos = useTienda((s) => s.productos);
  const insumos = useTienda((s) => s.insumos);
  const stock = useTienda((s) => s.stock);
  const lineas = useTienda((s) => s.pedido.lineas);
  const [categoria, setCategoria] = useState<string>('todos');
  const [busqueda, setBusqueda] = useState('');
  const refBuscar = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        refBuscar.current?.focus();
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  const enPedido = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lineas) m.set(l.productoId, (m.get(l.productoId) ?? 0) + l.cantidad);
    return m;
  }, [lineas]);

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return productos.filter((p) => {
      if (q) return normalizar(p.nombre).includes(q) || normalizar(p.descripcion).includes(q);
      return categoria === 'todos' || p.categoriaId === categoria;
    });
  }, [productos, categoria, busqueda]);

  // Estado de cada producto según el inventario: agotado, poco stock o normal
  const estados = useMemo(() => {
    const mapa = new Map(insumos.map((x) => [x.id, x]));
    const m = new Map<string, { agotado: boolean; aviso: string }>();
    for (const p of productos) {
      const agotado = estaAgotado(p, mapa, stock);
      const bajo = agotado ? null : insumoBajo(p, mapa, stock);
      const aviso = bajo ? (bajo.unidad === 'unid' ? `Quedan ${Math.max(0, Math.floor(stock[bajo.id] ?? 0))}` : 'Stock bajo') : '';
      m.set(p.id, { agotado, aviso });
    }
    return m;
  }, [productos, insumos, stock]);

  const resumenCat = useMemo(() => {
    const m = new Map<string, { n: number; reponer: boolean }>();
    for (const p of productos) {
      const r = m.get(p.categoriaId) ?? { n: 0, reponer: false };
      r.n++;
      const e = estados.get(p.id);
      if (e && (e.agotado || e.aviso)) r.reponer = true;
      m.set(p.categoriaId, r);
    }
    return m;
  }, [productos, estados]);
  const hayReponer = useMemo(() => [...resumenCat.values()].some((r) => r.reponer), [resumenCat]);
  const elegirCategoria = useCallback((id: string) => {
    setCategoria(id);
    setBusqueda('');
  }, []);

  return (
    <section className="catalogo">
      <label className="buscador">
        <Search size={20} color="var(--verde-700)" />
        <input ref={refBuscar} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar producto…" aria-label="Buscar producto" />
        {busqueda ? (
          <button className="boton-icono" style={{ width: 36, height: 36 }} onClick={() => setBusqueda('')} aria-label="Borrar búsqueda">
            <X size={16} />
          </button>
        ) : (
          <span className="atajo oculto-movil">Ctrl K</span>
        )}
      </label>

      <div className="tira-categorias" role="tablist" aria-label="Categorías">
        <TarjetaCategoria id="todos" activa={categoria === 'todos' && !busqueda} nombre="Todo el menú" cuenta={productos.length} reponer={hayReponer} arte="granos" onElegir={elegirCategoria} />
        {categorias.map((c) => {
          const r = resumenCat.get(c.id) ?? { n: 0, reponer: false };
          return <TarjetaCategoria key={c.id} id={c.id} activa={categoria === c.id && !busqueda} nombre={c.nombre} cuenta={r.n} reponer={r.reponer} arte={c.arte} onElegir={elegirCategoria} />;
        })}
      </div>

      <div className="grilla-productos">
        {visibles.length === 0 && (
          <div className="vacio">
            <SearchX size={44} />
            <p>No encontramos productos{busqueda ? ` para "${busqueda}"` : ' en esta categoría'}.</p>
          </div>
        )}
        {visibles.map((p) => (
          <TarjetaProducto key={p.id} p={p} cantidad={enPedido.get(p.id) ?? 0} agotado={estados.get(p.id)?.agotado ?? false} aviso={estados.get(p.id)?.aviso ?? ''} onPersonalizar={onPersonalizar} />
        ))}
      </div>
    </section>
  );
}

/** Tarjeta de producto: solo se vuelve a dibujar si cambia ese producto o su cantidad en el pedido */
const TarjetaProducto = memo(function TarjetaProducto({ p, cantidad, agotado, aviso, onPersonalizar }: { p: Producto; cantidad: number; agotado: boolean; aviso: string; onPersonalizar: (p: Producto) => void }) {
  const abrir = () => (agotado ? useTienda.getState().avisar(`${p.nombre} no está disponible`, 'error') : onPersonalizar(p));
  return (
    <article className={`tarjeta-producto ${agotado ? 'agotado' : ''} ${cantidad ? 'en-pedido' : ''}`}>
      <button className="foto" onClick={abrir} aria-label={`Personalizar ${p.nombre}`}>
        <ImagenProducto foto={p.foto} arte={p.arte} tono={p.tono} nombre={p.nombre} />
      </button>
      {agotado && <span className="insignia-estado">Agotado</span>}
      {aviso && <span className="insignia-estado bajo">{aviso}</span>}
      {cantidad > 0 && <span className="insignia-cantidad">{cantidad}</span>}
      <div className="pie">
        <button className="datos" onClick={abrir} disabled={agotado}>
          <div className="nombre">{p.nombre}</div>
          <div className="precio tabular">{dinero(p.precio)}</div>
        </button>
        <button className="boton-mas" disabled={agotado} onClick={() => useTienda.getState().agregar(p)} aria-label={`Agregar ${p.nombre}`}>
          <PlusGrueso />
        </button>
      </div>
    </article>
  );
});

/** Signo "+" dibujado con CSS (más liviano que un ícono por tarjeta) */
function PlusGrueso() {
  return <span className="mas" aria-hidden="true" />;
}

const TarjetaCategoria = memo(function TarjetaCategoria({ id, activa, nombre, cuenta, reponer, arte, onElegir }: { id: string; activa: boolean; nombre: string; cuenta: number; reponer: boolean; arte: Arte; onElegir: (id: string) => void }) {
  return (
    <button role="tab" aria-selected={activa} className={`tarjeta-categoria ${activa ? 'activa' : ''}`} onClick={() => onElegir(id)}>
      <span className={`etiqueta ${reponer ? 'reponer' : ''}`}>{reponer ? 'Reponer ⓘ' : 'Disponible'}</span>
      <span>
        <div className="titulo">{nombre}</div>
        <div className="cuenta">{cuantos(cuenta, 'producto')}</div>
      </span>
      <Ilustracion arte={arte} className="arte" />
    </button>
  );
});

function PanelPedido({ abierto, onCerrar, onEditarLinea }: { abierto: boolean; onCerrar: () => void; onEditarLinea: (p: Producto, l: LineaPedido) => void }) {
  const pedido = useTienda((s) => s.pedido);
  const ajustes = useTienda((s) => s.ajustes);
  const productos = useTienda((s) => s.productos);
  const enEspera = useTienda((s) => s.enEspera);
  const editarPedido = useTienda((s) => s.editarPedido);
  const limpiarPedido = useTienda((s) => s.limpiarPedido);
  const ponerEnEspera = useTienda((s) => s.ponerEnEspera);
  const confirmar = useTienda((s) => s.confirmar);
  const [modal, setModal] = useState<null | 'descuento' | 'cobro' | 'espera' | 'nota' | 'abrir-caja'>(null);
  const siguiente = useTienda((s) => s.dispositivo.siguienteNumero);
  const punto = useTienda((s) => s.dispositivo.punto);
  const pedirCaja = useTienda((s) => s.dispositivo.pedirCaja);
  const cajaAbierta = useTienda((s) => !!turnoAbierto(s));
  // Antes del primer cobro se pide abrir la caja (con el dinero inicial)
  const irACobrar = () => setModal(pedirCaja && !cajaAbierta ? 'abrir-caja' : 'cobro');

  const totales = calcularTotales(pedido, ajustes);
  const vacio = pedido.lineas.length === 0;
  const mapaProd = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const listaRef = useRef<HTMLDivElement>(null);
  const nLineas = pedido.lineas.length;
  const prevLineas = useRef(nLineas);
  useEffect(() => {
    if (nLineas > prevLineas.current) listaRef.current?.scrollTo({ top: listaRef.current.scrollHeight, behavior: 'smooth' });
    prevLineas.current = nLineas;
  }, [nLineas]);

  useCerrarConAtras(abierto, onCerrar);

  const vaciar = async () => {
    if (vacio) return;
    if (await confirmar({ titulo: '¿Vaciar el pedido?', texto: 'Se quitarán todos los productos del pedido actual.', boton: 'Vaciar', peligro: true })) limpiarPedido();
  };

  return (
    <aside className={`panel-pedido ${abierto ? 'abierto' : ''}`} aria-label="Pedido actual">
      <div className="panel-cabecera">
        <button className="boton-icono oscuro" onClick={() => setModal('espera')} aria-label="Pedidos en espera" title="Pedidos en espera">
          <ListOrdered size={19} />
          {enEspera.length > 0 && <span className="punto-contador">{enEspera.length}</span>}
        </button>
        <div className="titulo">
          <b>Comprobante de venta</b>
          <span className="tabular">#{numeroComprobante(siguiente, punto)}</span>
        </div>
        <button className="boton-icono" onClick={vaciar} disabled={vacio} aria-label="Vaciar pedido" title="Vaciar pedido">
          <Trash2 size={18} color={vacio ? 'var(--borde-fuerte)' : 'var(--rojo)'} />
        </button>
        <button className="boton-icono solo-movil" onClick={onCerrar} aria-label="Cerrar pedido">
          <ChevronDown size={20} />
        </button>
      </div>

      <div className="panel-cuerpo" ref={listaRef}>
        <div className="segmentado" role="radiogroup" aria-label="Tipo de pedido">
          {(Object.keys(NOMBRE_TIPO) as TipoPedido[]).map((t) => {
            const Icono = ICONO_TIPO[t];
            return (
              <button key={t} role="radio" aria-checked={pedido.tipo === t} className={pedido.tipo === t ? 'activo' : ''} onClick={() => pedido.tipo !== t && editarPedido({ tipo: t, mesa: '' })}>
                <Icono size={15} />
                {NOMBRE_TIPO[t]}
              </button>
            );
          })}
        </div>

        <div className="fila-campos">
          <label className="campo">
            <span>Cliente</span>
            <input className="entrada" value={pedido.cliente} onChange={(e) => editarPedido({ cliente: e.target.value })} placeholder="Nombre (opcional)" />
          </label>
          {pedido.tipo === 'local' ? (
            <label className="campo">
              <span>Mesa</span>
              <select className="entrada" value={pedido.mesa} onChange={(e) => editarPedido({ mesa: e.target.value })}>
                <option value="">Sin mesa</option>
                <option value="Barra">Barra</option>
                {Array.from({ length: ajustes.mesas }, (_, i) => `Mesa ${i + 1}`).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="campo">
              <span>{pedido.tipo === 'domicilio' ? 'Teléfono / dirección' : 'Recoge'}</span>
              <input className="entrada" value={pedido.mesa} onChange={(e) => editarPedido({ mesa: e.target.value })} placeholder={pedido.tipo === 'domicilio' ? 'Ej. 099…, Calle 5' : 'Ej. 10:30'} />
            </label>
          )}
        </div>

        <div className="lista-titulo">
          <span>Lista del pedido</span>
          {!vacio && <span>{cuantos(contarUnidades(pedido.lineas), 'producto')}</span>}
        </div>

        <div className="lineas">
          {vacio ? (
            <div className="pedido-vacio">
              <div className="icono">
                <Coffee size={30} />
              </div>
              <b style={{ color: 'var(--tinta)' }}>Pedido vacío</b>
              <p style={{ margin: 0 }}>
                Toca <b>+</b> en un producto para agregarlo, o toca su foto para personalizarlo.
              </p>
            </div>
          ) : (
            pedido.lineas.map((l) => <FilaLinea key={l.uid} l={l} p={mapaProd.get(l.productoId)} onEditar={onEditarLinea} />)
          )}
        </div>

        <div className="acciones-pedido">
          <button className={`chip-accion ${pedido.descuento ? 'activo' : ''}`} onClick={() => setModal('descuento')} disabled={vacio}>
            <Percent size={15} />
            {pedido.descuento ? `Descuento ${pedido.descuento.tipo === 'porcentaje' ? pedido.descuento.valor + '%' : dinero(pedido.descuento.valor)}` : 'Descuento'}
          </button>
          <button className={`chip-accion ${pedido.nota ? 'activo' : ''}`} onClick={() => setModal('nota')}>
            <StickyNote size={15} />
            {pedido.nota ? 'Nota del pedido ✓' : 'Nota del pedido'}
          </button>
          <button className="chip-accion" onClick={ponerEnEspera} disabled={vacio}>
            <Pause size={15} />
            Poner en espera
          </button>
        </div>
        <div style={{ height: 4 }} />
      </div>

      <div className="panel-pie">
        <div className="totales tabular">
          <div className="fila">
            <span>Productos</span>
            <b>{dinero(totales.bruto)}</b>
          </div>
          {totales.descuento > 0 && (
            <div className="fila descuento">
              <span>Descuento{pedido.descuento?.motivo ? ` (${pedido.descuento.motivo})` : ''}</span>
              <b>−{dinero(totales.descuento)}</b>
            </div>
          )}
          <div className="fila">
            <span>Subtotal sin IVA</span>
            <b>{dinero(totales.subtotal)}</b>
          </div>
          <div className="fila">
            <span>IVA {totales.ivaPorcentaje}%</span>
            <b>{dinero(totales.iva)}</b>
          </div>
          <div className="fila total">
            <span>Total</span>
            <b>{dinero(totales.total)}</b>
          </div>
        </div>
        <button className="boton-cobrar" disabled={vacio} onClick={irACobrar}>
          <span className="flecha">
            <ArrowRight size={22} />
          </span>
          <span className="texto tabular">Cobrar {dinero(totales.total)}</span>
        </button>
      </div>

      {modal === 'descuento' && <ModalDescuento onCerrar={() => setModal(null)} />}
      {modal === 'abrir-caja' && <ModalAbrirCaja onCerrar={() => setModal(null)} onAbierta={() => setModal('cobro')} />}
      {modal === 'cobro' && (
        <ModalCobro
          onCerrar={() => setModal(null)}
          onTerminado={() => {
            setModal(null);
            onCerrar();
          }}
        />
      )}
      {modal === 'espera' && <ModalEspera onCerrar={() => setModal(null)} />}
      {modal === 'nota' && <ModalNota onCerrar={() => setModal(null)} />}
    </aside>
  );
}

/** Una línea del pedido: solo se vuelve a dibujar si cambia esa línea */
const FilaLinea = memo(function FilaLinea({ l, p, onEditar }: { l: LineaPedido; p?: Producto; onEditar: (p: Producto, l: LineaPedido) => void }) {
  const visibles = l.mods.filter((m) => !m.defecto || m.grupoId === 'tamano');
  const cambiar = (d: number) => useTienda.getState().cambiarCantidad(l.uid, d);
  return (
    <div className="linea">
      <div className="miniatura">{p ? <ImagenProducto foto={p.foto} arte={p.arte} tono={p.tono} nombre={p.nombre} /> : <Ilustracion arte="granos" />}</div>
      <button className="info" onClick={() => p && onEditar(p, l)} title="Tocar para personalizar">
        <div className="nombre">{l.nombre}</div>
        <div className="detalle tabular">
          {dinero(precioUnitario(l))} × {l.cantidad}
        </div>
        {visibles.length > 0 && (
          <div className="mods">
            {visibles.map((m) => (
              <span key={m.grupoId + m.opcionId}>{m.nombre}</span>
            ))}
          </div>
        )}
        {l.nota && (
          <div className="nota">
            <StickyNote size={13} /> {l.nota}
          </div>
        )}
      </button>
      <div className="lado">
        <span className="importe tabular">{dinero(totalLinea(l))}</span>
        <Contador valor={l.cantidad} onMenos={() => cambiar(-1)} onMas={() => cambiar(1)} />
      </div>
    </div>
  );
});

function ModalNota({ onCerrar }: { onCerrar: () => void }) {
  const nota = useTienda((s) => s.pedido.nota);
  const editarPedido = useTienda((s) => s.editarPedido);
  const [texto, setTexto] = useState(nota);
  const RAPIDAS = ['Cliente alérgico a frutos secos', 'Entregar todo junto', 'Servir postre después', 'Pagar al retirar'];
  return (
    <ModalSimple
      titulo="Nota del pedido"
      onCerrar={onCerrar}
      onGuardar={() => {
        editarPedido({ nota: texto.trim() });
        onCerrar();
      }}
    >
      <textarea className="entrada" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Indicaciones para todo el pedido…" rows={4} />
      <div className="opciones" style={{ marginTop: 10 }}>
        {RAPIDAS.map((r) => (
          <button key={r} className="opcion" onClick={() => setTexto((t) => (t ? `${t}. ${r}` : r))}>
            {r}
          </button>
        ))}
      </div>
    </ModalSimple>
  );
}

function ModalSimple({ titulo, onCerrar, onGuardar, children }: { titulo: string; onCerrar: () => void; onGuardar: () => void; children: ReactNode }) {
  return (
    <Modal
      titulo={titulo}
      onCerrar={onCerrar}
      tamano="chico"
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="boton primario" onClick={onGuardar}>
            Guardar
          </button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
