import { useEffect, useRef, useState } from 'react';
import { LifeBuoy, Send, Download, Upload } from 'lucide-react';
import { useTienda } from '../lib/store';
import { descargarArchivo, dinero, fecha } from '../lib/calculos';
import { armarPase, compartirArchivo, leerRespaldo, PUNTOS_EMERGENCIA, puedeCompartirArchivos } from '../lib/emergencia';
import { Modal } from './comunes';

/** Activar la caja de emergencia (versión por internet, cuando la computadora de la caja no prende) */
export function ModalActivarEmergencia({ onCerrar }: { onCerrar: () => void }) {
  const activarEmergencia = useTienda((s) => s.activarEmergencia);
  const avisar = useTienda((s) => s.avisar);
  const [punto, setPunto] = useState('901');
  const [nombre, setNombre] = useState('Caja de emergencia');
  const [respaldo, setRespaldo] = useState<{ texto: string; resumen: string } | null>(null);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const archivoRef = useRef<HTMLInputElement>(null);

  const elegirArchivo = async (f: File) => {
    setError('');
    try {
      const texto = await f.text();
      const d = leerRespaldo(texto);
      const cuando = d.fecha ? ` del ${fecha(new Date(d.fecha).getTime())}` : '';
      setRespaldo({ texto, resumen: `${d.productos.length} productos${d.insumos ? `, ${d.insumos.length} insumos` : ''}${cuando}` });
    } catch (e) {
      setRespaldo(null);
      setError(e instanceof Error ? e.message : 'No se pudo leer el archivo');
    }
  };

  const activar = async () => {
    setTrabajando(true);
    try {
      await activarEmergencia({ punto, nombre, respaldo: respaldo?.texto });
      avisar('Caja de emergencia lista');
      onCerrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo activar');
      setTrabajando(false);
    }
  };

  return (
    <Modal
      titulo="Usar como caja de emergencia"
      icono={
        <span className="boton-icono oscuro" style={{ width: 40, height: 40 }}>
          <LifeBuoy size={18} />
        </span>
      }
      onCerrar={onCerrar}
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="boton primario" disabled={trabajando} onClick={() => void activar()}>
            {trabajando ? 'Preparando…' : 'Activar caja de emergencia'}
          </button>
        </>
      }
    >
      <p className="ayuda" style={{ marginTop: 0 }}>
        Úsala solo si la computadora de la caja <b>no prende</b> o no está. Lo que vendas aquí se guarda en este equipo y, cuando la caja vuelva, lo pasas con el botón <b>“Pasar ventas a la caja”</b>. No se pierde ninguna venta.
      </p>
      <div className="campos-form">
        <label className="campo">
          <span>Nombre de este equipo</span>
          <input className="entrada" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="campo">
          <span>Serie de comprobantes</span>
          <select className="entrada" value={punto} onChange={(e) => setPunto(e.target.value)}>
            {PUNTOS_EMERGENCIA.map((p) => (
              <option key={p} value={p}>
                {p} {p === '901' ? '(primer equipo de emergencia)' : ''}
              </option>
            ))}
          </select>
          <small className="ayuda">Si usan dos equipos de emergencia a la vez, ponle una serie distinta a cada uno (901, 902…).</small>
        </label>
        <div className="campo">
          <span>Menú y precios</span>
          <input ref={archivoRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void elegirArchivo(f);
          }} />
          <button className="boton suave" onClick={() => archivoRef.current?.click()}>
            <Upload size={18} /> {respaldo ? 'Cambiar el respaldo' : 'Cargar mi menú desde un respaldo'}
          </button>
          <small className="ayuda">
            {respaldo ? (
              <b style={{ color: 'var(--verde-700)' }}>✅ Respaldo listo: {respaldo.resumen}</b>
            ) : (
              <>Sirve el archivo de Ajustes → “Descargar respaldo” o el de la carpeta <code>datos\respaldos</code> de la computadora. Sin respaldo se usa el menú de ejemplo (puedes cambiar los precios en Productos).</>
            )}
          </small>
          {error && <small style={{ color: 'var(--rojo)', fontWeight: 700 }}>{error}</small>}
        </div>
      </div>
    </Modal>
  );
}

/** Pasar a la caja lo que se vendió en este equipo de emergencia */
export function ModalPasarVentas({ onCerrar }: { onCerrar: () => void }) {
  const dispositivo = useTienda((s) => s.dispositivo);
  const marcarPase = useTienda((s) => s.marcarPase);
  const avisar = useTienda((s) => s.avisar);
  const [pase, setPase] = useState<Awaited<ReturnType<typeof armarPase>> | null>(null);
  const compartir = puedeCompartirArchivos();

  useEffect(() => {
    void armarPase(dispositivo).then(setPase);
  }, [dispositivo]);

  const validas = pase?.ventas.filter((v) => v.estado !== 'anulado') ?? [];
  const total = validas.reduce((s, v) => s + v.totales.total, 0);

  const enviar = async (modo: 'compartir' | 'descargar') => {
    if (!pase) return;
    const titulo = `Ventas de emergencia ${dispositivo.punto} (${validas.length} ventas, ${dinero(total)})`;
    let r: 'compartido' | 'descargado' | 'cancelado' = 'descargado';
    if (modo === 'compartir') r = await compartirArchivo(pase.nombre, pase.contenido, titulo);
    else descargarArchivo(pase.nombre, pase.contenido, 'application/json');
    if (r === 'cancelado') return;
    await marcarPase();
    avisar(r === 'compartido' ? 'Archivo enviado' : 'Archivo descargado');
  };

  return (
    <Modal
      titulo="Pasar ventas a la caja"
      icono={
        <span className="boton-icono oscuro" style={{ width: 40, height: 40 }}>
          <Send size={18} />
        </span>
      }
      onCerrar={onCerrar}
      pie={
        <>
          <span className="espacio" />
          <button className="boton" onClick={onCerrar}>
            Cerrar
          </button>
        </>
      }
    >
      {!pase ? (
        <p className="ayuda">Preparando…</p>
      ) : (
        <>
          <div className="resumen-pase">
            <b>{pase.ventas.length === 0 ? 'Todavía no hay ventas en este equipo' : `${validas.length} ventas · ${dinero(total)}`}</b>
            {pase.ventas.length > 0 && (
              <small>
                Serie {dispositivo.punto} · del {fecha(pase.ventas[0].fecha)} al {fecha(pase.ventas[pase.ventas.length - 1].fecha)}
                {pase.ventas.length > validas.length && ` · ${pase.ventas.length - validas.length} anuladas`}
              </small>
            )}
          </div>
          <ol className="pasos">
            <li>
              Envía el archivo a la computadora de la caja (o a un celular conectado a ella):
              <div className="acciones-datos" style={{ marginTop: 8 }}>
                {compartir && (
                  <button className="boton primario" onClick={() => void enviar('compartir')}>
                    <Send size={18} /> Enviar por WhatsApp, correo…
                  </button>
                )}
                <button className={compartir ? 'boton' : 'boton primario'} onClick={() => void enviar('descargar')}>
                  <Download size={18} /> Descargar el archivo
                </button>
              </div>
            </li>
            <li>
              En la caja: <b>Ajustes → Respaldo de datos → “Recibir ventas de emergencia”</b> y elige ese archivo.
            </li>
          </ol>
          <p className="ayuda">Puedes enviarlo las veces que quieras: la caja solo agrega lo que le falta, nunca duplica.</p>
        </>
      )}
    </Modal>
  );
}
