'use strict';
// Servidor de la CAJA PRINCIPAL: muestra la app y comparte los datos con las tablets y
// celulares conectados al mismo WiFi. No necesita internet ni instalar nada.
// Funciona con el motor antiguo (Node 12: Windows 7, 8 y 8.1) y con el nuevo (Windows 10/11):
// por eso no usa dependencias ni sintaxis moderna, y guarda los datos en archivos de texto.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const childProcess = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
const DIST = path.join(RAIZ, 'dist');
const DATOS = process.env.CARPETA_DATOS || path.join(RAIZ, 'datos');
const RESPALDOS = path.join(DATOS, 'respaldos');
const ARCHIVO_REGISTROS = path.join(DATOS, 'registros.log');
const ARCHIVO_META = path.join(DATOS, 'meta.json');
const ARCHIVO_RESTAURAR = path.join(DATOS, 'restaurar.json');
const PUERTO = Number(process.env.PUERTO || 5181);
const ABRIR = process.argv.indexOf('--abrir') !== -1;
const VERSION_API = 2;
const COLECCIONES = { ventas: 1, productos: 1, categorias: 1, insumos: 1, movimientos: 1, turnos: 1, espera: 1, ajustes: 1 };

fs.mkdirSync(RESPALDOS, { recursive: true });

function aleatorio(bytes) {
  return crypto.randomBytes(bytes).toString('hex');
}
function codigoNuevo() {
  return String(100000 + (crypto.randomBytes(4).readUInt32BE(0) % 900000));
}
function escribirAtomico(ruta, texto) {
  const tmp = ruta + '.tmp';
  fs.writeFileSync(tmp, texto);
  fs.renameSync(tmp, ruta);
}

/* ───────── Almacén de datos ─────────
   registros.log: una línea por cambio (se va agregando al final; nunca se reescribe a medias).
   meta.json: número de cambios, equipos registrados y el código para conectar equipos. */
const registros = new Map(); // "coleccion\0id" → { c, i, d (texto JSON o null), b, a, v, s, n?, p? }
let porSeq = []; // [{ s, k }] en el orden en que llegaron los cambios
const mayorPorPunto = {};
let cargando = true; // mientras se leen los archivos al abrir
let lineasLog = 0;
let meta = { servidorId: '', seq: 0, codigo: '', equipos: {}, llaves: {} };

function clave(c, i) {
  return c + '\u0000' + i;
}

function ponerEnMemoria(r) {
  const k = clave(r.c, r.i);
  const previo = registros.get(k);
  registros.set(k, r);
  porSeq.push({ s: r.s, k: k });
  if (r.c === 'ventas' && !r.b && typeof r.n === 'number') {
    const p = r.p || '001';
    if (!mayorPorPunto[p] || r.n > mayorPorPunto[p]) mayorPorPunto[p] = r.n;
  }
  // Si se borró la venta con el número más alto (por ejemplo, al borrar las ventas de ejemplo),
  // se recalcula para que la numeración de ese equipo pueda volver a empezar
  if (!cargando && r.c === 'ventas' && r.b && previo && typeof previo.n === 'number' && previo.n >= (mayorPorPunto[previo.p || '001'] || 0)) {
    recalcularMayor(previo.p || '001');
  }
}

function recalcularMayor(punto) {
  let mayor = 0;
  registros.forEach(function (x) {
    if (x.c === 'ventas' && !x.b && (x.p || '001') === punto && typeof x.n === 'number' && x.n > mayor) mayor = x.n;
  });
  mayorPorPunto[punto] = mayor;
}

function guardarMeta() {
  escribirAtomico(ARCHIVO_META, JSON.stringify(meta));
}

/** Lee un archivo de texto por partes (sirve aunque sea muy grande) */
function porLineas(ruta, alLeer) {
  const fd = fs.openSync(ruta, 'r');
  const buf = Buffer.alloc(1024 * 1024);
  let resto = '';
  try {
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n === 0) break;
      const texto = resto + buf.toString('utf8', 0, n);
      const partes = texto.split('\n');
      resto = partes.pop();
      for (let j = 0; j < partes.length; j++) alLeer(partes[j]);
    }
    if (resto) alLeer(resto);
  } finally {
    fs.closeSync(fd);
  }
}

