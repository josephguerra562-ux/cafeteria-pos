import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, History, PackagePlus, Pencil, Plus, Search, ShoppingCart, Trash2, TrendingDown, X } from 'lucide-react';
import { useTienda } from '../lib/store';
import { dinero, fecha, hora, leerNumero, r2, uid } from '../lib/calculos';
import { estadoInsumo, formatoCantidad, NOMBRE_UNIDAD } from '../lib/inventario';
import { movimientosEntre } from '../lib/db';
import type { Insumo, ItemMovimiento, Movimiento, TipoMovimiento, Unidad } from '../lib/tipos';
import { Interruptor, Modal } from '../components/comunes';

type Filtro = 'todos' | 'reponer' | 'agotados';

/** Unidades para escribir cantidades (se guardan siempre en g, ml o unidades) */
const ESCALAS: Record<Unidad, [string, number][]> = {
  g: [
    ['g', 1],
    ['kg', 1000],
  ],
  ml: [
    ['ml', 1],
    ['L', 1000],
  ],
  unid: [['unid.', 1]],
};

function costoVisible(ins: Insumo): string {
  if (ins.unidad === 'g') return `${dinero(ins.costo * 1000)} / kg`;
  if (ins.unidad === 'ml') return `${dinero(ins.costo * 1000)} / L`;
  return `${dinero(ins.costo)} / unid.`;
}

const NOMBRE_TIPO_MOV: Record<TipoMovimiento, string> = {
  inicial: 'Stock inicial',
  compra: 'Compra',
  venta: 'Venta',
  anulacion: 'Venta anulada (devuelto)',
  ajuste: 'Ajuste por conteo',
  merma: 'Merma',
};

