// Servidor de la CAJA PRINCIPAL: muestra la app y comparte los datos con las tablets y
// celulares conectados al mismo WiFi. No necesita internet ni instalar nada más que Node.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');
const DIST = path.join(RAIZ, 'dist');
const DATOS = process.env.CARPETA_DATOS || path.join(RAIZ, 'datos');
const RESPALDOS = path.join(DATOS, 'respaldos');
const PUERTO = Number(process.env.PUERTO || 5181);
const VERSION_API = 1;
const COLECCIONES = new Set(['ventas', 'productos', 'categorias', 'insumos', 'movimientos', 'turnos', 'espera', 'ajustes']);

fs.mkdirSync(RESPALDOS, { recursive: true });

/* ───────── Base de datos ───────── */
const db = new DatabaseSync(path.join(DATOS, 'cafeteria.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS registros (
    coleccion TEXT NOT NULL,
    id TEXT NOT NULL,
    datos TEXT,
    borrado INTEGER NOT NULL DEFAULT 0,
    actualizado INTEGER NOT NULL,
    dispositivo TEXT,
    seq INTEGER NOT NULL,
    PRIMARY KEY (coleccion, id)
  );
  CREATE INDEX IF NOT EXISTS idx_registros_seq ON registros(seq);
  CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY, valor TEXT);
  CREATE TABLE IF NOT EXISTS dispositivos (
    id TEXT PRIMARY KEY,
    nombre TEXT,
    punto TEXT UNIQUE,
    visto INTEGER,
    direccion TEXT
  );
`);

const leerMeta = db.prepare('SELECT valor FROM meta WHERE clave = ?');
const ponerMeta = db.prepare('INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor');
function meta(clave, defecto) {
  const r = leerMeta.get(clave);
  return r ? r.valor : defecto;
}
if (!meta('servidorId')) ponerMeta.run('servidorId', crypto.randomUUID());
const SERVIDOR_ID = meta('servidorId');
let seq = Number(meta('seq', '0'));

const buscarRegistro = db.prepare('SELECT actualizado FROM registros WHERE coleccion = ? AND id = ?');
const guardarRegistro = db.prepare(`
  INSERT INTO registros (coleccion, id, datos, borrado, actualizado, dispositivo, seq)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(coleccion, id) DO UPDATE SET datos = excluded.datos, borrado = excluded.borrado,
    actualizado = excluded.actualizado, dispositivo = excluded.dispositivo, seq = excluded.seq
