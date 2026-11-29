import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ChartColumn, Check, ClipboardList, Coffee, DatabaseBackup, Ellipsis, Package, PackageOpen, Settings, UserRound, Vault, Wifi, WifiOff } from 'lucide-react';
import { alertasStock, useTienda } from '../lib/store';
import { dinero, fechaLarga, inicioDelDia, cuantos } from '../lib/calculos';
import { formatoCantidad } from '../lib/inventario';
import type { Vista } from '../lib/tipos';
import { Logo, useCerrarConAtras } from './comunes';

export const SECCIONES: { id: Vista; nombre: string; icono: typeof Coffee }[] = [
  { id: 'vender', nombre: 'Vender', icono: Coffee },
  { id: 'pedidos', nombre: 'Pedidos', icono: ClipboardList },
  { id: 'caja', nombre: 'Caja', icono: Vault },
  { id: 'inventario', nombre: 'Inventario', icono: PackageOpen },
  { id: 'productos', nombre: 'Productos', icono: Package },
  { id: 'reportes', nombre: 'Reportes', icono: ChartColumn },
  { id: 'ajustes', nombre: 'Ajustes', icono: Settings },
];

function useClicFuera(abierto: boolean, cerrar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fn = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) cerrar();
    };
    document.addEventListener('pointerdown', fn);
    return () => document.removeEventListener('pointerdown', fn);
  }, [abierto, cerrar]);
  return ref;
}

/** Estado de la conexión con la caja principal */
export function IndicadorRed({ compacto }: { compacto?: boolean }) {
  const red = useTienda((s) => s.red);
  const irA = useTienda((s) => s.irA);
  if (red.estado === 'solo') return null;
  const conectado = red.estado === 'conectado';
  const pideCodigo = red.estado === 'pide-codigo';
  const texto = pideCodigo
    ? 'Falta el código'
    : conectado
      ? red.pendientes
        ? `Enviando ${red.pendientes}…`
        : 'Conectado'
      : red.estado === 'buscando'
        ? 'Conectando…'
        : red.pendientes
          ? `Sin conexión · ${red.pendientes} por enviar`
          : 'Sin conexión';
  return (
    <button
      className={`chip-red ${conectado ? 'ok' : red.estado === 'buscando' ? '' : 'mal'}`}
      onClick={() => (pideCodigo ? useTienda.setState({ verEnlace: true }) : irA('ajustes'))}
      title={pideCodigo ? 'Conectar este equipo con el código de la caja' : 'Conexión con la caja principal'}
    >
      {conectado ? <Wifi size={16} /> : <WifiOff size={16} />}
      {!compacto && <span>{texto}</span>}
    </button>
  );
}