function lineaDe(r) {
  const o = { c: r.c, i: r.i, b: r.b, a: r.a, v: r.v, s: r.s, d: r.d };
  if (r.n !== undefined) {
    o.n = r.n;
    o.p = r.p;
  }
  return JSON.stringify(o);
}

/** Reescribe el archivo solo con lo vigente (quita versiones viejas de cada registro) */
function compactar() {
  const lista = Array.from(registros.values()).sort(function (x, y) {
    return x.s - y.s;
  });
  const tmp = ARCHIVO_REGISTROS + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try {
    let bloque = [];
    for (let j = 0; j < lista.length; j++) {
      bloque.push(lineaDe(lista[j]));
      if (bloque.length >= 500) {
        fs.writeSync(fd, bloque.join('\n') + '\n');
        bloque = [];
      }
    }
    if (bloque.length) fs.writeSync(fd, bloque.join('\n') + '\n');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, ARCHIVO_REGISTROS);
  porSeq = lista.map(function (r) {
    return { s: r.s, k: clave(r.c, r.i) };
  });
  lineasLog = lista.length;
}

/** Datos de la versión anterior (base SQLite): solo se pueden leer con el motor nuevo */
function migrarDesdeSqlite() {
  const viejo = path.join(DATOS, 'cafeteria.db');
  if (!fs.existsSync(viejo)) return false;
  let sqlite;
  try {
    sqlite = require('node:sqlite');
  } catch (e) {
    console.error('  Hay datos de la version anterior (cafeteria.db). Abre la app una vez en Windows 10/11 para pasarlos.');
    return false;
  }
  const db = new sqlite.DatabaseSync(viejo);
  try {
    const m = db.prepare('SELECT clave, valor FROM meta').all();
    for (let j = 0; j < m.length; j++) {
      if (m[j].clave === 'servidorId') meta.servidorId = m[j].valor;
    }
    const eqs = db.prepare('SELECT id, nombre, punto, visto, direccion FROM dispositivos').all();
    for (let j = 0; j < eqs.length; j++) meta.equipos[eqs[j].id] = eqs[j];
    const filas = db.prepare('SELECT coleccion, id, datos, borrado, actualizado, dispositivo, seq FROM registros ORDER BY seq').all();
    let seqLocal = 0;
    for (let j = 0; j < filas.length; j++) {
      const f = filas[j];
      seqLocal++;
      const r = { c: f.coleccion, i: f.id, b: f.borrado ? 1 : 0, a: Number(f.actualizado), v: f.dispositivo || '', s: seqLocal, d: f.datos || null };
      if (r.c === 'ventas' && r.d) {
        try {
          const v = JSON.parse(r.d);
          r.n = v.numero;
          r.p = v.punto || '001';
        } catch (e) {}
      }
      ponerEnMemoria(r);
    }
    meta.seq = seqLocal;
  } finally {
    db.close();
  }
  compactar();
  fs.renameSync(viejo, viejo + '.pasado-a-texto');
  console.log('  Datos de la version anterior convertidos.');
  return true;
}

/** Restaurar un respaldo: copiar el archivo de "respaldos" como datos\restaurar.json */
function restaurarRespaldo() {
  if (!fs.existsSync(ARCHIVO_RESTAURAR)) return false;
  const r = JSON.parse(fs.readFileSync(ARCHIVO_RESTAURAR, 'utf8'));
  if (r.app !== 'cafeteria-pos-servidor' || !Array.isArray(r.registros)) throw new Error('restaurar.json no es un respaldo de la caja principal');
  registros.clear();
  porSeq = [];
  meta = Object.assign({ servidorId: '', seq: 0, codigo: '', equipos: {}, llaves: {} }, r.meta || {});
  let maxS = 0;
  for (let j = 0; j < r.registros.length; j++) {
    const x = r.registros[j];
    const reg = { c: x.c, i: x.i, b: x.b ? 1 : 0, a: x.a, v: x.v || '', s: x.s, d: x.d === null || x.d === undefined ? null : JSON.stringify(x.d) };
    if (x.n !== undefined) {
      reg.n = x.n;
      reg.p = x.p;
    }
    ponerEnMemoria(reg);
    if (reg.s > maxS) maxS = reg.s;
  }
  // Los equipos deben volver a descargar todo: nuevo identificador del servidor
  meta.servidorId = crypto.randomBytes(16).toString('hex');
  meta.seq = Math.max(meta.seq || 0, maxS);
  compactar();
  guardarMeta();
  fs.renameSync(ARCHIVO_RESTAURAR, path.join(DATOS, 'restaurar-usado-' + Date.now() + '.json'));
  console.log('  Respaldo restaurado.');
  return true;
}