`);
const leerDesde = db.prepare('SELECT coleccion, id, datos, borrado, actualizado, dispositivo, seq FROM registros WHERE seq > ? ORDER BY seq LIMIT ?');
const contarRegistros = db.prepare('SELECT COUNT(*) AS n FROM registros WHERE borrado = 0');

/** Guarda los cambios de un equipo. Gana el más reciente (relojes ya corregidos por cada equipo). */
function aplicar(cambios, dispositivo) {
  let aplicados = 0;
  db.exec('BEGIN');
  try {
    for (const c of cambios) {
      if (!COLECCIONES.has(c.coleccion) || typeof c.id !== 'string' || !c.id) continue;
      const previo = buscarRegistro.get(c.coleccion, c.id);
      if (previo && previo.actualizado > c.actualizado) continue; // ya hay algo más nuevo
      seq++;
      guardarRegistro.run(c.coleccion, c.id, c.borrado ? null : JSON.stringify(c.datos), c.borrado ? 1 : 0, Math.round(c.actualizado) || Date.now(), c.dispositivo || dispositivo || '', seq);
      aplicados++;
    }
    ponerMeta.run('seq', String(seq));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  if (aplicados) avisarEquipos();
  return aplicados;
}

/* ───────── Equipos (puntos de emisión) ───────── */
const buscarEquipo = db.prepare('SELECT * FROM dispositivos WHERE id = ?');
const puntosUsados = db.prepare('SELECT punto FROM dispositivos');
const crearEquipo = db.prepare('INSERT INTO dispositivos (id, nombre, punto, visto, direccion) VALUES (?, ?, ?, ?, ?)');
const verEquipo = db.prepare('UPDATE dispositivos SET nombre = ?, visto = ?, direccion = ? WHERE id = ?');
const listarEquipos = db.prepare('SELECT id, nombre, punto, visto, direccion FROM dispositivos ORDER BY punto');
const mayorNumeroDe = db.prepare("SELECT MAX(json_extract(datos, '$.numero')) AS n FROM registros WHERE coleccion = 'ventas' AND borrado = 0 AND json_extract(datos, '$.punto') = ?");

function esLocal(req) {
  const ip = req.socket.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function registrarEquipo(req, { id, nombre }) {
  const direccion = (req.socket.remoteAddress || '').replace('::ffff:', '');
  let eq = buscarEquipo.get(id);
  if (!eq) {
    const usados = new Set(puntosUsados.all().map((r) => r.punto));
    // La computadora de la caja (la que corre este servidor) es el punto 001
    let n = esLocal(req) && !usados.has('001') ? 1 : 2;
    while (usados.has(String(n).padStart(3, '0'))) n++;
    const punto = String(n).padStart(3, '0');
    crearEquipo.run(id, nombre || 'Equipo', punto, Date.now(), direccion);
    eq = buscarEquipo.get(id);
  } else {
    verEquipo.run(nombre || eq.nombre, Date.now(), direccion, id);
  }
  const mayor = mayorNumeroDe.get(eq.punto)?.n ?? 0;
  return { punto: eq.punto, mayorNumero: Number(mayor) || 0 };
}

/* ───────── Avisos en vivo (Server-Sent Events) ───────── */
const oyentes = new Set();
function avisarEquipos() {
  const msg = `data: ${JSON.stringify({ seq })}\n\n`;
  for (const res of oyentes) res.write(msg);
}
setInterval(() => {
  for (const res of oyentes) res.write(': sigo aqui\n\n');
}, 25_000);

/* ───────── Respaldos automáticos ─────────
   Una copia por día (con lo último de ese día), se renueva cada hora si hubo cambios
   y al cerrar la ventana. Se guardan los últimos 30 días. */
let seqRespaldado = -1;
function fechaLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function respaldar() {
  if (seq === seqRespaldado) return;
  try {
    const destino = path.join(RESPALDOS, `cafeteria-${fechaLocal()}.db`);
    const temporal = destino + '.tmp';
    if (fs.existsSync(temporal)) fs.unlinkSync(temporal);
    db.exec(`VACUUM INTO '${temporal.replace(/'/g, "''")}'`);
    fs.renameSync(temporal, destino);
    seqRespaldado = seq;
    const viejos = fs.readdirSync(RESPALDOS).filter((f) => /^cafeteria-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
    for (const f of viejos.slice(0, Math.max(0, viejos.length - 30))) fs.unlinkSync(path.join(RESPALDOS, f));
  } catch (e) {
    console.error('No se pudo hacer el respaldo automático:', e.message);
  }
}
respaldar();
setInterval(respaldar, 60 * 60 * 1000);

/* ───────── Utilidades HTTP ───────── */
function direccionesLAN() {
  const out = [];
  for (const [nombre, lista] of Object.entries(os.networkInterfaces())) {
    for (const i of lista || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      if (/vEthernet|WSL|VirtualBox|VMware|Hyper-V/i.test(nombre)) continue;
      out.push(`http://${i.address}:${PUERTO}`);
    }
  }
  return out;
}

function json(res, codigo, cuerpo) {
  const txt = JSON.stringify(cuerpo);
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(txt);
}