export function Encabezado() {
  const vista = useTienda((s) => s.vista);
  const irA = useTienda((s) => s.irA);
  const ajustes = useTienda((s) => s.ajustes);
  const cajero = useTienda((s) => s.dispositivo.cajeroActual);
  const ventas = useTienda((s) => s.ventas);
  const insumos = useTienda((s) => s.insumos);
  const stock = useTienda((s) => s.stock);
  const preparando = useMemo(() => {
    const desde = inicioDelDia();
    return ventas.filter((v) => v.estado === 'pagado' && v.preparacion !== 'entregado' && v.fecha >= desde).length;
  }, [ventas]);

  const hoy = useMemo(() => {
    const desde = inicioDelDia();
    const deHoy = ventas.filter((v) => v.fecha >= desde && v.estado === 'pagado');
    return { n: deHoy.length, total: deHoy.reduce((s, v) => s + v.totales.total, 0) };
  }, [ventas]);

  const alertas = useMemo(() => alertasStock(insumos, stock), [insumos, stock]);
  // Recordatorio de respaldo: si hay ventas reales y no se respalda hace 7 días o más
  const ultimoRespaldo = useTienda((s) => s.ultimoRespaldo);
  const conectado = useTienda((s) => s.red.estado !== 'solo');
  const hayVentasReales = useMemo(() => ventas.some((v) => !v.demo), [ventas]);
  const diasSinRespaldo = ultimoRespaldo ? Math.floor((Date.now() - ultimoRespaldo) / 86_400_000) : null;
  // Con caja principal, ella hace respaldos automáticos cada día
  const pedirRespaldo = !conectado && hayVentasReales && (diasSinRespaldo === null || diasSinRespaldo >= 7);
  const totalAvisos = alertas.length + (pedirRespaldo ? 1 : 0);
  const [verAlertas, setVerAlertas] = useState(false);
  const [verCajeros, setVerCajeros] = useState(false);
  const refAlertas = useClicFuera(verAlertas, () => setVerAlertas(false));
  const refCajeros = useClicFuera(verCajeros, () => setVerCajeros(false));

  return (
    <header className="encabezado">
      <div className="marca">
        <Logo className="marca-logo" />
        <div className="marca-nombre">{ajustes.negocio.nombre}</div>
      </div>
      <div className="marca-fecha">{fechaLarga(Date.now())}</div>

      <nav className="nav-principal" aria-label="Secciones">
        {SECCIONES.map((s) => (
          <button key={s.id} className={vista === s.id ? 'activo' : ''} onClick={() => irA(s.id)} title={s.nombre}>
            <s.icono size={18} />
            <span className="texto-nav">{s.nombre}</span>
            {s.id === 'pedidos' && preparando > 0 && (
              <span className="punto-contador" style={{ position: 'static', border: 0 }}>
                {preparando}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className="encabezado-derecha">
        <div className="resumen-dia">
          Hoy: <b>{cuantos(hoy.n, 'pedido')}</b>
          <br />
          <b className="tabular">{dinero(hoy.total)}</b>
        </div>

        <IndicadorRed compacto />

        <div style={{ position: 'relative' }} ref={refAlertas}>
          <button className="boton-icono" aria-label="Avisos" onClick={() => setVerAlertas((v) => !v)}>
            <Bell size={20} />
            {totalAvisos > 0 && <span className="punto-contador">{totalAvisos}</span>}
          </button>
          {verAlertas && (
            <div className="menu-flotante" style={{ width: 310, maxHeight: '70vh', overflowY: 'auto' }}>
              {pedirRespaldo && (
                <button
                  className="menu-item"
                  onClick={() => {
                    setVerAlertas(false);
                    irA('ajustes');
                  }}
                >
                  <span className="avatar" style={{ background: 'var(--ambar-suave)', color: 'var(--ambar)' }}>
                    <DatabaseBackup size={17} />
                  </span>
                  <span style={{ flex: 1 }}>
                    <b>Descarga un respaldo</b>
                    <div className="sub">{diasSinRespaldo === null ? 'Aún no has hecho ninguno' : `El último fue hace ${diasSinRespaldo} días`}</div>
                  </span>
                </button>
              )}
              <h4>Insumos por reponer</h4>
              {alertas.length === 0 && <div className="menu-item">Todo en orden 👌</div>}
              {alertas.map((i) => {
                const hay = stock[i.id] ?? 0;
                return (
                  <button
                    key={i.id}
                    className="menu-item"
                    onClick={() => {
                      setVerAlertas(false);
                      irA('inventario');
                    }}
                  >
                    <span className="avatar" style={{ background: hay <= 0 ? 'var(--rojo-suave)' : 'var(--ambar-suave)', color: hay <= 0 ? 'var(--rojo)' : 'var(--ambar)' }}>
                      <PackageOpen size={17} />
                    </span>
                    <span style={{ flex: 1 }}>
                      <b>{i.nombre}</b>
                      <div className="sub">{hay <= 0 ? 'Agotado' : `Quedan ${formatoCantidad(hay, i.unidad)} (mínimo ${formatoCantidad(i.stockMinimo, i.unidad)})`}</div>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ position: 'relative' }} ref={refCajeros}>
          <button className="chip-cajero" onClick={() => setVerCajeros((v) => !v)} aria-label="Cambiar de cajero">
            <span className="avatar">{cajero.slice(0, 1).toUpperCase()}</span>
            <span className="textos">
              <div className="nombre">{cajero}</div>
              <div className="rol">Atiende</div>
            </span>
          </button>
          {verCajeros && <MenuCajeros cerrar={() => setVerCajeros(false)} />}
        </div>
      </div>
    </header>
  );
}

function MenuCajeros({ cerrar }: { cerrar: () => void }) {
  const cajeros = useTienda((s) => s.ajustes.cajeros);
  const actual = useTienda((s) => s.dispositivo.cajeroActual);
  const guardarDispositivo = useTienda((s) => s.guardarDispositivo);
  const irA = useTienda((s) => s.irA);
  const avisar = useTienda((s) => s.avisar);
  return (
    <div className="menu-flotante">
      <h4>¿Quién atiende en este equipo?</h4>
      {cajeros.map((c) => (
        <button
          key={c}
          className="menu-item"
          onClick={() => {
            guardarDispositivo({ cajeroActual: c });
            avisar(`Turno de ${c}`, 'info');
            cerrar();
          }}
        >
          <span className="avatar">{c.slice(0, 1).toUpperCase()}</span>
          <span style={{ flex: 1 }}>{c}</span>
          {c === actual && <Check size={18} color="var(--verde-600)" />}
        </button>
      ))}
      <button
        className="menu-item"
        onClick={() => {
          cerrar();
          irA('ajustes');
        }}
      >
        <span className="avatar" style={{ background: 'var(--crema-3)' }}>
          <UserRound size={16} />
        </span>
        <span className="sub">Administrar personal…</span>
      </button>
    </div>
  );
}

/** Celular: 4 secciones a la vista y el resto en "Más" */
const PRINCIPALES: Vista[] = ['vender', 'pedidos', 'caja', 'inventario'];

export function NavInferior() {
  const vista = useTienda((s) => s.vista);
  const irA = useTienda((s) => s.irA);
  const [mas, setMas] = useState(false);
  useCerrarConAtras(mas, () => setMas(false));
  const enMas = !PRINCIPALES.includes(vista);
  return (
    <>
      {mas && (
        <div className="fondo-hoja" onClick={() => setMas(false)}>
          <div className="hoja-mas" onClick={(e) => e.stopPropagation()}>
            {SECCIONES.filter((s) => !PRINCIPALES.includes(s.id)).map((s) => (
              <button
                key={s.id}
                className={`menu-item ${vista === s.id ? 'activo' : ''}`}
                onClick={() => {
                  setMas(false);
                  irA(s.id);
                }}
              >
                <span className="avatar">
                  <s.icono size={18} />
                </span>
                <b>{s.nombre}</b>
              </button>
            ))}
            <div style={{ padding: '6px 10px' }}>
              <IndicadorRed />
            </div>
          </div>
        </div>
      )}
      <nav className="nav-inferior" aria-label="Secciones">
        {SECCIONES.filter((s) => PRINCIPALES.includes(s.id)).map((s) => (
          <button key={s.id} className={vista === s.id ? 'activo' : ''} onClick={() => irA(s.id)}>
            <s.icono size={22} />
            {s.nombre}
          </button>
        ))}
        <button className={enMas || mas ? 'activo' : ''} onClick={() => setMas((v) => !v)}>
          <Ellipsis size={22} />
          Más
        </button>
      </nav>
    </>
  );
}
