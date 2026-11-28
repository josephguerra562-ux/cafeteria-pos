import { useState } from 'react';
import { LockOpen } from 'lucide-react';
import { useTienda } from '../lib/store';
import { dinero, leerNumero } from '../lib/calculos';
import { Modal } from './comunes';

/** Abrir caja: el dinero que se deja para dar cambio */
export function ModalAbrirCaja({ onCerrar, onAbierta }: { onCerrar: () => void; onAbierta: () => void }) {
  const abrirCaja = useTienda((s) => s.abrirCaja);
  const cajero = useTienda((s) => s.dispositivo.cajeroActual);
  const [fondo, setFondo] = useState('');
  return (
    <Modal
      titulo="Abrir caja"
      tamano="chico"
      icono={
        <span className="boton-icono oscuro" style={{ width: 40, height: 40 }}>
          <LockOpen size={18} />
        </span>
      }
      onCerrar={onCerrar}
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            className="boton primario"
            onClick={() => {
              abrirCaja(leerNumero(fondo));
              onAbierta();
            }}
          >
            Abrir caja
          </button>
        </>
      }
    >
      <p className="ayuda" style={{ marginTop: 0 }}>
        Atiende <b>{cajero}</b>. ¿Con cuánto dinero en efectivo empieza la caja (para dar cambio)?
      </p>
      <label className="campo" style={{ marginBottom: 12 }}>
        <span>Fondo inicial</span>
        <input className="entrada tabular" style={{ fontSize: 22, height: 56 }} inputMode="decimal" autoFocus value={fondo} onChange={(e) => setFondo(e.target.value)} placeholder="0,00" />
      </label>
      <div className="opciones">
        {[0, 20, 30, 50, 100].map((v) => (
          <button key={v} className={`opcion ${leerNumero(fondo) === v && (fondo !== '' || v === 0) ? 'activa' : ''}`} style={{ flex: 1, justifyContent: 'center' }} onClick={() => setFondo(String(v))}>
            {dinero(v)}
          </button>
        ))}
      </div>
    </Modal>
  );
}