function cargar() {
  if (fs.existsSync(ARCHIVO_META)) {
    try {
      meta = Object.assign(meta, JSON.parse(fs.readFileSync(ARCHIVO_META, 'utf8')));
    } catch (e) {
      console.error('  meta.json danado, se recupera lo posible:', e.message);
    }
  }
  if (restaurarRespaldo()) return;
  if (!fs.existsSync(ARCHIVO_REGISTROS)) migrarDesdeSqlite();
  if (fs.existsSync(ARCHIVO_REGISTROS) && registros.size === 0) {
    let maxS = 0;
    let malas = 0;
    porLineas(ARCHIVO_REGISTROS, function (linea) {
      if (!linea.trim()) return;
      try {
        const r = JSON.parse(linea);
        ponerEnMemoria(r);
        lineasLog++;
        if (r.s > maxS) maxS = r.s;
      } catch (e) {
        malas++; // por ejemplo, la última línea si se apagó la computadora a mitad de escritura
      }
    });
    meta.seq = Math.max(meta.seq || 0, maxS);
    if (malas) compactar();
  }
  if (!meta.servidorId) meta.servidorId = crypto.randomBytes(16).toString('hex');
  if (!meta.codigo) meta.codigo = codigoNuevo();
  meta.equipos = meta.equipos || {};
  meta.llaves = meta.llaves || {};
  guardarMeta();
}
cargar();
// Números más altos por equipo, contando solo las ventas que siguen vigentes
cargando = false;
Object.keys(mayorPorPunto).forEach(function (p) {
  recalcularMayor(p);
});

function cuantosVigentes() {
  let n = 0;
  registros.forEach(function (r) {
    if (!r.b) n++;
  });
  return n;
}
let vigentes = cuantosVigentes();

/** Guarda los cambios de un equipo. Gana el más reciente (relojes ya corregidos por cada equipo). */
function aplicar(cambios, dispositivo) {
  const lineas = [];
  for (let j = 0; j < cambios.length; j++) {
    const c = cambios[j];
    if (!c || !COLECCIONES[c.coleccion] || typeof c.id !== 'string' || !c.id) continue;
    const previo = registros.get(clave(c.coleccion, c.id));
    const a = Math.round(Number(c.actualizado)) || Date.now();
    if (previo && previo.a > a) continue; // ya hay algo más nuevo
    meta.seq++;
    const r = { c: c.coleccion, i: c.id, b: c.borrado ? 1 : 0, a: a, v: String(c.dispositivo || dispositivo || ''), s: meta.seq, d: c.borrado ? null : JSON.stringify(c.datos === undefined ? null : c.datos) };
    if (r.c === 'ventas' && !r.b && c.datos && typeof c.datos.numero === 'number') {
      r.n = c.datos.numero;
      r.p = c.datos.punto || '001';
    }
    if (previo && !previo.b) vigentes--;
    if (!r.b) vigentes++;
    ponerEnMemoria(r);
    lineas.push(lineaDe(r));
  }
  if (lineas.length) {
    fs.appendFileSync(ARCHIVO_REGISTROS, lineas.join('\n') + '\n');
    lineasLog += lineas.length;
    guardarMeta();
    avisarEquipos();
    programarRespaldo();
    if (lineasLog > 20000 && lineasLog > registros.size * 2) compactar();
  }
  return lineas.length;
}

