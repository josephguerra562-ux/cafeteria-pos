import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ChartColumn, Check, ClipboardList, Coffee, DatabaseBackup, Package, Settings, UserRound } from 'lucide-react';
import { alertasStock, useTienda } from '../lib/store';
import { dinero, fechaLarga, inicioDelDia, cuantos } from '../lib/calculos';
import type { Vista } from '../lib/tipos';
import { Logo } from './comunes';
import { ImagenProducto } from './Ilustracion';

export const SECCIONES: { id: Vista; nombre: string; icono: typeof Coffee }[] = [
  { id: 'vender', nombre: 'Vender', icono: Coffee },
  { id: 'pedidos', nombre: 'Pedidos', icono: ClipboardList },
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

export function Encabezado() {
  const vista = useTienda((s) => s.vista);
  const irA = useTienda((s) => s.irA);
  const ajustes = useTienda((s) => s.ajustes);
  const ventas = useTienda((s) => s.ventas);
  const productos = useTienda((s) => s.productos);
  const preparando = ventas.filter((v) => v.estado === 'pagado' && v.preparacion !== 'entregado' && v.fecha >= inicioDelDia()).length;

  const hoy = useMemo(() => {
    const desde = inicioDelDia();
    const deHoy = ventas.filter((v) => v.fecha >= desde && v.estado === 'pagado');
    return { n: deHoy.length, total: deHoy.reduce((s, v) => s + v.totales.total, 0) };
  }, [ventas]);

  const alertas = useMemo(() => alertasStock(productos), [productos]);
  // Recordatorio de respaldo: si hay ventas reales y no se respalda hace 7 días o más
  const ultimoRespaldo = useTienda((s) => s.ultimoRespaldo);
  const hayVentasReales = useMemo(() => ventas.some((v) => !v.demo), [ventas]);
  const diasSinRespaldo = ultimoRespaldo ? Math.floor((Date.now() - ultimoRespaldo) / 86_400_000) : null;
  const pedirRespaldo = hayVentasReales && (diasSinRespaldo === null || diasSinRespaldo >= 7);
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
            {s.id === 'pedidos' && preparando > 0 && <span className="punto-contador" style={{ position: 'static', border: 0 }}>{preparando}</span>}
          </button>
        ))}
      </nav>

      <div className="encabezado-derecha">
        <div className="resumen-dia">
          Hoy: <b>{cuantos(hoy.n, 'pedido')}</b>
          <br />
          <b className="tabular">{dinero(hoy.total)}</b>
        </div>

        <div style={{ position: 'relative' }} ref={refAlertas}>
          <button className="boton-icono" aria-label="Avisos de inventario" onClick={() => setVerAlertas((v) => !v)}>
            <Bell size={20} />
            {totalAvisos > 0 && <span className="punto-contador">{totalAvisos}</span>}
          </button>
          {verAlertas && (
            <div className="menu-flotante" style={{ width: 300 }}>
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
              <h4>Inventario por reponer</h4>
              {alertas.length === 0 && <div className="menu-item">Todo en orden 👌</div>}
              {alertas.map((p) => (
                <button
                  key={p.id}
                  className="menu-item"
                  onClick={() => {
                    setVerAlertas(false);
                    irA('productos');
                  }}
                >
                  <span className="avatar" style={{ background: 'var(--crema-3)', overflow: 'hidden' }}>
                    <ImagenProducto foto={p.foto} arte={p.arte} tono={p.tono} nombre={p.nombre} className="" />
                  </span>
                  <span style={{ flex: 1 }}>
                    <b>{p.nombre}</b>
                    <div className="sub">{!p.disponible ? 'Marcado como no disponible' : p.stock <= 0 ? 'Agotado' : `Quedan ${p.stock} (mínimo ${p.stockMinimo})`}</div>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ position: 'relative' }} ref={refCajeros}>
          <button className="chip-cajero" onClick={() => setVerCajeros((v) => !v)} aria-label="Cambiar de cajero">
            <span className="avatar">{ajustes.cajeroActual.slice(0, 1).toUpperCase()}</span>
            <span className="textos">
              <div className="nombre">{ajustes.cajeroActual}</div>
              <div className="rol">Cajero</div>
            </span>
          </button>
          {verCajeros && <MenuCajeros cerrar={() => setVerCajeros(false)} />}
        </div>
      </div>
    </header>
  );
}

function MenuCajeros({ cerrar }: { cerrar: () => void }) {
  const ajustes = useTienda((s) => s.ajustes);
  const guardarAjustes = useTienda((s) => s.guardarAjustes);
  const irA = useTienda((s) => s.irA);
  const avisar = useTienda((s) => s.avisar);
  return (
    <div className="menu-flotante">
      <h4>¿Quién atiende?</h4>
      {ajustes.cajeros.map((c) => (
        <button
          key={c}
          className="menu-item"
          onClick={() => {
            void guardarAjustes({ cajeroActual: c });
            avisar(`Turno de ${c}`, 'info');
            cerrar();
          }}
        >
          <span className="avatar">{c.slice(0, 1).toUpperCase()}</span>
          <span style={{ flex: 1 }}>{c}</span>
          {c === ajustes.cajeroActual && <Check size={18} color="var(--verde-600)" />}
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

export function NavInferior() {
  const vista = useTienda((s) => s.vista);
  const irA = useTienda((s) => s.irA);
  return (
    <nav className="nav-inferior" aria-label="Secciones">
      {SECCIONES.map((s) => (
        <button key={s.id} className={vista === s.id ? 'activo' : ''} onClick={() => irA(s.id)}>
          <s.icono size={22} />
          {s.nombre}
        </button>
      ))}
    </nav>
  );
}
