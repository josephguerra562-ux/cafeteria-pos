import { useMemo, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { useTienda } from '../lib/store';
import { dinero, r2 } from '../lib/calculos';
import type { LineaPedido, Producto, SeleccionMod } from '../lib/tipos';
import { Contador, Modal } from './comunes';
import { ImagenProducto } from './Ilustracion';

const NOTAS_RAPIDAS = ['Extra caliente', 'Tibio', 'Bien cargado', 'Suave', 'Sin espuma', 'Separar crema', 'Para llevar'];

export function ModalPersonalizar({ producto, linea, onCerrar }: { producto: Producto; linea?: LineaPedido; onCerrar: () => void }) {
  const grupos = useTienda((s) => s.ajustes.gruposMod);
  const agregar = useTienda((s) => s.agregar);
  const actualizarLinea = useTienda((s) => s.actualizarLinea);
  const quitarLinea = useTienda((s) => s.quitarLinea);
  const avisar = useTienda((s) => s.avisar);

  const aplicables = useMemo(() => grupos.filter((g) => producto.modificadores.includes(g.id)), [grupos, producto]);

  const [elegidos, setElegidos] = useState<Record<string, string[]>>(() => {
    const inicial: Record<string, string[]> = {};
    for (const g of aplicables) {
      if (linea) inicial[g.id] = linea.mods.filter((m) => m.grupoId === g.id).map((m) => m.opcionId);
      else inicial[g.id] = g.tipo === 'unico' ? [g.defecto ?? g.opciones[0]?.id].filter(Boolean) as string[] : [];
    }
    return inicial;
  });
  const [nota, setNota] = useState(linea?.nota ?? '');
  const [cantidad, setCantidad] = useState(linea?.cantidad ?? 1);

  const mods: SeleccionMod[] = useMemo(() => {
    const out: SeleccionMod[] = [];
    for (const g of aplicables) {
      for (const opId of elegidos[g.id] ?? []) {
        const op = g.opciones.find((o) => o.id === opId);
        if (op) out.push({ grupoId: g.id, grupo: g.nombre, opcionId: op.id, nombre: op.nombre, precio: op.precio, defecto: g.tipo === 'unico' && op.id === g.defecto });
      }
    }
    return out;
  }, [aplicables, elegidos]);

  const unitario = r2(producto.precio + mods.reduce((s, m) => s + m.precio, 0));

  const elegir = (grupoId: string, opId: string, multiple: boolean) => {
    setElegidos((prev) => {
      const actual = prev[grupoId] ?? [];
      if (!multiple) return { ...prev, [grupoId]: [opId] };
      return { ...prev, [grupoId]: actual.includes(opId) ? actual.filter((x) => x !== opId) : [...actual, opId] };
    });
  };

  const guardar = () => {
    if (linea) {
      actualizarLinea(linea.uid, { mods, nota: nota.trim(), cantidad });
      avisar('Cambios guardados');
    } else {
      agregar(producto, { mods, nota: nota.trim(), cantidad });
    }
    onCerrar();
  };

  return (
    <Modal
      titulo={linea ? 'Editar producto' : 'Personalizar'}
      onCerrar={onCerrar}
      pie={
        <>
          {linea && (
            <button
              className="boton peligro"
              onClick={() => {
                quitarLinea(linea.uid);
                onCerrar();
              }}
            >
              <Trash2 size={17} /> Quitar
            </button>
          )}
          <Contador valor={cantidad} grande papeleraEnUno={false} onMenos={() => setCantidad((c) => Math.max(1, c - 1))} onMas={() => setCantidad((c) => c + 1)} />
          <span className="espacio" />
          <button className="boton primario" style={{ minWidth: 200 }} onClick={guardar}>
            <Check size={18} />
            {linea ? 'Guardar' : 'Agregar'} · <span className="tabular">{dinero(unitario * cantidad)}</span>
          </button>
        </>
      }
    >
      <div className="personalizar-cabecera">
        <div className="foto">
          <ImagenProducto foto={producto.foto} arte={producto.arte} tono={producto.tono} nombre={producto.nombre} />
        </div>
        <div>
          <h3>{producto.nombre}</h3>
          {producto.descripcion && <p>{producto.descripcion}</p>}
          <div className="precio-grande tabular">
            {dinero(unitario)}
            {unitario !== producto.precio && <small style={{ color: 'var(--gris)', fontWeight: 600, fontSize: 13 }}> (base {dinero(producto.precio)})</small>}
          </div>
        </div>
      </div>

      {aplicables.map((g) => (
        <div className="grupo-opciones" key={g.id}>
          <h4>
            {g.nombre}
            <small>{g.tipo === 'multiple' ? 'puedes elegir varios' : 'elige uno'}</small>
          </h4>
          <div className="opciones">
            {g.opciones.map((o) => {
              const activa = (elegidos[g.id] ?? []).includes(o.id);
              return (
                <button key={o.id} className={`opcion ${activa ? 'activa' : ''}`} onClick={() => elegir(g.id, o.id, g.tipo === 'multiple')} aria-pressed={activa}>
                  {g.tipo === 'multiple' && activa && <Check size={15} />}
                  {o.nombre}
                  {o.precio > 0 && <small>+{dinero(o.precio)}</small>}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className="grupo-opciones">
        <h4>
          Observaciones <small>opcional</small>
        </h4>
        <textarea className="entrada" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. sin canela, poco dulce, servir en vaso…" rows={2} />
        <div className="opciones" style={{ marginTop: 8 }}>
          {NOTAS_RAPIDAS.map((n) => (
            <button key={n} className="opcion" style={{ minHeight: 36, fontSize: 13 }} onClick={() => setNota((t) => (t.includes(n) ? t : t ? `${t}, ${n.toLowerCase()}` : n))}>
              + {n}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
