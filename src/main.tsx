import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './estilos.css';
import { App } from './App';
import { useTienda } from './lib/store';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Modo sin internet: el service worker guarda la app en el dispositivo
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const habiaVersion = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    // Cuando llega una versión nueva, se avisa (no se recarga sola para no cortar una venta)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (habiaVersion) useTienda.setState({ hayActualizacion: true });
    });
  });
}
