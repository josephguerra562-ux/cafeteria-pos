import { useState } from 'react';
import { Percent } from 'lucide-react';
import { useTienda } from '../lib/store';
import { calcularTotales, dinero, leerNumero } from '../lib/calculos';
import type { Descuento } from '../lib/tipos';
import { Modal } from './comunes';

const MOTIVOS = ['Cliente frecuente', 'Promoción', 'Empleado', 'Cortesía de la casa', 'Reclamo'];

export function ModalDescuento({ onCerrar }: { onCerrar: () => void }) {
  const pedido = useTienda((s) => s.pedido);
  const ajustes = useTienda((s) => s.ajustes);
  const ponerDescuento = useTienda((s) => s.ponerDescuento);
  const actual = pedido.descuento;
  const [tipo, setTipo] = useState<Descuento['tipo']>(actual?.tipo ?? 'porcentaje');
  const [valor, setValor] = useState(actual ? String(actual.valor).replace('.', ',') : '');
  const [motivo, setMotivo] = useState(actual?.motivo ?? '');

  const numero = leerNumero(valor);
  const valido = numero > 0 && (tipo === 'monto' || numero <= 100);
  const previa = calcularTotales({ ...pedido, descuento: valido ? { tipo, valor: numero, motivo } : null }, ajustes);
  const sinDescuento = calcularTotales({ ...pedido, descuento: null }, ajustes);

  return (
    <Modal
      titulo="Aplicar descuento"
      tamano="chico"
      icono={
        <span className="boton-icono oscuro" style={{ width: 40, height: 40 }}>
          <Percent size={18} />
        </span>
      }
      onCerrar={onCerrar}
      pie={
        <>
          {actual && (
            <button
              className="boton peligro"
              onClick={() => {
                ponerDescuento(null);
                onCerrar();
              }}
            >
              Quitar
            </button>
          )}
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            className="boton primario"
            disabled={!valido}
            onClick={() => {
              ponerDescuento({ tipo, valor: numero, motivo });
              onCerrar();
            }}
          >
            Aplicar
          </button>
        </>
      }
    >
      <div className="segmentado" style={{ marginBottom: 14 }}>
        <button className={tipo === 'porcentaje' ? 'activo' : ''} onClick={() => setTipo('porcentaje')}>
          Porcentaje (%)
        </button>
        <button className={tipo === 'monto' ? 'activo' : ''} onClick={() => setTipo('monto')}>
          Valor fijo ($)
        </button>
      </div>

      <div className="opciones" style={{ marginBottom: 12 }}>
        {(tipo === 'porcentaje' ? [5, 10, 15, 20, 50, 100] : [0.5, 1, 2, 5]).map((v) => (
          <button key={v} className={`opcion ${numero === v ? 'activa' : ''}`} onClick={() => setValor(String(v).replace('.', ','))} style={{ flex: 1, justifyContent: 'center' }}>
            {tipo === 'porcentaje' ? `${v}%` : dinero(v)}
          </button>
        ))}
      </div>

      <label className="campo" style={{ marginBottom: 14 }}>
        <span>{tipo === 'porcentaje' ? 'Otro porcentaje' : 'Otro valor'}</span>
        <input className="entrada" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder={tipo === 'porcentaje' ? 'Ej. 12' : 'Ej. 1,50'} />
      </label>

      <div className="campo-titulo" style={{ marginBottom: 8 }}>
        Motivo
      </div>
      <div className="opciones" style={{ marginBottom: 16 }}>
        {MOTIVOS.map((m) => (
          <button key={m} className={`opcion ${motivo === m ? 'activa' : ''}`} onClick={() => setMotivo(motivo === m ? '' : m)} style={{ minHeight: 38, fontSize: 13 }}>
            {m}
          </button>
        ))}
      </div>

      <div className="cobro-resumen tabular" style={{ gap: 6 }}>
        <div className="fila-interruptor" style={{ padding: 0 }}>
          <span>Total sin descuento</span>
          <b>{dinero(sinDescuento.total)}</b>
        </div>
        <div className="fila-interruptor" style={{ padding: 0, color: 'var(--rojo)' }}>
          <span>Descuento</span>
          <b>−{dinero(previa.descuento)}</b>
        </div>
        <div className="fila-interruptor" style={{ padding: 0, fontSize: 18 }}>
          <b>Nuevo total</b>
          <b>{dinero(previa.total)}</b>
        </div>
      </div>
    </Modal>
  );
}
