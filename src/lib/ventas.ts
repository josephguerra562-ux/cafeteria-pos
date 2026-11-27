import { useEffect, useMemo, useState } from 'react';
import { useTienda } from './store';
import * as db from './db';
import type { Venta } from './tipos';

/**
 * Ventas con fecha en [desde, hasta).
 * Las recientes salen de memoria al instante; si el rango incluye fechas más antiguas,
 * esa parte se lee de la base de datos (solo ese tramo, gracias al índice por fecha).
 */
export function useVentasRango(desde: number, hasta: number): { ventas: Venta[]; cargando: boolean } {
  const recientes = useTienda((s) => s.ventas);
  const corte = useTienda((s) => s.corte);
  const version = useTienda((s) => s.versionVentas);
  const necesitaBD = desde < corte;
  const finAntiguas = Math.min(hasta, corte);
  const clave = `${desde}|${finAntiguas}|${version}`;
  const [antiguas, setAntiguas] = useState<{ clave: string; ventas: Venta[] } | null>(null);

  useEffect(() => {
    if (!necesitaBD) return;
    let vigente = true;
    db.ventasEntre(desde, finAntiguas)
      .then((v) => {
        if (vigente) setAntiguas({ clave, ventas: v });
      })
      .catch(() => {
        if (vigente) setAntiguas({ clave, ventas: [] });
      });
    return () => {
      vigente = false;
    };
  }, [clave, necesitaBD, desde, finAntiguas]);

  const ventas = useMemo(() => {
    const deMemoria = recientes.filter((v) => v.fecha >= desde && v.fecha < hasta);
    if (!necesitaBD) return deMemoria;
    return antiguas?.clave === clave ? antiguas.ventas.concat(deMemoria) : deMemoria;
  }, [recientes, desde, hasta, necesitaBD, antiguas, clave]);

  return { ventas, cargando: necesitaBD && antiguas?.clave !== clave };
}
