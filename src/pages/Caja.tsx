import { useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Banknote, CircleCheck, CreditCard, Landmark, Lock, LockOpen, Printer, TriangleAlert, Vault } from 'lucide-react';
import { turnoAbierto, useTienda } from '../lib/store';
import { dinero, fecha, hora, leerNumero, r2 } from '../lib/calculos';
import { DENOMINACIONES, resumenTurno } from '../lib/caja';
import type { MovimientoCaja, TurnoCaja } from '../lib/tipos';
import { Interruptor, Modal } from '../components/comunes';
import { ModalAbrirCaja } from '../components/ModalAbrirCaja';

export function Caja() {
  const turnos = useTienda((s) => s.turnos);
  const ventas = useTienda((s) => s.ventas);
  const dispositivo = useTienda((s) => s.dispositivo);
  const guardarDispositivo = useTienda((s) => s.guardarDispositivo);
  const imprimir = useTienda((s) => s.imprimir);
  const abierto = useTienda((s) => turnoAbierto(s));
  const [modal, setModal] = useState<null | 'abrir' | 'retiro' | 'ingreso'>(null);
  // Se guarda el turno al empezar el cierre, para mostrar el resultado aunque ya no esté abierto
  const [cerrando, setCerrando] = useState<TurnoCaja | null>(null);

  const resumen = useMemo(() => (abierto ? resumenTurno(abierto, ventas) : null), [abierto, ventas]);
  const otrosAbiertos = turnos.filter((t) => t.estado === 'abierta' && t.dispositivo !== dispositivo.id);
  const cerrados = useMemo(
    () =>
      turnos
        .filter((t) => t.estado === 'cerrada')
        .sort((a, b) => (b.cierre?.fecha ?? 0) - (a.cierre?.fecha ?? 0))
        .slice(0, 30),
    [turnos],
  );

  return (
    <div className="pagina">
      <div className="pagina-cabecera">
        <h1>
          Caja
          <small>
            Punto {dispositivo.punto} · {dispositivo.nombre}
          </small>
        </h1>
        {abierto ? (
          <>
            <button className="boton" onClick={() => setModal('ingreso')}>
              <ArrowDownToLine size={18} /> Ingreso
            </button>
            <button className="boton" onClick={() => setModal('retiro')}>
              <ArrowUpFromLine size={18} /> Retiro
            </button>
            <button className="boton primario" onClick={() => setCerrando(abierto)}>
              <Lock size={18} /> Cerrar caja
            </button>
          </>
        ) : (
          <button className="boton primario" onClick={() => setModal('abrir')}>
            <LockOpen size={18} /> Abrir caja
          </button>
        )}
      </div>

      {abierto && resumen ? (
        <>
          <div className="banda-aviso" style={{ background: 'var(--verde-50)', borderColor: 'var(--verde-200)', color: 'var(--verde-800)' }}>
            <LockOpen size={20} />
            <span>
              Caja abierta por <b>{abierto.abiertoPor}</b> el {fecha(abierto.apertura)} a las {hora(abierto.apertura)}
            </span>
          </div>
          <div className="kpis">
            <div className="kpi destacado">
              <div className="etiqueta">
                <Vault size={16} /> Debería haber en efectivo
              </div>
              <div className="valor tabular">{dinero(resumen.esperado)}</div>
              <div className="nota">Fondo {dinero(abierto.fondoInicial)} + ventas en efectivo + ingresos − retiros</div>
            </div>
            <div className="kpi">
              <div className="etiqueta">Ventas del turno</div>
              <div className="valor tabular">{dinero(resumen.total)}</div>
              <div className="nota">
                {resumen.ventas} cobradas{resumen.anuladas ? ` · ${resumen.anuladas} anuladas` : ''}
              </div>
            </div>
            <div className="kpi">
              <div className="etiqueta">
                <Banknote size={16} /> Efectivo
              </div>
              <div className="valor tabular">{dinero(resumen.efectivo)}</div>
              <div className="nota">
                Ingresos {dinero(resumen.ingresos)} · Retiros {dinero(resumen.retiros)}
              </div>
            </div>
            <div className="kpi">
              <div className="etiqueta">
                <CreditCard size={16} /> Tarjeta · <Landmark size={16} /> Transf.
              </div>
              <div className="valor tabular">{dinero(resumen.tarjeta + resumen.transferencia)}</div>
              <div className="nota">
                Tarjeta {dinero(resumen.tarjeta)} · Transferencia {dinero(resumen.transferencia)}
              </div>
            </div>
          </div>
          <div className="tarjeta" style={{ marginBottom: 14 }}>
            <h3>Ingresos y retiros del turno</h3>
            {abierto.movimientos.length === 0 ? (
              <p className="ayuda" style={{ margin: 0 }}>
                Todavía no hay. Registra aquí cuando saques dinero (pago a un proveedor, depósito) o cuando pongas sencillo.
              </p>
            ) : (
              <ListaMovimientos movimientos={abierto.movimientos} />
            )}
          </div>
        </>
      ) : (
        <div className="tarjeta pedido-vacio" style={{ minHeight: 220, marginBottom: 14 }}>
          <div className="icono">
            <Lock size={28} />
          </div>
          <b style={{ color: 'var(--tinta)' }}>La caja de este equipo está cerrada</b>
          <p style={{ margin: 0 }}>Ábrela al empezar el día con el dinero que dejas para dar cambio. Al final del día la cierras contando el efectivo.</p>
          <button className="boton primario" onClick={() => setModal('abrir')}>
            <LockOpen size={18} /> Abrir caja
          </button>
        </div>
      )}

      <div className="grilla-ajustes">
        <div className="tarjeta">
          <h3>Otros equipos con caja abierta</h3>
          {otrosAbiertos.length === 0 ? (
            <p className="ayuda" style={{ margin: 0 }}>
              Ninguno. Si una tablet cobra en efectivo, puede tener su propia caja.
            </p>
          ) : (
            <div className="lista-simple">
              {otrosAbiertos.map((t) => {
                const r = resumenTurno(t, ventas);
                return (
                  <div className="item" key={t.id}>
                    <span>
                      <b>
                        {t.nombreDispositivo} ({t.punto})
                      </b>
                      <div className="ayuda">
                        {t.abiertoPor} · desde {hora(t.apertura)} · {r.ventas} ventas · efectivo esperado {dinero(r.esperado)}
                      </div>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <div className="fila-interruptor" style={{ borderTop: '1px solid var(--borde)', marginTop: 10 }}>
            <span>
              <b>Pedir abrir caja antes de cobrar</b>
              <small>En este equipo, al primer cobro del día</small>
            </span>
            <Interruptor etiqueta="Pedir abrir caja" encendido={dispositivo.pedirCaja} onCambio={(v) => guardarDispositivo({ pedirCaja: v })} />
          </div>
        </div>

        <div className="tarjeta">
          <h3>Cierres anteriores</h3>
          {cerrados.length === 0 && (
            <p className="ayuda" style={{ margin: 0 }}>
              Aquí aparecerán los cierres de caja de todos los equipos.
            </p>
          )}
          <div className="lista-simple">
            {cerrados.map((t) => {
              const d = t.cierre!.diferencia;
              return (
                <div className="item" key={t.id}>
                  <span>
                    <b>
                      {fecha(t.cierre!.fecha)} · {t.nombreDispositivo} ({t.punto})
                    </b>
                    <div className="ayuda tabular">
                      Ventas {dinero(t.cierre!.resumen.total)} · contado {dinero(t.cierre!.contado)} ·{' '}
                      <b style={{ color: d === 0 ? 'var(--verde-700)' : 'var(--rojo)' }}>{d === 0 ? 'cuadró' : d > 0 ? `sobró ${dinero(d)}` : `faltó ${dinero(-d)}`}</b>
                    </div>
                  </span>
                  <button className="mini-boton" aria-label="Reimprimir cierre" onClick={() => imprimir({ tipo: 'turno', turno: t, ventas })}>
                    <Printer size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {modal === 'abrir' && <ModalAbrirCaja onCerrar={() => setModal(null)} onAbierta={() => setModal(null)} />}
      {(modal === 'retiro' || modal === 'ingreso') && <ModalMovimiento tipo={modal} onCerrar={() => setModal(null)} />}
      {cerrando && <ModalCerrarCaja turno={cerrando} onCerrar={() => setCerrando(null)} />}
    </div>
  );
}

function ListaMovimientos({ movimientos }: { movimientos: MovimientoCaja[] }) {
  return (
    <div className="lista-simple">
      {[...movimientos].reverse().map((m) => (
        <div className="item" key={m.id}>
          <span className="avatar" style={{ width: 32, height: 32, background: m.tipo === 'retiro' ? 'var(--rojo-suave)' : 'var(--verde-100)', color: m.tipo === 'retiro' ? 'var(--rojo)' : 'var(--verde-700)' }}>
            {m.tipo === 'retiro' ? <ArrowUpFromLine size={15} /> : <ArrowDownToLine size={15} />}
          </span>
          <span>
            {m.motivo || (m.tipo === 'retiro' ? 'Retiro' : 'Ingreso')}
            <div className="ayuda">
              {hora(m.fecha)} · {m.cajero}
            </div>
          </span>
          <b className="tabular" style={{ color: m.tipo === 'retiro' ? 'var(--rojo)' : 'var(--verde-700)' }}>
            {m.tipo === 'retiro' ? '−' : '+'}
            {dinero(m.monto)}
          </b>
        </div>
      ))}
    </div>
  );
}

const MOTIVOS = {
  retiro: ['Pago a proveedor', 'Depósito al banco', 'Compra de insumos', 'Gastos varios'],
  ingreso: ['Sencillo para cambio', 'Reposición de fondo', 'Otro ingreso'],
};

function ModalMovimiento({ tipo, onCerrar }: { tipo: 'retiro' | 'ingreso'; onCerrar: () => void }) {
  const movimientoCaja = useTienda((s) => s.movimientoCaja);
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const valor = leerNumero(monto);
  return (
    <Modal
      titulo={tipo === 'retiro' ? 'Registrar retiro de efectivo' : 'Registrar ingreso de efectivo'}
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
            disabled={valor <= 0}
            onClick={() => {
              movimientoCaja(tipo, valor, motivo.trim());
              onCerrar();
            }}
          >
            Registrar
          </button>
        </>
      }
    >
      <label className="campo" style={{ marginBottom: 12 }}>
        <span>Monto</span>
        <input className="entrada tabular" style={{ fontSize: 22, height: 56 }} inputMode="decimal" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0,00" />
      </label>
      <label className="campo" style={{ marginBottom: 10 }}>
        <span>Motivo</span>
        <input className="entrada" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="¿Para qué?" />
      </label>
      <div className="opciones">
        {MOTIVOS[tipo].map((m) => (
          <button key={m} className={`opcion ${motivo === m ? 'activa' : ''}`} style={{ minHeight: 38, fontSize: 13 }} onClick={() => setMotivo(m)}>
            {m}
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** Cerrar caja: contar billetes y monedas y comparar con lo esperado */
function ModalCerrarCaja({ turno, onCerrar }: { turno: TurnoCaja; onCerrar: () => void }) {
  const ventas = useTienda((s) => s.ventas);
  const cerrarCaja = useTienda((s) => s.cerrarCaja);
  const imprimir = useTienda((s) => s.imprimir);
  const confirmar = useTienda((s) => s.confirmar);
  const [cuenta, setCuenta] = useState<Record<string, number>>({});
  const [directo, setDirecto] = useState('');
  const [nota, setNota] = useState('');
  const [cerrado, setCerrado] = useState<TurnoCaja | null>(null);
  const r = resumenTurno(turno, ventas);
  const porBilletes = r2(DENOMINACIONES.reduce((s, d) => s + (cuenta[d.nombre] ?? 0) * d.valor, 0));
  const contado = directo !== '' ? leerNumero(directo) : porBilletes;
  const diferencia = r2(contado - r.esperado);

  if (cerrado) {
    return (
      <Modal
        titulo="Caja cerrada"
        tamano="chico"
        onCerrar={onCerrar}
        pie={
          <>
            <button className="boton" onClick={onCerrar}>
              Listo
            </button>
            <span className="espacio" />
            <button className="boton primario" onClick={() => imprimir({ tipo: 'turno', turno: cerrado, ventas })}>
              <Printer size={18} /> Imprimir cierre
            </button>
          </>
        }
      >
        <div className="exito">
          <div className="sello" style={{ background: cerrado.cierre!.diferencia === 0 ? 'var(--verde-700)' : 'var(--ambar)' }}>
            {cerrado.cierre!.diferencia === 0 ? <CircleCheck size={42} /> : <TriangleAlert size={40} />}
          </div>
          <h3>{cerrado.cierre!.diferencia === 0 ? '¡La caja cuadra!' : cerrado.cierre!.diferencia > 0 ? `Sobran ${dinero(cerrado.cierre!.diferencia)}` : `Faltan ${dinero(-cerrado.cierre!.diferencia)}`}</h3>
          <p className="tabular">
            Esperado {dinero(cerrado.cierre!.resumen.esperado)} · Contado {dinero(cerrado.cierre!.contado)}
          </p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      titulo="Cerrar caja"
      tamano="ancho"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <span className="espacio" />
          <button
            className="boton primario"
            onClick={async () => {
              if (contado === 0 && r.esperado > 0 && !(await confirmar({ titulo: '¿Cerrar con $0 contado?', texto: `Se esperaba ${dinero(r.esperado)} en efectivo. ¿Seguro que no hay nada en la caja?`, boton: 'Cerrar igual' }))) return;
              const t = cerrarCaja(contado, cuenta, nota.trim());
              if (t) setCerrado(t);
            }}
          >
            <Lock size={18} /> Cerrar caja con {dinero(contado)}
          </button>
        </>
      }
    >
      <div className="cobro">
        <div className="cobro-resumen tabular">
          <div className="cobro-total">
            <small>Debería haber en efectivo</small>
            <b>{dinero(r.esperado)}</b>
          </div>
          <div className="totales" style={{ marginBottom: 0 }}>
            <div className="fila">
              <span>Fondo inicial</span>
              <b>{dinero(turno.fondoInicial)}</b>
            </div>
            <div className="fila">
              <span>+ Ventas en efectivo</span>
              <b>{dinero(r.efectivo)}</b>
            </div>
            <div className="fila">
              <span>+ Ingresos</span>
              <b>{dinero(r.ingresos)}</b>
            </div>
            <div className="fila">
              <span>− Retiros</span>
              <b>{dinero(r.retiros)}</b>
            </div>
            <div className="fila" style={{ borderTop: '1px dashed var(--borde-fuerte)', paddingTop: 6 }}>
              <span>Tarjeta (en el datáfono)</span>
              <b>{dinero(r.tarjeta)}</b>
            </div>
            <div className="fila">
              <span>Transferencias</span>
              <b>{dinero(r.transferencia)}</b>
            </div>
            <div className="fila total">
              <span>Ventas del turno ({r.ventas})</span>
              <b>{dinero(r.total)}</b>
            </div>
          </div>
        </div>
        <div>
          <div className="campo-titulo" style={{ marginBottom: 8 }}>
            Cuenta los billetes y monedas
          </div>
          <div className="denominaciones">
            {DENOMINACIONES.map((d) => (
              <label key={d.nombre} className="denominacion">
                <span>{d.nombre}</span>
                <input
                  className="entrada tabular"
                  inputMode="numeric"
                  value={cuenta[d.nombre] ? String(cuenta[d.nombre]) : ''}
                  placeholder="0"
                  onChange={(e) => {
                    setDirecto('');
                    setCuenta((c) => ({ ...c, [d.nombre]: Math.max(0, Math.floor(leerNumero(e.target.value))) }));
                  }}
                />
              </label>
            ))}
          </div>
          <label className="campo" style={{ marginTop: 12 }}>
            <span>…o escribe el total contado</span>
            <input className="entrada tabular" inputMode="decimal" value={directo} onChange={(e) => setDirecto(e.target.value)} placeholder={dinero(porBilletes)} />
          </label>
          <div className={`cambio ${diferencia !== 0 ? 'falta' : ''}`}>
            <span>{diferencia === 0 ? 'Cuadra' : diferencia > 0 ? 'Sobrante' : 'Faltante'}</span>
            <b className="tabular">{dinero(Math.abs(diferencia))}</b>
          </div>
          <label className="campo" style={{ marginTop: 12 }}>
            <span>Nota (opcional)</span>
            <input className="entrada" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. faltante por vuelto mal dado" />
          </label>
        </div>
      </div>
    </Modal>
  );
}
