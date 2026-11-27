import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Camera, ImageOff, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useTienda } from '../lib/store';
import { dinero, leerNumero, reducirImagen, uid, cuantos } from '../lib/calculos';
import type { Arte, Categoria, GrupoMod, Producto } from '../lib/tipos';
import { ImagenProducto, Ilustracion, NOMBRE_ARTE, TONO_DEFECTO } from '../components/Ilustracion';
import { Interruptor, Modal } from '../components/comunes';

type Pestana = 'productos' | 'categorias' | 'opciones';

export function Productos() {
  const [pestana, setPestana] = useState<Pestana>('productos');
  return (
    <div className="pagina">
      <div className="pagina-cabecera">
        <h1>
          Menú y productos
          <small>Precios, fotos, categorías, opciones e inventario</small>
        </h1>
        <div className="segmentado" style={{ minWidth: 330 }}>
          {(
            [
              ['productos', 'Productos'],
              ['categorias', 'Categorías'],
              ['opciones', 'Opciones'],
            ] as [Pestana, string][]
          ).map(([id, n]) => (
            <button key={id} className={pestana === id ? 'activo' : ''} onClick={() => setPestana(id)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      {pestana === 'productos' && <ListaProductos />}
      {pestana === 'categorias' && <ListaCategorias />}
      {pestana === 'opciones' && <EditorOpciones />}
    </div>
  );
}

/* ───────── Productos ───────── */

function ListaProductos() {
  const productos = useTienda((s) => s.productos);
  const categorias = useTienda((s) => s.categorias);
  const guardarProducto = useTienda((s) => s.guardarProducto);
  const [cat, setCat] = useState('todas');
  const [q, setQ] = useState('');
  const [editando, setEditando] = useState<Producto | 'nuevo' | null>(null);
  const [soloAlertas, setSoloAlertas] = useState(false);
  const nombreCat = useMemo(() => new Map(categorias.map((c) => [c.id, c.nombre])), [categorias]);

  const lista = productos.filter((p) => {
    if (cat !== 'todas' && p.categoriaId !== cat) return false;
    if (soloAlertas && !(!p.disponible || (p.controlStock && p.stock <= p.stockMinimo))) return false;
    if (q && !p.nombre.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <>
      <div className="barra-filtros">
        <label className="buscador">
          <Search size={18} color="var(--verde-700)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto…" />
        </label>
        <select className="entrada" style={{ width: 'auto', minWidth: 200, borderRadius: 999 }} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="todas">Todas las categorías</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <button className={`pildora ${soloAlertas ? 'activa' : ''}`} onClick={() => setSoloAlertas((v) => !v)}>
          Por reponer
        </button>
        <button className="boton primario" onClick={() => setEditando('nuevo')}>
          <Plus size={18} /> Nuevo producto
        </button>
      </div>

      <div className="lista-gestion">
        <div className="fila-gestion encabezados">
          <span />
          <span>Producto</span>
          <span>Categoría</span>
          <span>Precio</span>
          <span>Inventario</span>
          <span>Venta</span>
          <span />
        </div>
        {lista.map((p) => {
          const claseStock = !p.controlStock ? 'libre' : p.stock <= 0 ? 'cero' : p.stock <= p.stockMinimo ? 'bajo' : '';
          return (
            <div className="fila-gestion" key={p.id}>
              <div className="miniatura">
                <ImagenProducto foto={p.foto} arte={p.arte} tono={p.tono} nombre={p.nombre} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="nombre">{p.nombre}</div>
                <div className="desc">{p.descripcion || '—'}</div>
              </div>
              <span>{nombreCat.get(p.categoriaId) ?? 'Sin categoría'}</span>
              <b className="tabular">{dinero(p.precio)}</b>
              <span className={`stock ${claseStock}`}>{!p.controlStock ? 'Sin control' : p.stock <= 0 ? 'Agotado' : `${p.stock} unid.`}</span>
              <Interruptor etiqueta={`Disponible ${p.nombre}`} encendido={p.disponible} onCambio={(v) => void guardarProducto({ ...p, disponible: v })} />
              <button className="mini-boton" onClick={() => setEditando(p)} aria-label={`Editar ${p.nombre}`}>
                <Pencil size={16} />
              </button>
            </div>
          );
        })}
        {lista.length === 0 && <div className="vacio">No hay productos con ese filtro.</div>}
      </div>

      {editando && <FormProducto producto={editando === 'nuevo' ? null : editando} categoriaInicial={cat !== 'todas' ? cat : undefined} onCerrar={() => setEditando(null)} />}
    </>
  );
}

/** Copia profunda (compatible con navegadores antiguos) */
function clonar<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

const ARTES = Object.keys(NOMBRE_ARTE).filter((a) => a !== 'granos') as Arte[];

function FormProducto({ producto, categoriaInicial, onCerrar }: { producto: Producto | null; categoriaInicial?: string; onCerrar: () => void }) {
  const categorias = useTienda((s) => s.categorias);
  const grupos = useTienda((s) => s.ajustes.gruposMod);
  const productos = useTienda((s) => s.productos);
  const guardarProducto = useTienda((s) => s.guardarProducto);
  const borrarProducto = useTienda((s) => s.borrarProducto);
  const confirmar = useTienda((s) => s.confirmar);
  const avisar = useTienda((s) => s.avisar);
  const archivoRef = useRef<HTMLInputElement>(null);

  const [p, setP] = useState<Producto>(
    () =>
      producto ?? {
        id: uid(),
        nombre: '',
        categoriaId: categoriaInicial ?? categorias[0]?.id ?? '',
        precio: 0,
        descripcion: '',
        arte: 'latte',
        modificadores: ['tamano', 'leche', 'azucar', 'extras'],
        disponible: true,
        controlStock: false,
        stock: 0,
        stockMinimo: 0,
        orden: Math.max(0, ...productos.map((x) => x.orden)) + 1,
      },
  );
  const [precioTxt, setPrecioTxt] = useState(producto ? String(producto.precio).replace('.', ',') : '');
  const set = (c: Partial<Producto>) => setP((x) => ({ ...x, ...c }));

  const subirFoto = async (f: File | undefined) => {
    if (!f) return;
    try {
      set({ foto: await reducirImagen(f) });
    } catch {
      avisar('No se pudo leer esa imagen', 'error');
    }
  };

  const valido = p.nombre.trim().length > 0 && leerNumero(precioTxt) > 0 && p.categoriaId;

  const guardar = async () => {
    if (!valido) return;
    await guardarProducto({ ...p, nombre: p.nombre.trim(), descripcion: p.descripcion.trim(), precio: leerNumero(precioTxt) });
    avisar(producto ? 'Producto actualizado' : 'Producto creado');
    onCerrar();
  };

  return (
    <Modal
      titulo={producto ? 'Editar producto' : 'Nuevo producto'}
      tamano="ancho"
      onCerrar={onCerrar}
      pie={
        <>
          {producto && (
            <button
              className="boton peligro"
              onClick={async () => {
                if (await confirmar({ titulo: `¿Eliminar "${producto.nombre}"?`, texto: 'El producto desaparecerá del menú. Las ventas pasadas no se modifican.', boton: 'Eliminar', peligro: true })) {
                  await borrarProducto(producto.id);
                  avisar('Producto eliminado', 'info');
                  onCerrar();
                }
              }}
            >
              <Trash2 size={17} /> Eliminar
            </button>
          )}
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="boton primario" disabled={!valido} onClick={guardar}>
            Guardar producto
          </button>
        </>
      }
    >
      <div className="form-producto">
        <div className="foto-editor">
          <div className="vista">
            <ImagenProducto foto={p.foto} arte={p.arte} tono={p.tono} nombre={p.nombre || 'Producto'} />
          </div>
          <input ref={archivoRef} type="file" accept="image/*" hidden onChange={(e) => void subirFoto(e.target.files?.[0])} />
          <button className="boton suave" onClick={() => archivoRef.current?.click()}>
            <Camera size={18} /> {p.foto ? 'Cambiar foto' : 'Subir o tomar foto'}
          </button>
          {p.foto ? (
            <button className="boton chico" onClick={() => set({ foto: undefined })}>
              <ImageOff size={16} /> Quitar foto y usar dibujo
            </button>
          ) : (
            <>
              <div className="campo-titulo">O elige un dibujo</div>
              <div className="selector-arte">
                {ARTES.map((a) => (
                  <button key={a} className={p.arte === a ? 'activo' : ''} onClick={() => set({ arte: a })} title={NOMBRE_ARTE[a]} aria-label={NOMBRE_ARTE[a]}>
                    <Ilustracion arte={a} tono={p.arte === a ? p.tono : undefined} />
                  </button>
                ))}
              </div>
              <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <input type="color" className="color-tono" value={p.tono ?? TONO_DEFECTO[p.arte]} onChange={(e) => set({ tono: e.target.value })} />
                <span>Color del dibujo</span>
                {p.tono && (
                  <button className="mini-boton" onClick={() => set({ tono: undefined })} aria-label="Color original">
                    <X size={15} />
                  </button>
                )}
              </label>
            </>
          )}
        </div>

        <div className="campos-form">
          <label className="campo">
            <span>Nombre</span>
            <input className="entrada" value={p.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Ej. Latte de avellana" autoFocus={!producto} />
          </label>
          <div className="fila-campos">
            <label className="campo">
              <span>Precio de venta {useTienda.getState().ajustes.preciosIncluyenIva ? '(con IVA)' : '(sin IVA)'}</span>
              <input className="entrada" inputMode="decimal" value={precioTxt} onChange={(e) => setPrecioTxt(e.target.value)} placeholder="0,00" />
            </label>
            <label className="campo">
              <span>Categoría</span>
              <select className="entrada" value={p.categoriaId} onChange={(e) => set({ categoriaId: e.target.value })}>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="campo">
            <span>Descripción corta</span>
            <input className="entrada" value={p.descripcion} onChange={(e) => set({ descripcion: e.target.value })} placeholder="Aparece al personalizar el producto" />
          </label>

          <div>
            <div className="campo-titulo" style={{ marginBottom: 8 }}>
              Opciones que el cliente puede elegir
            </div>
            <div className="casillas">
              {grupos.map((g) => {
                const activo = p.modificadores.includes(g.id);
                return (
                  <label key={g.id} className={`casilla ${activo ? 'activa' : ''}`}>
                    <input type="checkbox" checked={activo} onChange={() => set({ modificadores: activo ? p.modificadores.filter((x) => x !== g.id) : [...p.modificadores, g.id] })} />
                    {g.nombre}
                  </label>
                );
              })}
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--borde)', paddingTop: 4 }}>
            <div className="fila-interruptor">
              <span>
                <b>Disponible para vender</b>
                <small>Apágalo si hoy no hay este producto</small>
              </span>
              <Interruptor etiqueta="Disponible" encendido={p.disponible} onCambio={(v) => set({ disponible: v })} />
            </div>
            <div className="fila-interruptor">
              <span>
                <b>Controlar inventario</b>
                <small>Descuenta unidades con cada venta y avisa cuando queda poco</small>
              </span>
              <Interruptor etiqueta="Controlar inventario" encendido={p.controlStock} onCambio={(v) => set({ controlStock: v })} />
            </div>
            {p.controlStock && (
              <div className="fila-campos">
                <label className="campo">
                  <span>Unidades disponibles</span>
                  <input className="entrada" inputMode="numeric" value={p.stock} onChange={(e) => set({ stock: Math.max(0, Math.floor(leerNumero(e.target.value))) })} />
                </label>
                <label className="campo">
                  <span>Avisar cuando queden</span>
                  <input className="entrada" inputMode="numeric" value={p.stockMinimo} onChange={(e) => set({ stockMinimo: Math.max(0, Math.floor(leerNumero(e.target.value))) })} />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ───────── Categorías ───────── */

function ListaCategorias() {
  const categorias = useTienda((s) => s.categorias);
  const productos = useTienda((s) => s.productos);
  const guardarCategoria = useTienda((s) => s.guardarCategoria);
  const borrarCategoria = useTienda((s) => s.borrarCategoria);
  const avisar = useTienda((s) => s.avisar);
  const confirmar = useTienda((s) => s.confirmar);
  const [editando, setEditando] = useState<Categoria | null>(null);

  const mover = async (i: number, d: -1 | 1) => {
    const a = categorias[i];
    const b = categorias[i + d];
    if (!a || !b) return;
    await guardarCategoria({ ...a, orden: b.orden });
    await guardarCategoria({ ...b, orden: a.orden });
  };

  return (
    <>
      <div className="barra-filtros">
        <span className="ayuda" style={{ flex: 1 }}>
          El orden de aquí es el orden en que aparecen las categorías en la pantalla de ventas.
        </span>
        <button className="boton primario" onClick={() => setEditando({ id: uid(), nombre: '', arte: 'latte', orden: Math.max(0, ...categorias.map((c) => c.orden)) + 1 })}>
          <Plus size={18} /> Nueva categoría
        </button>
      </div>
      <div className="lista-gestion">
        {categorias.map((c, i) => {
          const n = productos.filter((p) => p.categoriaId === c.id).length;
          return (
            <div key={c.id} className="tarjeta" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 14px' }}>
              <div className="mini-arte">
                <Ilustracion arte={c.arte} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{c.nombre}</b>
                <div className="ayuda">{cuantos(n, 'producto')}</div>
              </div>
              <button className="mini-boton" disabled={i === 0} onClick={() => void mover(i, -1)} aria-label="Subir">
                <ArrowUp size={16} />
              </button>
              <button className="mini-boton" disabled={i === categorias.length - 1} onClick={() => void mover(i, 1)} aria-label="Bajar">
                <ArrowDown size={16} />
              </button>
              <button className="mini-boton" onClick={() => setEditando(c)} aria-label="Editar">
                <Pencil size={16} />
              </button>
              <button
                className="mini-boton peligro"
                aria-label="Eliminar"
                onClick={async () => {
                  if (n > 0) return avisar(`Primero mueve o elimina los ${n} productos de esta categoría`, 'error');
                  if (await confirmar({ titulo: `¿Eliminar "${c.nombre}"?`, texto: 'La categoría está vacía y se eliminará.', boton: 'Eliminar', peligro: true })) {
                    await borrarCategoria(c.id);
                  }
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          );
        })}
      </div>
      {editando && (
        <FormCategoria
          categoria={editando}
          onCerrar={() => setEditando(null)}
          onGuardar={async (c) => {
            await guardarCategoria(c);
            avisar('Categoría guardada');
            setEditando(null);
          }}
        />
      )}
    </>
  );
}

function FormCategoria({ categoria, onCerrar, onGuardar }: { categoria: Categoria; onCerrar: () => void; onGuardar: (c: Categoria) => void }) {
  const [c, setC] = useState(categoria);
  return (
    <Modal
      titulo={categoria.nombre ? 'Editar categoría' : 'Nueva categoría'}
      onCerrar={onCerrar}
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="boton primario" disabled={!c.nombre.trim()} onClick={() => onGuardar({ ...c, nombre: c.nombre.trim() })}>
            Guardar
          </button>
        </>
      }
    >
      <label className="campo" style={{ marginBottom: 14 }}>
        <span>Nombre</span>
        <input className="entrada" autoFocus value={c.nombre} onChange={(e) => setC({ ...c, nombre: e.target.value })} placeholder="Ej. Bebidas sin café" />
      </label>
      <div className="campo-titulo" style={{ marginBottom: 8 }}>
        Dibujo de la tarjeta
      </div>
      <div className="selector-arte" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))' }}>
        {(Object.keys(NOMBRE_ARTE) as Arte[]).map((a) => (
          <button key={a} className={c.arte === a ? 'activo' : ''} onClick={() => setC({ ...c, arte: a })} title={NOMBRE_ARTE[a]}>
            <Ilustracion arte={a} />
          </button>
        ))}
      </div>
    </Modal>
  );
}

/* ───────── Opciones (tamaños, leches, extras…) ───────── */

function EditorOpciones() {
  const grupos = useTienda((s) => s.ajustes.gruposMod);
  const guardarAjustes = useTienda((s) => s.guardarAjustes);
  const avisar = useTienda((s) => s.avisar);
  const [borrador, setBorrador] = useState<GrupoMod[]>(() => clonar(grupos));
  const [precios, setPrecios] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const g of grupos) for (const o of g.opciones) m[`${g.id}/${o.id}`] = o.precio ? String(o.precio).replace('.', ',') : '';
    return m;
  });
  const cambiado = JSON.stringify(borrador) !== JSON.stringify(grupos) || borrador.some((g) => g.opciones.some((o) => leerNumero(precios[`${g.id}/${o.id}`] ?? '') !== o.precio));

  const editarGrupo = (gid: string, c: Partial<GrupoMod>) => setBorrador((b) => b.map((g) => (g.id === gid ? { ...g, ...c } : g)));

  const guardar = async () => {
    const limpio = borrador
      .filter((g) => g.nombre.trim())
      .map((g) => {
        const opciones = g.opciones.filter((o) => o.nombre.trim()).map((o) => ({ ...o, nombre: o.nombre.trim(), precio: leerNumero(precios[`${g.id}/${o.id}`] ?? '') }));
        const defecto = g.tipo === 'unico' ? (opciones.some((o) => o.id === g.defecto) ? g.defecto : opciones[0]?.id) : undefined;
        return { ...g, nombre: g.nombre.trim(), opciones, defecto };
      });
    await guardarAjustes({ gruposMod: limpio });
    setBorrador(clonar(limpio));
    avisar('Opciones guardadas');
  };

  return (
    <>
      <div className="barra-filtros">
        <span className="ayuda" style={{ flex: 1 }}>
          Estas opciones aparecen al personalizar un producto. El precio se suma al del producto. La opción marcada como “por defecto” se aplica al tocar +.
        </span>
        <button
          className="boton"
          onClick={() => {
            const id = uid();
            setBorrador((b) => [...b, { id, nombre: 'Nuevo grupo', tipo: 'unico', opciones: [{ id: uid(), nombre: 'Opción 1', precio: 0 }] }]);
          }}
        >
          <Plus size={18} /> Nuevo grupo
        </button>
        <button className="boton primario" disabled={!cambiado} onClick={guardar}>
          Guardar cambios
        </button>
      </div>
      {borrador.map((g) => (
        <div key={g.id} className="editor-grupo">
          <div className="cab">
            <input className="entrada" style={{ flex: 1, minWidth: 160, fontWeight: 700 }} value={g.nombre} onChange={(e) => editarGrupo(g.id, { nombre: e.target.value })} />
            <select className="entrada" style={{ width: 'auto' }} value={g.tipo} onChange={(e) => editarGrupo(g.id, { tipo: e.target.value as GrupoMod['tipo'] })}>
              <option value="unico">Elige uno</option>
              <option value="multiple">Puede elegir varios</option>
            </select>
            <button className="mini-boton peligro" onClick={() => setBorrador((b) => b.filter((x) => x.id !== g.id))} aria-label="Eliminar grupo">
              <Trash2 size={16} />
            </button>
          </div>
          {g.opciones.map((o) => (
            <div key={o.id} className="editor-opcion">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {g.tipo === 'unico' && (
                  <input type="radio" name={`def-${g.id}`} checked={g.defecto === o.id} onChange={() => editarGrupo(g.id, { defecto: o.id })} title="Por defecto" style={{ width: 20, height: 20, accentColor: 'var(--verde-700)' }} />
                )}
                <input className="entrada" value={o.nombre} onChange={(e) => editarGrupo(g.id, { opciones: g.opciones.map((x) => (x.id === o.id ? { ...x, nombre: e.target.value } : x)) })} />
              </div>
              <input className="entrada" inputMode="decimal" placeholder="+ $0,00" value={precios[`${g.id}/${o.id}`] ?? ''} onChange={(e) => setPrecios({ ...precios, [`${g.id}/${o.id}`]: e.target.value })} />
              <button className="mini-boton" onClick={() => editarGrupo(g.id, { opciones: g.opciones.filter((x) => x.id !== o.id) })} aria-label="Quitar opción">
                <X size={16} />
              </button>
            </div>
          ))}
          <button className="boton chico suave" onClick={() => editarGrupo(g.id, { opciones: [...g.opciones, { id: uid(), nombre: '', precio: 0 }] })}>
            <Plus size={15} /> Agregar opción
          </button>
        </div>
      ))}
    </>
  );
}
