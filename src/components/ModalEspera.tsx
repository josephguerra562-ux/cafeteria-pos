import { Clock, Play, Trash2 } from 'lucide-react';
import { useTienda } from '../lib/store';
import { calcularTotales, contarUnidades, dinero, hora, NOMBRE_TIPO, cuantos } from '../lib/calculos';
import { Modal } from './comunes';

export function ModalEspera({ onCerrar }: { onCerrar: () => void }) {
  const enEspera = useTienda((s) => s.enEspera);
  const ajustes = useTienda((s) => s.ajustes);
  const retomar = useTienda((s) => s.retomar);
  const borrarEspera = useTienda((s) => s.borrarEspera);
  const confirmar = useTienda((s) => s.confirmar);
  const pedidoActual = useTienda((s) => s.pedido);

  return (
    <Modal titulo="Pedidos en espera" onCerrar={onCerrar} tamano="normal">
      {enEspera.length === 0 ? (
        <div className="pedido-vacio">
          <div className="icono">
            <Clock size={28} />
          </div>
          <b style={{ color: 'var(--tinta)' }}>No hay pedidos en espera</b>
          <p style={{ margin: 0 }}>Usa “Poner en espera” para guardar un pedido abierto (por ejemplo, una mesa que pagará al final) y atender a otro cliente.</p>
        </div>
      ) : (
        <div className="lista-gestion">
          {pedidoActual.lineas.length > 0 && <p className="ayuda" style={{ margin: '0 0 6px' }}>Al retomar uno, el pedido que tienes abierto ahora se guarda en espera automáticamente.</p>}
          {[...enEspera].reverse().map((p) => {
            const t = calcularTotales(p, ajustes);
            return (
              <div key={p.id} className="tarjeta-pedido" style={{ cursor: 'default' }}>
                <div className="arriba">
                  <div>
                    <div className="numero">{p.cliente || p.mesa || 'Pedido sin nombre'}</div>
                    <div className="cuando">
                      {NOMBRE_TIPO[p.tipo]}
                      {p.mesa && p.cliente ? ` · ${p.mesa}` : ''} · {hora(p.creado)}
                      {p.nombreDispositivo ? ` · desde ${p.nombreDispositivo}` : ''}
                    </div>
                  </div>
                  <span className="estado preparando">
                    <Clock size={13} /> En espera
                  </span>
                </div>
                <div className="items">
                  {p.lineas.map((l) => `${l.cantidad}× ${l.nombre}`).join(', ')}
                </div>
                <div className="abajo">
                  <span className="monto tabular">
                    {dinero(t.total)} <small style={{ fontWeight: 600, color: 'var(--gris)', fontSize: 13 }}>· {cuantos(contarUnidades(p.lineas), 'producto')}</small>
                  </span>
                  <span style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="mini-boton peligro"
                      aria-label="Eliminar pedido en espera"
                      onClick={async () => {
                        if (await confirmar({ titulo: '¿Eliminar este pedido?', texto: 'Se descartará el pedido en espera. Esta acción no se puede deshacer.', boton: 'Eliminar', peligro: true })) borrarEspera(p.id);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                    <button
                      className="boton primario chico"
                      onClick={() => {
                        retomar(p.id);
                        onCerrar();
                      }}
                    >
                      <Play size={15} /> Retomar
                    </button>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
