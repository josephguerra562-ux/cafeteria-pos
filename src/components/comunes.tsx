import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert, CircleCheck, Info, Minus, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useTienda } from '../lib/store';

/* ───────── Botón "Atrás" y tecla Esc ─────────
   Cada ventana abierta (o el panel del pedido en el celular) se apila. El botón
   "Atrás" de Android y la tecla Esc cierran SOLO la de arriba, sin salir de la app. */
const pila: { cerrar: () => void }[] = [];
let ignorarAtras = 0;

window.addEventListener('popstate', () => {
  if (ignorarAtras > 0) {
    ignorarAtras--;
    return;
  }
  pila.pop()?.cerrar();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pila.length > 0) {
    e.preventDefault();
    pila[pila.length - 1].cerrar();
  }
});

export function useCerrarConAtras(activo: boolean, onCerrar: () => void) {
  const ref = useRef(onCerrar);
  ref.current = onCerrar;
  useEffect(() => {
    if (!activo) return;
    const entrada = { cerrar: () => ref.current() };
    pila.push(entrada);
    history.pushState({ capa: pila.length }, '');
    return () => {
      const i = pila.indexOf(entrada);
      if (i !== -1) {
        // Se cerró con un botón de la app: se quita la entrada del historial
        pila.splice(i, 1);
        ignorarAtras++;
        history.back();
      }
    };
  }, [activo]);
}

/** Aviso cuando hay una versión nueva de la app lista */
export function AvisoVersion() {
  const hay = useTienda((s) => s.hayActualizacion);
  if (!hay) return null;
  return (
    <button className="boton primario aviso-version" onClick={() => location.reload()}>
      <RefreshCw size={17} /> Versión nueva lista · Tocar para actualizar
    </button>
  );
}

export function Modal({
  titulo,
  onCerrar,
  children,
  pie,
  tamano = 'normal',
  icono,
}: {
  titulo: ReactNode;
  onCerrar: () => void;
  children: ReactNode;
  pie?: ReactNode;
  tamano?: 'chico' | 'normal' | 'ancho';
  icono?: ReactNode;
}) {
  useCerrarConAtras(true, onCerrar);
  useEffect(() => {
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previo;
    };
  }, []);

  return createPortal(
    <div
      className="fondo-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div className={`modal ${tamano === 'normal' ? '' : tamano}`} role="dialog" aria-modal="true">
        <div className="modal-cabecera">
          {icono}
          <h2>{titulo}</h2>
          <button className="boton-icono" onClick={onCerrar} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        <div className="modal-cuerpo">{children}</div>
        {pie && <div className="modal-pie">{pie}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Avisos() {
  const avisos = useTienda((s) => s.avisos);
  return (
    <div className="avisos" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className={`aviso ${a.tipo}`}>
          {a.tipo === 'ok' ? <CircleCheck size={18} /> : a.tipo === 'error' ? <CircleAlert size={18} /> : <Info size={18} />}
          {a.texto}
        </div>
      ))}
    </div>
  );
}

export function DialogoConfirmar() {
  const c = useTienda((s) => s.confirmacion);
  if (!c) return null;
  return (
    <Modal
      titulo={c.titulo}
      tamano="chico"
      onCerrar={() => c.resolver(false)}
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={() => c.resolver(false)}>
            Cancelar
          </button>
          <button className={`boton ${c.peligro ? 'peligro lleno' : 'primario'}`} onClick={() => c.resolver(true)} autoFocus>
            {c.boton}
          </button>
        </>
      }
    >
      <p className="confirmar-texto">{c.texto}</p>
    </Modal>
  );
}

export function Interruptor({ encendido, onCambio, etiqueta }: { encendido: boolean; onCambio: (v: boolean) => void; etiqueta: string }) {
  return <button type="button" role="switch" aria-checked={encendido} aria-label={etiqueta} className={`interruptor ${encendido ? 'encendido' : ''}`} onClick={() => onCambio(!encendido)} />;
}

export function Contador({
  valor,
  onMenos,
  onMas,
  grande,
  papeleraEnUno = true,
}: {
  valor: number;
  onMenos: () => void;
  onMas: () => void;
  grande?: boolean;
  papeleraEnUno?: boolean;
}) {
  const quitar = papeleraEnUno && valor <= 1;
  return (
    <div className={`contador ${grande ? 'grande' : ''}`}>
      <button type="button" onClick={onMenos} className={quitar ? 'quitar' : ''} aria-label={quitar ? 'Quitar' : 'Restar uno'}>
        {quitar ? <Trash2 size={grande ? 18 : 15} /> : <Minus size={grande ? 18 : 15} />}
      </button>
      <span className="tabular">{valor}</span>
      <button type="button" onClick={onMas} aria-label="Sumar uno">
        <Plus size={grande ? 18 : 15} />
      </button>
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="#1b5236" />
      <path d="M14 21 h17 v6 a8.5 8.5 0 0 1 -17 0 z" fill="#f5f1e3" />
      <path d="M31 22.5 h2 a3.5 3.5 0 0 1 0 7 h-2.6" fill="none" stroke="#f5f1e3" strokeWidth="2.2" />
      <path d="M22.5 18 c-3 -3 -1 -7.5 4 -8.5 c1 5 -1 8 -4 8.5 z" fill="#a9cfb4" />
      <path d="M22.5 18 c0.5 -3 1.8 -5.5 4 -8.5" stroke="#1b5236" strokeWidth="0.9" fill="none" />
      <rect x="12" y="36" width="24" height="2.2" rx="1.1" fill="#a9cfb4" />
    </svg>
  );
}