export function Inventario() {
  const insumos = useTienda((s) => s.insumos);
  const stock = useTienda((s) => s.stock);
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [modal, setModal] = useState<null | { tipo: 'compra' } | { tipo: 'nuevo' } | { tipo: 'editar' | 'conteo' | 'merma' | 'historial'; insumo: Insumo }>(null);

  const conteo = useMemo(() => {
    let reponer = 0;
    let agotados = 0;
    let valor = 0;
    for (const i of insumos) {
      const e = estadoInsumo(i, stock[i.id] ?? 0);
      if (e !== 'ok') reponer++;
      if (e === 'agotado') agotados++;
      valor += Math.max(0, stock[i.id] ?? 0) * i.costo;
    }
    return { reponer, agotados, valor: r2(valor) };
  }, [insumos, stock]);

  const lista = insumos.filter((i) => {
    const e = estadoInsumo(i, stock[i.id] ?? 0);
    if (filtro === 'reponer' && e === 'ok') return false;
    if (filtro === 'agotados' && e !== 'agotado') return false;
    return !q || i.nombre.toLowerCase().includes(q.toLowerCase());
  });

  return (
    <div className="pagina">
      <div className="pagina-cabecera">
        <h1>
          Inventario
          <small className="tabular">
            {insumos.length} insumos · valor aproximado {dinero(conteo.valor)}
          </small>
        </h1>
        <button className="boton" onClick={() => setModal({ tipo: 'nuevo' })}>
          <Plus size={18} /> Nuevo insumo
        </button>
        <button className="boton primario" onClick={() => setModal({ tipo: 'compra' })}>
          <ShoppingCart size={18} /> Registrar compra
        </button>
      </div>

      <div className="barra-filtros">
        <label className="buscador">
          <Search size={18} color="var(--verde-700)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar insumo…" />
        </label>
        <div className="pildoras">
          {(
            [
              ['todos', 'Todos', insumos.length],
              ['reponer', 'Por reponer', conteo.reponer],
              ['agotados', 'Agotados', conteo.agotados],
            ] as [Filtro, string, number][]
          ).map(([id, n, c]) => (
            <button key={id} className={`pildora ${filtro === id ? 'activa' : ''}`} onClick={() => setFiltro(id)}>
              {n} <span className="num">{c}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="ayuda" style={{ marginTop: -4 }}>
        Cada venta descuenta sola los insumos según la receta del producto (Productos → editar → Receta). Las compras suman; el conteo físico corrige la diferencia.
      </p>

      <div className="lista-gestion">
        {lista.map((i) => {
          const hay = stock[i.id] ?? 0;
          const e = estadoInsumo(i, hay);
          return (
            <div key={i.id} className="fila-insumo">
              <button className="info" onClick={() => setModal({ tipo: 'historial', insumo: i })} title="Ver movimientos">
                <b>{i.nombre}</b>
                <span className="ayuda">
                  Mínimo {formatoCantidad(i.stockMinimo, i.unidad)} · {costoVisible(i)}
                  {i.bloquear ? ' · no deja vender sin stock' : ''}
                </span>
              </button>
              <span className={`stock ${e === 'agotado' ? 'cero' : e === 'bajo' ? 'bajo' : ''}`}>{e === 'agotado' && hay <= 0 ? 'Agotado' : formatoCantidad(hay, i.unidad)}</span>
              <div className="acciones">
                <button className="mini-boton" title="Conteo físico" aria-label={`Contar ${i.nombre}`} onClick={() => setModal({ tipo: 'conteo', insumo: i })}>
                  <ClipboardCheck size={16} />
                </button>
                <button className="mini-boton" title="Registrar merma" aria-label={`Merma de ${i.nombre}`} onClick={() => setModal({ tipo: 'merma', insumo: i })}>
                  <TrendingDown size={16} />
                </button>
                <button className="mini-boton" title="Editar" aria-label={`Editar ${i.nombre}`} onClick={() => setModal({ tipo: 'editar', insumo: i })}>
                  <Pencil size={16} />
                </button>
              </div>
            </div>
          );
        })}
        {lista.length === 0 && <div className="vacio">No hay insumos con ese filtro.</div>}
      </div>

      {modal?.tipo === 'compra' && <ModalCompra onCerrar={() => setModal(null)} />}
      {modal?.tipo === 'nuevo' && <ModalInsumo onCerrar={() => setModal(null)} />}
      {modal?.tipo === 'editar' && <ModalInsumo insumo={modal.insumo} onCerrar={() => setModal(null)} />}
      {modal?.tipo === 'conteo' && <ModalConteo insumo={modal.insumo} onCerrar={() => setModal(null)} />}
      {modal?.tipo === 'merma' && <ModalMerma insumo={modal.insumo} onCerrar={() => setModal(null)} />}
      {modal?.tipo === 'historial' && <ModalHistorial insumo={modal.insumo} onCerrar={() => setModal(null)} />}
    </div>
  );
}

/** Campo de cantidad con unidad (g/kg, ml/L) */
function CampoCantidad({ unidad, valor, onCambio, etiqueta, autoFocus }: { unidad: Unidad; valor: string; onCambio: (txt: string, enBase: number) => void; etiqueta?: string; autoFocus?: boolean }) {
  const escalas = ESCALAS[unidad];
  const [escala, setEscala] = useState(escalas.length > 1 ? 1 : 0);
  const factor = escalas[escala][1];
  return (
    <label className="campo">
      {etiqueta && <span>{etiqueta}</span>}
      <div className="cantidad-unidad">
        <input className="entrada tabular" inputMode="decimal" autoFocus={autoFocus} value={valor} onChange={(e) => onCambio(e.target.value, leerNumero(e.target.value) * factor)} placeholder="0" />
        {escalas.length > 1 ? (
          <select
            className="entrada"
            value={escala}
            onChange={(e) => {
              const n = Number(e.target.value);
              setEscala(n);
              onCambio(valor, leerNumero(valor) * escalas[n][1]);
            }}
          >
            {escalas.map(([n], i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
        ) : (
          <span className="unidad-fija">{escalas[0][0]}</span>
        )}
      </div>
    </label>
  );
}

interface FilaCompra {
  clave: string;
  insumoId: string;
  txt: string;
  cantidad: number;
  costoTxt: string;
}

function ModalCompra({ onCerrar }: { onCerrar: () => void }) {
  const insumos = useTienda((s) => s.insumos);
  const registrarMovimiento = useTienda((s) => s.registrarMovimiento);
  const avisar = useTienda((s) => s.avisar);
  const [filas, setFilas] = useState<FilaCompra[]>([{ clave: uid(), insumoId: insumos[0]?.id ?? '', txt: '', cantidad: 0, costoTxt: '' }]);
  const [nota, setNota] = useState('');
  const mapa = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos]);
  const validas = filas.filter((f) => f.insumoId && f.cantidad > 0);
  const total = r2(validas.reduce((s, f) => s + leerNumero(f.costoTxt), 0));
  const cambiar = (clave: string, c: Partial<FilaCompra>) => setFilas((fs) => fs.map((f) => (f.clave === clave ? { ...f, ...c } : f)));

  return (
    <Modal
      titulo="Registrar compra"
      tamano="ancho"
      onCerrar={onCerrar}
      pie={
        <>
          <span className="ayuda tabular">Total de la compra: {dinero(total)}</span>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            className="boton primario"
            disabled={!validas.length}
            onClick={() => {
              const items: ItemMovimiento[] = validas.map((f) => {
                const costoTotal = leerNumero(f.costoTxt);
                return { insumoId: f.insumoId, cantidad: f.cantidad, costo: costoTotal > 0 ? costoTotal / f.cantidad : undefined };
              });
              registrarMovimiento('compra', items, nota.trim() || 'Compra');
              avisar('Compra registrada');
              onCerrar();
            }}
          >
            <PackagePlus size={18} /> Guardar compra
          </button>
        </>
      }
    >
      <p className="ayuda" style={{ marginTop: 0 }}>
        Lo que compraste se suma al inventario. Si pones cuánto pagaste, la app actualiza el costo de cada insumo (para calcular tus márgenes).
      </p>
      {filas.map((f) => {
        const ins = mapa.get(f.insumoId);
        return (
          <div key={f.clave} className="fila-compra">
            <label className="campo">
              <span>Insumo</span>
              <select className="entrada" value={f.insumoId} onChange={(e) => cambiar(f.clave, { insumoId: e.target.value, txt: '', cantidad: 0 })}>
                {insumos.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nombre}
                  </option>
                ))}
              </select>
            </label>
            {ins && <CampoCantidad key={f.insumoId} etiqueta="Cantidad" unidad={ins.unidad} valor={f.txt} onCambio={(txt, cantidad) => cambiar(f.clave, { txt, cantidad })} />}
            <label className="campo">
              <span>Pagaste ($)</span>
              <input className="entrada tabular" inputMode="decimal" value={f.costoTxt} onChange={(e) => cambiar(f.clave, { costoTxt: e.target.value })} placeholder="opcional" />
            </label>
            <button className="mini-boton peligro" aria-label="Quitar fila" disabled={filas.length === 1} onClick={() => setFilas((fs) => fs.filter((x) => x.clave !== f.clave))}>
              <X size={16} />
            </button>
          </div>
        );
      })}
      <button className="boton chico suave" onClick={() => setFilas((fs) => [...fs, { clave: uid(), insumoId: insumos[0]?.id ?? '', txt: '', cantidad: 0, costoTxt: '' }])}>
        <Plus size={15} /> Agregar otro insumo
      </button>
      <label className="campo" style={{ marginTop: 14 }}>
        <span>Proveedor o nota</span>
        <input className="entrada" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Distribuidora El Café, factura 001-002-345" />
      </label>
    </Modal>
  );
}

function ModalConteo({ insumo, onCerrar }: { insumo: Insumo; onCerrar: () => void }) {
  const hay = useTienda((s) => s.stock[insumo.id] ?? 0);
  const registrarMovimiento = useTienda((s) => s.registrarMovimiento);
  const avisar = useTienda((s) => s.avisar);
  const [txt, setTxt] = useState('');
  const [real, setReal] = useState<number | null>(null);
  const diferencia = real === null ? 0 : r2(real - hay);
  return (
    <Modal
      titulo={`Conteo físico: ${insumo.nombre}`}
      tamano="chico"
      onCerrar={onCerrar}
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            className="boton primario"
            disabled={real === null || txt === ''}
            onClick={() => {
              if (diferencia !== 0) registrarMovimiento('ajuste', [{ insumoId: insumo.id, cantidad: diferencia }], 'Conteo físico');
              avisar(diferencia === 0 ? 'El conteo coincide' : 'Inventario corregido');
              onCerrar();
            }}
          >
            Guardar conteo
          </button>
        </>
      }
    >
      <p className="ayuda" style={{ marginTop: 0 }}>
        Según la app hay <b>{formatoCantidad(hay, insumo.unidad)}</b>. Cuenta o pesa lo que hay realmente y escríbelo.
      </p>
      <CampoCantidad
        etiqueta="Hay realmente"
        autoFocus
        unidad={insumo.unidad}
        valor={txt}
        onCambio={(t, n) => {
          setTxt(t);
          setReal(t === '' ? null : n);
        }}
      />
      {real !== null && txt !== '' && (
        <div className={`cambio ${diferencia !== 0 ? 'falta' : ''}`}>
          <span>{diferencia === 0 ? 'Coincide' : diferencia > 0 ? 'Hay de más' : 'Falta'}</span>
          <b className="tabular">{formatoCantidad(Math.abs(diferencia), insumo.unidad)}</b>
        </div>
      )}
    </Modal>
  );
}