/** Cambios con número mayor a "desde", en orden */
function desde(seqDesde, limite) {
  let bajo = 0;
  let alto = porSeq.length;
  while (bajo < alto) {
    const medio = (bajo + alto) >> 1;
    if (porSeq[medio].s <= seqDesde) bajo = medio + 1;
    else alto = medio;
  }
  const salida = [];
  let j = bajo;
  for (; j < porSeq.length && salida.length < limite; j++) {
    const e = porSeq[j];
    const r = registros.get(e.k);
    if (r && r.s === e.s) salida.push(r);
  }
  return { salida: salida, hayMas: salida.length === limite && j < porSeq.length };
}

/* ───────── Equipos y código de enlace ───────── */
function esLocal(req) {
  const ip = req.socket.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function llaveDe(req, url) {
  return String(req.headers['x-llave'] || url.searchParams.get('llave') || '');
}

function autorizado(req, url) {
  if (esLocal(req)) return true;
  const llave = llaveDe(req, url);
  return !!(llave && meta.llaves[llave]);
}

/** Protege contra páginas web extrañas que intenten usar la caja desde el navegador */
function hostValido(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

const intentosFallidos = {};
function demasiadosIntentos(ip) {
  const x = intentosFallidos[ip];
  return !!(x && x.n >= 10 && Date.now() - x.desde < 10 * 60 * 1000);
}
function anotarFallo(ip) {
  const x = intentosFallidos[ip];
  if (!x || Date.now() - x.desde > 10 * 60 * 1000) intentosFallidos[ip] = { n: 1, desde: Date.now() };
  else x.n++;
}

function registrarEquipo(req, url, cuerpo) {
  const ip = (req.socket.remoteAddress || '').replace('::ffff:', '');
  const id = String(cuerpo.id || '');
  if (!id) return { codigoHttp: 400, cuerpo: { error: 'Falta el id del equipo' } };
  let llave = '';
  if (!autorizado(req, url)) {
    if (demasiadosIntentos(ip)) return { codigoHttp: 429, cuerpo: { error: 'Demasiados intentos. Espera 10 minutos.' } };
    if (String(cuerpo.codigo || '').replace(/\D/g, '') !== meta.codigo) {
      if (cuerpo.codigo) anotarFallo(ip);
      return { codigoHttp: 401, cuerpo: { error: 'codigo' } };
    }
    llave = aleatorio(24);
    meta.llaves[llave] = id;
  } else if (!esLocal(req)) {
    llave = llaveDe(req, url);
  }
  let eq = meta.equipos[id];
  if (!eq) {
    const usados = {};
    Object.keys(meta.equipos).forEach(function (k) {
      usados[meta.equipos[k].punto] = true;
    });
    // La computadora de la caja (la que corre este servidor) es el punto 001
    let n = esLocal(req) && !usados['001'] ? 1 : 2;
    while (usados[String(n).padStart(3, '0')]) n++;
    eq = { id: id, nombre: '', punto: String(n).padStart(3, '0'), visto: 0, direccion: '' };
    meta.equipos[id] = eq;
  }
  eq.nombre = String(cuerpo.nombre || eq.nombre || 'Equipo').slice(0, 60);
  eq.visto = Date.now();
  eq.direccion = ip;
  guardarMeta();
  return { codigoHttp: 200, cuerpo: { punto: eq.punto, mayorNumero: mayorPorPunto[eq.punto] || 0, llave: llave } };
}

function quitarAcceso(id) {
  Object.keys(meta.llaves).forEach(function (k) {
    if (meta.llaves[k] === id) delete meta.llaves[k];
  });
  guardarMeta();
  // Se corta su conexión en vivo: el equipo pasa a pedir el código
  oyentes.forEach(function (idOyente, res) {
    if (idOyente === id) {
      oyentes.delete(res);
      res.end();
    }
  });
}

/* ───────── Avisos en vivo (Server-Sent Events) ───────── */
const oyentes = new Map(); // respuesta abierta → id del equipo ('' = la computadora de la caja)
function avisarEquipos() {
  const msg = 'data: ' + JSON.stringify({ seq: meta.seq }) + '\n\n';
  oyentes.forEach(function (_id, res) {
    res.write(msg);
  });
}
setInterval(function () {
  oyentes.forEach(function (_id, res) {
    res.write(': sigo aqui\n\n');
  });
}, 25000);

/* ───────── Respaldos automáticos ─────────
   Una copia por día (con lo último de ese día), se renueva cada hora si hubo cambios
   y al cerrar la ventana. Se guardan los últimos 30 días. */
let seqRespaldado = -1;
function fechaLocal() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function respaldar() {
  if (meta.seq === seqRespaldado) return;
  try {
    const destino = path.join(RESPALDOS, 'cafeteria-' + fechaLocal() + '.json');
    const tmp = destino + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeSync(fd, '{"app":"cafeteria-pos-servidor","fecha":' + JSON.stringify(new Date().toISOString()) + ',"meta":' + JSON.stringify(meta) + ',"registros":[\n');
      let primero = true;
      let bloque = [];
      registros.forEach(function (r) {
        let t = '{"c":' + JSON.stringify(r.c) + ',"i":' + JSON.stringify(r.i) + ',"b":' + r.b + ',"a":' + r.a + ',"v":' + JSON.stringify(r.v) + ',"s":' + r.s + ',"d":' + (r.d === null ? 'null' : r.d);
        if (r.n !== undefined) t += ',"n":' + JSON.stringify(r.n) + ',"p":' + JSON.stringify(r.p);
        bloque.push((primero ? '' : ',') + t + '}');
        primero = false;
        if (bloque.length >= 500) {
          fs.writeSync(fd, bloque.join('\n') + '\n');
          bloque = [];
        }
      });
      fs.writeSync(fd, bloque.join('\n') + '\n]}\n');
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, destino);
    seqRespaldado = meta.seq;
    const viejos = fs
      .readdirSync(RESPALDOS)
      .filter(function (f) {
        return /^cafeteria-\d{4}-\d{2}-\d{2}\.json$/.test(f);
      })
      .sort();
    for (let j = 0; j < viejos.length - 30; j++) fs.unlinkSync(path.join(RESPALDOS, viejos[j]));
  } catch (e) {
    console.error('No se pudo hacer el respaldo automatico:', e.message);
  }
}
respaldar();
setInterval(respaldar, 60 * 60 * 1000);
// Además, 5 minutos después del último cambio (por si se apaga la computadora sin cerrar la ventana)
let temporizadorRespaldo = null;
function programarRespaldo() {
  if (temporizadorRespaldo) clearTimeout(temporizadorRespaldo);
  temporizadorRespaldo = setTimeout(respaldar, 5 * 60 * 1000);
}

/* ───────── Utilidades HTTP ───────── */
/** Tarjetas de red de esta computadora (WiFi / cable): dirección y MAC (la MAC sirve para fijar la dirección en el router) */
function redesLAN() {
  const out = [];
  const redes = os.networkInterfaces();
  Object.keys(redes).forEach(function (nombre) {
    (redes[nombre] || []).forEach(function (i) {
      if (i.family !== 'IPv4' && i.family !== 4) return;
      if (i.internal) return;
      if (/vEthernet|WSL|VirtualBox|VMware|Hyper-V/i.test(nombre)) return;
      out.push({ ip: i.address, mac: String(i.mac || '').toUpperCase(), adaptador: nombre });
    });
  });
  return out;
}

function direccionesLAN() {
  return redesLAN().map(function (r) {
    return 'http://' + r.ip + ':' + PUERTO;
  });
}

/* Si la dirección de la computadora cambió desde la última vez, las tablets que guardan su
   propia copia de la app no la encuentran: se avisa en la ventana negra y en Ajustes */
let direccionAnterior = '';
(function revisarDireccion() {
  const actual = redesLAN().map(function (r) {
    return r.ip;
  });
  if (!actual.length) return;
  if (meta.ultimaIp && actual.indexOf(meta.ultimaIp) === -1) direccionAnterior = meta.ultimaIp;
  if (meta.ultimaIp !== actual[0]) {
    meta.ultimaIp = actual[0];
    guardarMeta();
  }
})();

function enviar(res, codigo, texto) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(texto);
}
function json(res, codigo, cuerpo) {
  enviar(res, codigo, JSON.stringify(cuerpo));
}

