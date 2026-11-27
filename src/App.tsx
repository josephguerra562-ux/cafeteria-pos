import { useEffect } from 'react';
import { useTienda } from './lib/store';
import { Encabezado, NavInferior } from './components/Encabezado';
import { Avisos, DialogoConfirmar, Logo } from './components/comunes';
import { ZonaImpresion } from './components/Recibo';
import { Vender } from './pages/Vender';
import { Pedidos } from './pages/Pedidos';
import { Productos } from './pages/Productos';
import { Reportes } from './pages/Reportes';
import { Ajustes } from './pages/Ajustes';

export function App() {
  const cargado = useTienda((s) => s.cargado);
  const vista = useTienda((s) => s.vista);
  const iniciar = useTienda((s) => s.iniciar);

  useEffect(() => {
    void iniciar();
  }, [iniciar]);

  if (!cargado) {
    return (
      <div style={{ height: '100dvh', display: 'grid', placeItems: 'center' }}>
        <Logo className="marca-logo" />
      </div>
    );
  }

  return (
    <div className="app">
      <Encabezado />
      <main className="contenido">
        {vista === 'vender' && <Vender />}
        {vista === 'pedidos' && <Pedidos />}
        {vista === 'productos' && <Productos />}
        {vista === 'reportes' && <Reportes />}
        {vista === 'ajustes' && <Ajustes />}
      </main>
      <NavInferior />
      <Avisos />
      <DialogoConfirmar />
      <ZonaImpresion />
    </div>
  );
}