const MOTIVOS_MERMA = ['Se venció', 'Se dañó', 'Se derramó', 'Prueba / cortesía'];

function ModalMerma({ insumo, onCerrar }: { insumo: Insumo; onCerrar: () => void }) {
  const registrarMovimiento = useTienda((s) => s.registrarMovimiento);
  const avisar = useTienda((s) => s.avisar);
  const [txt, setTxt] = useState('');
  const [cantidad, setCantidad] = useState(0);
  const [motivo, setMotivo] = useState('');
  return (
    <Modal
      titulo={`Merma: ${insumo.nombre}`}
      tamano="chico"
      onCerrar={onCerrar}
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            className="boton primario"
            disabled={cantidad <= 0}
            onClick={() => {
              registrarMovimiento('merma', [{ insumoId: insumo.id, cantidad: -cantidad }], motivo || 'Merma');
              avisar('Merma registrada', 'info');
              onCerrar();
            }}
          >
            Registrar merma
          </button>
        </>
      }
    >
      <p className="ayuda" style={{ marginTop: 0 }}>
        Lo que se perdió y no se vendió. Se descuenta del inventario.
      </p>
      <CampoCantidad
        etiqueta="Cantidad perdida"
        autoFocus
        unidad={insumo.unidad}
        valor={txt}
        onCambio={(t, n) => {
          setTxt(t);
          setCantidad(n);
        }}
      />
      <div className="opciones" style={{ marginTop: 12 }}>
        {MOTIVOS_MERMA.map((m) => (
          <button key={m} className={`opcion ${motivo === m ? 'activa' : ''}`} style={{ minHeight: 38, fontSize: 13 }} onClick={() => setMotivo(m)}>
            {m}
          </button>
        ))}
      </div>
    </Modal>
  );
}