function leerCuerpo(req, limite) {
  return new Promise(function (resolve, reject) {
    let tam = 0;
    const partes = [];
    req.on('data', function (d) {
      tam += d.length;
      if (tam > limite) {
        reject(new Error('Demasiado grande'));
        req.destroy();
      } else partes.push(d);
    });
    req.on('end', function () {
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
  if (completo.indexOf(DIST) !== 0) return json(res, 403, { error: 'No permitido' });
  fs.stat(completo, function (err, st) {
    const servir = !err && st.isFile() ? completo : path.join(DIST, 'index.html');
    fs.stat(servir, function (err2, st2) {
      if (err2) return json(res, 404, { error: 'No encontrado' });
      const ext = path.extname(servir);
      const inmutable = servir.indexOf(path.sep + 'assets' + path.sep) !== -1;
      // Con el tamaño exacto: el navegador puede guardar la app en el equipo (service worker)
      res.writeHead(200, {
        'Content-Type': TIPOS[ext] || 'application/octet-stream',
        'Content-Length': st2.size,
        'Cache-Control': inmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(servir).pipe(res);
    });
  });
}

function bajarJson(seqDesde, limite) {
  const r = desde(seqDesde, limite);
  const partes = r.salida.map(function (x) {
    return '{"coleccion":' + JSON.stringify(x.c) + ',"id":' + JSON.stringify(x.i) + ',"datos":' + (x.d === null ? 'null' : x.d) + ',"borrado":' + (x.b ? 'true' : 'false') + ',"actualizado":' + x.a + ',"dispositivo":' + JSON.stringify(x.v) + ',"seq":' + x.s + '}';
  });
  const ultimo = r.salida.length ? r.salida[r.salida.length - 1].s : meta.seq;
  return '{"cambios":[' + partes.join(',') + '],"seq":' + ultimo + ',"hayMas":' + (r.hayMas ? 'true' : 'false') + '}';
}

function abrirNavegador() {
  if (process.platform !== 'win32') return;
  childProcess.exec('start "" "http://localhost:' + PUERTO + '"');
}

/* ───────── Rutas ───────── */
const servidor = http.createServer(function (req, res) {
  const url = new URL(req.url, 'http://x');
  if (!hostValido(req)) return json(res, 403, { error: 'No permitido' });
  const ruta = url.pathname;
  const esApi = ruta.indexOf('/api/') === 0;
  // Las llamadas de la app llevan esta marca: una página web extraña no puede imitarla
  if (esApi && ruta !== '/api/eventos' && req.headers['x-cafeteria'] !== '1') return json(res, 403, { error: 'No permitido' });

  (async function () {
    try {
      if (ruta === '/api/info' && req.method === 'GET') {
        const local = esLocal(req);
        return json(res, 200, { app: 'cafeteria-pos', versionApi: VERSION_API, servidorId: meta.servidorId, seq: meta.seq, ahora: Date.now(), registros: vigentes, direcciones: direccionesLAN(), autorizado: autorizado(req, url), local: local, redes: local ? redesLAN() : undefined, direccionAnterior: local ? direccionAnterior : undefined });
      }
      if (ruta === '/api/registrar' && req.method === 'POST') {
        const r = registrarEquipo(req, url, await leerCuerpo(req, 64 * 1024));
        return json(res, r.codigoHttp, r.cuerpo);
      }
      if (esApi && !autorizado(req, url)) return json(res, 401, { error: 'codigo' });

      if (ruta === '/api/subir' && req.method === 'POST') {
        const cuerpo = await leerCuerpo(req, 40 * 1024 * 1024);
        const aplicados = aplicar(Array.isArray(cuerpo.cambios) ? cuerpo.cambios : [], cuerpo.dispositivo);
        return json(res, 200, { ok: true, aplicados: aplicados, seq: meta.seq });
      }
      if (ruta === '/api/bajar' && req.method === 'GET') {
        const d = Number(url.searchParams.get('desde') || 0);
        const limite = Math.min(1000, Number(url.searchParams.get('limite') || 500));
        return enviar(res, 200, bajarJson(d, limite));
      }
      if (ruta === '/api/eventos' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write('retry: 3000\ndata: ' + JSON.stringify({ seq: meta.seq }) + '\n\n');
        oyentes.set(res, esLocal(req) ? '' : meta.llaves[llaveDe(req, url)] || '');
        req.on('close', function () {
          oyentes.delete(res);
        });
        return;
      }
      if (ruta === '/api/equipos' && req.method === 'GET') {
        const equipos = Object.keys(meta.equipos)
          .map(function (k) {
            const e = meta.equipos[k];
            const conAcceso = Object.keys(meta.llaves).some(function (l) {
              return meta.llaves[l] === e.id;
            });
            return { id: e.id, nombre: e.nombre, punto: e.punto, visto: e.visto, direccion: e.direccion, conAcceso: conAcceso || e.punto === '001' };
          })
          .sort(function (x, y) {
            return x.punto < y.punto ? -1 : 1;
          });
        return json(res, 200, { equipos: equipos, conectados: oyentes.size });
      }
      // Solo desde la computadora de la caja
      if (ruta === '/api/codigo' && esLocal(req)) {
        if (req.method === 'POST') {
          meta.codigo = codigoNuevo();
          guardarMeta();
        }
        return json(res, 200, { codigo: meta.codigo });
      }
      if (ruta === '/api/equipos/quitar' && req.method === 'POST' && esLocal(req)) {
        const cuerpo = await leerCuerpo(req, 64 * 1024);
        quitarAcceso(String(cuerpo.id || ''));
        return json(res, 200, { ok: true });
      }
      if (esApi) return json(res, 404, { error: 'No existe' });
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Metodo no permitido' });
      return archivo(req, res, ruta);
    } catch (e) {
      console.error(e);
      return json(res, 500, { error: e.message || 'Error interno' });
    }
  })();
});

servidor.on('error', function (e) {
  if (e.code === 'EADDRINUSE') {
    if (ABRIR) {
      // Ya estaba abierta en otra ventana: solo se abre el navegador
      console.log('  La caja principal ya estaba abierta. Abriendo el navegador...');
      abrirNavegador();
      setTimeout(function () {
        process.exit(3); // 3 = ya estaba abierta (el lanzador cierra su ventana)
      }, 1500);
      return;
    }
    console.error('\n  El puerto ' + PUERTO + ' ya esta en uso: la app probablemente ya esta abierta en otra ventana.\n');
    process.exit(2);
  }
  throw e;
});

servidor.listen(PUERTO, '0.0.0.0', function () {
  console.log('');
  console.log('  ==========================================================');
  console.log('   CAFETERIA POS - caja principal funcionando');
  console.log('   En esta computadora:  http://localhost:' + PUERTO);
  const redes = redesLAN();
  if (redes.length) {
    console.log('   En tablets y celulares (mismo WiFi):');
    redes.forEach(function (r) {
      console.log('      http://' + r.ip + ':' + PUERTO + '   (MAC ' + r.mac + ', para fijarla en el router)');
    });
  }
  if (direccionAnterior) {
    console.log('');
    console.log('   OJO: la direccion de esta computadora CAMBIO (antes era ' + direccionAnterior + ').');
    console.log('   Las tablets deben abrir la direccion nueva. Para que no vuelva a pasar,');
    console.log('   fijala en el router (guia: Direccion fija de la computadora).');
  }
  console.log('   Codigo para conectar un equipo nuevo:  ' + meta.codigo);
  console.log('   Datos en: ' + DATOS);
  console.log('   Motor: Node ' + process.version);
  console.log('   No cierres esta ventana mientras se use la app.');
  console.log('  ==========================================================');
  console.log('');
  if (ABRIR) abrirNavegador();
});

function cerrar() {
  respaldar();
  process.exit(0);
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
// En Windows, cerrar la ventana negra avisa con SIGHUP: se alcanza a guardar el respaldo
process.on('SIGHUP', cerrar);
