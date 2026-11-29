import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useTienda } from './lib/store';
import { Encabezado, NavInferior } from './components/Encabezado';
import { Avisos, AvisoVersion, DialogoConfirmar, Logo } from './components/comunes';
import { ZonaImpresion } from './components/Recibo';
import { ModalEnlace } from './components/ModalEnlace';
import { Vender } from './pages/Vender';

// Las pantallas de gestión se cargan recién cuando se abren: la de ventas arranca más rápido
const cargarPedidos = () => import('./pages/Pedidos');
const cargarProductos = () => import('./pages/Productos');
const cargarReportes = () => import('./pages/Reportes');
const cargarAjustes = () => import('./pages/Ajustes');
const cargarCaja = () => import('./pages/Caja');
const cargarInventario = () => import('./pages/Inventario');
const cargarEmergencia = () => import('./components/Emergencia');
const Pedidos = lazy(() => cargarPedidos().then((m) => ({ default: m.Pedidos })));
const Productos = lazy(() => cargarProductos().then((m) => ({ default: m.Productos })));
const Reportes = lazy(() => cargarReportes().then((m) => ({ default: m.Reportes })));
const Ajustes = lazy(() => cargarAjustes().then((m) => ({ default: m.Ajustes })));
const Caja = lazy(() => cargarCaja().then((m) => ({ default: m.Caja })));
const Inventario = lazy(() => cargarInventario().then((m) => ({ default: m.Inventario })));
const ModalActivarEmergencia = lazy(() => cargarEmergencia().then((m) => ({ default: m.ModalActivarEmergencia })));
const ModalPasarVentas = lazy(() => cargarEmergencia().then((m) => ({ default: m.ModalPasarVentas })));

export function App() {
  const cargado = useTienda((s) => s.cargado);
  const vista = useTienda((s) => s.vista);
  const iniciar = useTienda((s) => s.iniciar);
  const mensajeCarga = useTienda((s) => s.mensajeCarga);

  useEffect(() => {
    void iniciar();
  }, [iniciar]);

  // Sin copia propia de la app (tablet abierta por WiFi): se traen ya todas las pantallas,
  // así siguen abriendo aunque después se caiga el WiFi o se apague la caja principal
  useEffect(() => {
    if (!cargado || navigator.serviceWorker?.controller) return;
    const t = setTimeout(() => {
      for (const f of [cargarPedidos, cargarCaja, cargarInventario, cargarProductos, cargarReportes, cargarAjustes]) void f().catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
  }, [cargado]);

  if (!cargado) {
    return (
      <div className="arranque">
        <Logo />
        <b>{mensajeCarga || 'Abriendo la caja…'}</b>
      </div>
    );
  }

  return (
    <div className="app">
      <Encabezado />
      <BandaEmergencia />
      <main className="contenido">
        {vista === 'vender' ? (
          <Vender />
        ) : (
          <Barrera key={vista}>
            <Suspense fallback={<div className="cargando-datos">Cargando…</div>}>
              {vista === 'pedidos' && <Pedidos />}
              {vista === 'caja' && <Caja />}
              {vista === 'inventario' && <Inventario />}
              {vista === 'productos' && <Productos />}
              {vista === 'reportes' && <Reportes />}
              {vista === 'ajustes' && <Ajustes />}
            </Suspense>
          </Barrera>
        )}
      </main>
      <NavInferior />
      <Avisos />
      <AvisoVersion />
      <DialogoConfirmar />
      <ModalEnlace />
      <ZonaImpresion />
    </div>
  );
}

/** Versión por internet: demostración o caja de emergencia (cuando la computadora de la caja no prende) */
function BandaEmergencia() {
  const estado = useTienda((s) => s.red.estado);
  const dispositivo = useTienda((s) => s.dispositivo);
  const ultimoPase = useTienda((s) => s.ultimoPase);
  const porPasar = useTienda((s) => (s.dispositivo.emergencia ? s.ventas.filter((v) => v.dispositivo === s.dispositivo.id && !v.demo && v.fecha > (s.ultimoPase ?? 0)).length : 0));
  const [modal, setModal] = useState<null | 'activar' | 'pasar'>(null);
  const esWeb = location.hostname.endsWith('github.io');
  if (!dispositivo.emergencia && !(esWeb && estado === 'solo')) return null;
  return (
    <>
      {dispositivo.emergencia ? (
        <div className="banda-demo emergencia">
          <span>
            <b>Caja de emergencia · serie {dispositivo.punto}.</b>{' '}
            {porPasar ? `${porPasar} ${porPasar === 1 ? 'venta' : 'ventas'} por pasar a la caja.` : ultimoPase ? 'Todo pasado a la caja.' : 'Cuando la caja vuelva, pásale estas ventas.'}
          </span>
          <button className="boton chico" onClick={() => setModal('pasar')}>
            Pasar ventas a la caja
          </button>
        </div>
      ) : (
        <div className="banda-demo">
          <span>
            <b>Versión por internet.</b> Sirve para probar la app o como <b>caja de emergencia</b> si la computadora del local no prende. Lo que registres aquí no llega solo a la caja.
          </span>
          <a className="boton chico" href="./instalar.html">
            Instalar en la computadora del local
          </a>
          <button className="boton chico" onClick={() => setModal('activar')}>
            Usar como caja de emergencia
          </button>
        </div>
      )}
      <Suspense fallback={null}>
        {modal === 'activar' && <ModalActivarEmergencia onCerrar={() => setModal(null)} />}
        {modal === 'pasar' && <ModalPasarVentas onCerrar={() => setModal(null)} />}
      </Suspense>
    </>
  );
}

/** Si una pantalla falla, muestra un aviso con botón para recargar en vez de dejar todo en blanco */
class Barrera extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(e: unknown) {
    console.error(e);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="tarjeta pedido-vacio" style={{ margin: 20, minHeight: 220 }}>
        <b style={{ color: 'var(--tinta)' }}>No se pudo abrir esta pantalla</b>
        <p style={{ margin: 0 }}>Tus datos están a salvo. Toca para recargar la app.</p>
        <button className="boton primario" onClick={() => location.reload()}>
          Recargar
        </button>
      </div>
    );
  }
}