function ModalInsumo({ insumo, onCerrar }: { insumo?: Insumo; onCerrar: () => void }) {
  const insumos = useTienda((s) => s.insumos);
  const productos = useTienda((s) => s.productos);
  const guardarInsumo = useTienda((s) => s.guardarInsumo);
  const borrarInsumo = useTienda((s) => s.borrarInsumo);
  const confirmar = useTienda((s) => s.confirmar);
  const avisar = useTienda((s) => s.avisar);
  const [i, setI] = useState<Insumo>(() => insumo ?? { id: uid(), nombre: '', unidad: 'g', stockMinimo: 0, costo: 0, bloquear: false, orden: insumos.reduce((m, x) => Math.max(m, x.orden), 0) + 1 });
  const factor = i.unidad === 'unid' ? 1 : 1000;
  const [costoTxt, setCostoTxt] = useState(insumo ? String(r2(insumo.costo * factor)).replace('.', ',') : '');
  const [minTxt, setMinTxt] = useState(insumo ? String(insumo.stockMinimo / factor).replace('.', ',') : '');
  const [iniTxt, setIniTxt] = useState('');
  const unidadGrande = i.unidad === 'g' ? 'kg' : i.unidad === 'ml' ? 'L' : 'unid.';
  const usadoEn = productos.filter((p) => p.receta?.some((r) => r.insumoId === i.id)).length;

  return (
    <Modal
      titulo={insumo ? 'Editar insumo' : 'Nuevo insumo'}
      onCerrar={onCerrar}
      pie={
        <>
          {insumo && (
            <button
              className="boton peligro"
              onClick={async () => {
                if (await confirmar({ titulo: `¿Eliminar "${insumo.nombre}"?`, texto: usadoEn ? `Se usa en ${usadoEn} productos: dejará de descontarse en sus ventas.` : 'Se quitará del inventario.', boton: 'Eliminar', peligro: true })) {
                  borrarInsumo(insumo.id);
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
          <button
            className="boton primario"
            disabled={!i.nombre.trim()}
            onClick={() => {
              const f = i.unidad === 'unid' ? 1 : 1000;
              guardarInsumo({ ...i, nombre: i.nombre.trim(), costo: leerNumero(costoTxt) / f, stockMinimo: leerNumero(minTxt) * f }, insumo ? undefined : leerNumero(iniTxt) * f);
              avisar(insumo ? 'Insumo actualizado' : 'Insumo creado');
              onCerrar();
            }}
          >
            Guardar
          </button>
        </>
      }
    >
      <div className="campos-form">
        <label className="campo">
          <span>Nombre</span>
          <input className="entrada" autoFocus={!insumo} value={i.nombre} onChange={(e) => setI({ ...i, nombre: e.target.value })} placeholder="Ej. Leche entera, Vasos para llevar" />
        </label>
        <label className="campo">
          <span>Se mide en</span>
          <select className="entrada" value={i.unidad} disabled={!!insumo} onChange={(e) => setI({ ...i, unidad: e.target.value as Unidad, bloquear: e.target.value === 'unid' })}>
            {(Object.keys(NOMBRE_UNIDAD) as Unidad[]).map((u) => (
              <option key={u} value={u}>
                {NOMBRE_UNIDAD[u]}
              </option>
            ))}
          </select>
        </label>
        <div className="fila-campos">
          <label className="campo">
            <span>Costo por {unidadGrande}</span>
            <input className="entrada tabular" inputMode="decimal" value={costoTxt} onChange={(e) => setCostoTxt(e.target.value)} placeholder="0,00" />
          </label>
          <label className="campo">
            <span>Avisar cuando queden ({unidadGrande})</span>
            <input className="entrada tabular" inputMode="decimal" value={minTxt} onChange={(e) => setMinTxt(e.target.value)} placeholder="0" />
          </label>
        </div>
        {!insumo && (
          <label className="campo">
            <span>Hay ahora ({unidadGrande})</span>
            <input className="entrada tabular" inputMode="decimal" value={iniTxt} onChange={(e) => setIniTxt(e.target.value)} placeholder="0" />
          </label>
        )}
        <div className="fila-interruptor">
          <span>
            <b>No dejar vender si se acaba</b>
            <small>Útil para lo que se cuenta por unidad (postres, sánduches). Si está apagado, solo avisa.</small>
          </span>
          <Interruptor etiqueta="Bloquear venta sin stock" encendido={i.bloquear} onCambio={(v) => setI({ ...i, bloquear: v })} />
        </div>
        {insumo && usadoEn > 0 && <p className="ayuda">Se usa en la receta de {usadoEn} productos.</p>}
      </div>
    </Modal>
  );
}

function ModalHistorial({ insumo, onCerrar }: { insumo: Insumo; onCerrar: () => void }) {
  const corte = useTienda((s) => s.corte);
  const version = useTienda((s) => s.versionVentas);
  const hay = useTienda((s) => s.stock[insumo.id] ?? 0);
  const [movs, setMovs] = useState<Movimiento[] | null>(null);
  useEffect(() => {
    let vigente = true;
    void movimientosEntre(corte, Infinity).then((m) => {
      if (vigente) setMovs(m.filter((x) => x.items.some((it) => it.insumoId === insumo.id)).sort((a, b) => b.fecha - a.fecha));
    });
    return () => {
      vigente = false;
    };
  }, [corte, insumo.id, version]);

  return (
    <Modal titulo={insumo.nombre} onCerrar={onCerrar} icono={<History size={20} color="var(--verde-700)" />}>
      <p className="ayuda" style={{ marginTop: 0 }}>
        Hay <b>{formatoCantidad(hay, insumo.unidad)}</b>. Movimientos de los últimos 2 meses:
      </p>
      {movs === null ? (
        <div className="cargando-datos">Cargando…</div>
      ) : movs.length === 0 ? (
        <p className="ayuda">Sin movimientos.</p>
      ) : (
        <div className="lista-simple">
          {movs.slice(0, 300).map((m) => {
            const c = m.items.filter((it) => it.insumoId === insumo.id).reduce((s, it) => s + it.cantidad, 0);
            return (
              <div className="item" key={m.id}>
                <span>
                  {NOMBRE_TIPO_MOV[m.tipo]}
                  <div className="ayuda">
                    {fecha(m.fecha)} {hora(m.fecha)}
                    {m.cajero ? ` · ${m.cajero}` : ''}
                    {m.nota && m.tipo !== 'venta' ? ` · ${m.nota}` : ''}
                  </div>
                </span>
                <b className="tabular" style={{ color: c < 0 ? 'var(--rojo)' : 'var(--verde-700)' }}>
                  {c > 0 ? '+' : '−'}
                  {formatoCantidad(Math.abs(c), insumo.unidad)}
                </b>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