function leerCuerpo(req, limite = 40 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let tam = 0;
    const partes = [];
    req.on('data', (d) => {
      tam += d.length;
      if (tam > limite) {
        reject(new Error('Demasiado grande'));
        req.destroy();
      } else partes.push(d);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}'));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function archivo(req, res, ruta) {
  let rel = decodeURIComponent(ruta.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  const completo = path.normalize(path.join(DIST, rel));
  if (!completo.startsWith(DIST)) return json(res, 403, { error: 'No permitido' });
  fs.stat(completo, (err, st) => {
    const servir = !err && st.isFile() ? completo : path.join(DIST, 'index.html');
    const ext = path.extname(servir);
    const inmutable = servir.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, {
      'Content-Type': TIPOS[ext] || 'application/octet-stream',
      'Cache-Control': inmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(servir).pipe(res);
  });
}

/* ───────── Rutas ───────── */
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/info' && req.method === 'GET') {
      return json(res, 200, { app: 'cafeteria-pos', versionApi: VERSION_API, servidorId: SERVIDOR_ID, seq, ahora: Date.now(), registros: contarRegistros.get().n, direcciones: direccionesLAN() });
    }
    if (url.pathname === '/api/registrar' && req.method === 'POST') {
      const cuerpo = await leerCuerpo(req, 64 * 1024);
      if (!cuerpo.id) return json(res, 400, { error: 'Falta el id del equipo' });
      return json(res, 200, registrarEquipo(req, cuerpo));
    }
    if (url.pathname === '/api/subir' && req.method === 'POST') {
      const cuerpo = await leerCuerpo(req);
      const cambios = Array.isArray(cuerpo.cambios) ? cuerpo.cambios : [];
      const aplicados = aplicar(cambios, cuerpo.dispositivo);
      return json(res, 200, { ok: true, aplicados, seq });
    }
    if (url.pathname === '/api/bajar' && req.method === 'GET') {
      const desde = Number(url.searchParams.get('desde') || 0);
      const limite = Math.min(1000, Number(url.searchParams.get('limite') || 500));
      const filas = leerDesde.all(desde, limite);
      const cambios = filas.map((f) => ({ coleccion: f.coleccion, id: f.id, datos: f.datos ? JSON.parse(f.datos) : null, borrado: !!f.borrado, actualizado: f.actualizado, dispositivo: f.dispositivo, seq: f.seq }));
      const ultimo = filas.length ? filas[filas.length - 1].seq : seq;
      return json(res, 200, { cambios, seq: ultimo, hayMas: filas.length === limite });
    }
    if (url.pathname === '/api/eventos' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`retry: 3000\ndata: ${JSON.stringify({ seq })}\n\n`);
      oyentes.add(res);
      req.on('close', () => oyentes.delete(res));
      return;
    }
    if (url.pathname === '/api/equipos' && req.method === 'GET') {
      return json(res, 200, { equipos: listarEquipos.all(), conectados: oyentes.size });
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'No existe' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Método no permitido' });
    return archivo(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    return json(res, 500, { error: e.message || 'Error interno' });
  }
});

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n  El puerto ${PUERTO} ya está en uso: la app probablemente ya está abierta en otra ventana.\n`);
    process.exit(2);
  }
  throw e;
});

servidor.listen(PUERTO, '0.0.0.0', () => {
  console.log('');
  console.log('  ==========================================================');
  console.log('   CAFETERIA POS - caja principal funcionando');
  console.log(`   En esta computadora:  http://localhost:${PUERTO}`);
  const dirs = direccionesLAN();
  if (dirs.length) {
    console.log('   En tablets y celulares (mismo WiFi):');
    for (const d of dirs) console.log(`      ${d}`);
  }
  console.log('   Datos compartidos en: ' + path.join(DATOS, 'cafeteria.db'));
  console.log('   No cierres esta ventana mientras se use la app.');
  console.log('  ==========================================================');
  console.log('');
});

function cerrar() {
  respaldar();
  try {
    db.close();
  } catch {}
  process.exit(0);
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
// En Windows, cerrar la ventana negra avisa con SIGHUP: se alcanza a guardar el respaldo
process.on('SIGHUP', cerrar);
