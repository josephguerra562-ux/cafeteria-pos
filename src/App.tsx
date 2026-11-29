import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useTienda } from './lib/store';
import { Encabezado, NavInferior } from './components/Encabezado';
import { Avisos, AvisoVersion, DialogoConfirmar, Logo } from './components/comunes';
import { ZonaImpresion } from './components/Recibo';
import { ModalEnlace } from './components/ModalEnlace';
import { Vender } from './pages/Vender';

// Las pantallas de gestión se cargan recién cuando se abren: la de ventas arranca más rápido
const Pedidos = lazy(() => import('./pages/Pedidos').then((m) => ({ default: m.Pedidos })));
const Productos = lazy(() => import('./pages/Productos').then((m) => ({ default: m.Productos })));
const Reportes = lazy(() => import('./pages/Reportes').then((m) => ({ default: m.Reportes })));
const Ajustes = lazy(() => import('./pages/Ajustes').then((m) => ({ default: m.Ajustes })));
const Caja = lazy(() => import('./pages/Caja').then((m) => ({ default: m.Caja })));
const Inventario = lazy(() => import('./pages/Inventario').then((m) => ({ default: m.Inventario })));

export function App() {
  const cargado = useTienda((s) => s.cargado);
  const vista = useTienda((s) => s.vista);
  const iniciar = useTienda((s) => s.iniciar);
  const mensajeCarga = useTienda((s) => s.mensajeCarga);
  // La copia publicada en internet (GitHub Pages) no se conecta con la caja del local
  const esDemoWeb = useTienda((s) => s.red.estado === 'solo') && location.hostname.endsWith('github.io');

  useEffect(() => {
    void iniciar();
  }, [iniciar]);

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
      {esDemoWeb && (
        <div className="banda-demo">
          <b>Versión de demostración.</b> Lo que registres aquí se queda solo en este equipo y no llega a la caja del local. Para trabajar en el local, abre la dirección que muestra la computadora de la caja.
        </div>
      )}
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
