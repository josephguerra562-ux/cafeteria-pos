import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useTienda } from '../lib/store';
import { enlazar } from '../lib/sincro';
import { Modal } from './comunes';

/** Enlazar un equipo nuevo con la caja principal (código de 6 números, una sola vez) */
export function ModalEnlace() {
  const pide = useTienda((s) => s.red.estado === 'pide-codigo');
  const ver = useTienda((s) => s.verEnlace);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (!pide || !ver) return null;

  const conectar = async () => {
    if (codigo.replace(/\D/g, '').length !== 6 || enviando) return;
    setEnviando(true);
    setError('');
    const r = await enlazar(codigo.replace(/\D/g, ''));
    setEnviando(false);
    if (r.ok) {
      setCodigo('');
      useTienda.getState().avisar('Equipo conectado a la caja principal');
    } else setError(r.error);
  };

  return (
    <Modal
      titulo="Conectar este equipo"
      tamano="chico"
      icono={
        <span className="boton-icono oscuro" style={{ width: 40, height: 40 }}>
          <KeyRound size={18} />
        </span>
      }
      onCerrar={() => useTienda.setState({ verEnlace: false })}
      pie={
        <>
          <button className="boton" onClick={() => useTienda.setState({ verEnlace: false })}>
            Ahora no
          </button>
          <span className="espacio" />
          <button className="boton primario" disabled={codigo.replace(/\D/g, '').length !== 6 || enviando} onClick={() => void conectar()}>
            {enviando ? 'Conectando…' : 'Conectar'}
          </button>
        </>
      }
    >
      <p className="ayuda" style={{ marginTop: 0 }}>
        Para que este equipo comparta las ventas con la caja, escribe el <b>código de 6 números</b> que aparece en la computadora de la caja (en la ventana negra o en Ajustes → “Este equipo y la red”). Solo se pide una vez.
      </p>
      <input
        className="entrada tabular codigo-enlace"
        inputMode="numeric"
        autoFocus
        maxLength={7}
        value={codigo}
        onChange={(e) => setCodigo(e.target.value.replace(/[^\d ]/g, ''))}
        onKeyDown={(e) => e.key === 'Enter' && void conectar()}
        placeholder="000000"
        aria-label="Código de enlace"
      />
      {error && (
        <p className="ayuda" style={{ color: 'var(--rojo)', fontWeight: 700 }}>
          {error}
        </p>
      )}
    </Modal>
  );
}
