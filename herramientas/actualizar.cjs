'use strict';
// Descarga la última versión publicada en GitHub y reemplaza la app.
// No toca la carpeta "datos" (ventas, menú, inventario) ni los motores.
// Funciona con el motor antiguo (Node 12) y el nuevo: sin dependencias.
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const URL_ZIP = process.argv[2] || 'https://josephguerra562-ux.github.io/cafeteria-pos/actualizacion.zip';
const RAIZ = path.resolve(__dirname, '..');
const PROTEGIDO = /^(datos|node|node-antiguo)\//;

function descargar(url, saltos) {
  return new Promise(function (resolve, reject) {
    const cliente = url.indexOf('https:') === 0 ? https : http;
    const req = cliente.get(url, { headers: { 'User-Agent': 'cafeteria-pos-actualizador' } }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && saltos < 5) {
        res.resume();
        return resolve(descargar(new URL(res.headers.location, url).toString(), saltos + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('El servidor respondió ' + res.statusCode));
      }
      const partes = [];
      res.on('data', function (d) {
        partes.push(d);
      });
      res.on('end', function () {
        resolve(Buffer.concat(partes));
      });
      res.on('error', reject);
    });
    req.setTimeout(90000, function () {
      req.destroy(new Error('Tardó demasiado (revisa el internet)'));
    });
    req.on('error', reject);
  });
}

/** Lee un archivo ZIP en memoria: devuelve [{ nombre, datos }] */
function leerZip(buf) {
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error('El archivo descargado no es un ZIP válido');
  const total = buf.readUInt16LE(fin + 10);
  let p = buf.readUInt32LE(fin + 16);
  const salida = [];
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP dañado');
    const metodo = buf.readUInt16LE(p + 10);
    const tamComprimido = buf.readUInt32LE(p + 20);
    const largoNombre = buf.readUInt16LE(p + 28);
    const largoExtra = buf.readUInt16LE(p + 30);
    const largoComentario = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nombre = buf.toString('utf8', p + 46, p + 46 + largoNombre).replace(/\\/g, '/');
    p += 46 + largoNombre + largoExtra + largoComentario;
    if (nombre.charAt(nombre.length - 1) === '/') continue; // carpeta
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error('ZIP dañado');
    const inicio = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const crudo = buf.slice(inicio, inicio + tamComprimido);
    let datos;
    if (metodo === 0) datos = crudo;
    else if (metodo === 8) datos = zlib.inflateRawSync(crudo);
    else throw new Error('Formato de compresión no soportado');
    salida.push({ nombre: nombre, datos: datos });
  }
  return salida;
}

function borrarCarpeta(ruta) {
  if (!fs.existsSync(ruta)) return;
  if (fs.rmSync) fs.rmSync(ruta, { recursive: true, force: true });
  else fs.rmdirSync(ruta, { recursive: true });
}

function cajaAbierta() {
  return new Promise(function (resolve) {
    const req = http.get({ host: '127.0.0.1', port: 5181, path: '/api/info', headers: { 'X-Cafeteria': '1' }, timeout: 2000 }, function (res) {
      res.resume();
      resolve(true);
    });
    req.on('timeout', function () {
      req.destroy();
      resolve(false);
    });
    req.on('error', function () {
      resolve(false);
    });
  });
}

async function principal() {
  console.log('');
  if (await cajaAbierta()) {
    console.log('  Primero cierra la ventana negra de la caja principal y luego vuelve a abrir "actualizar".');
    return 2;
  }
  console.log('  Descargando la version nueva desde GitHub...');
  console.log('  (tus ventas, menu e inventario de la carpeta "datos" no se tocan)');
  const archivos = leerZip(await descargar(URL_ZIP, 0));
  const nombres = archivos.map(function (a) {
    return a.nombre;
  });
  if (nombres.indexOf('dist/index.html') === -1 || nombres.indexOf('servidor/servidor.cjs') === -1) throw new Error('El archivo descargado no es una actualizacion valida');
  // Todo bien: se reemplaza la app compilada y se escriben los archivos nuevos
  borrarCarpeta(path.join(RAIZ, 'dist'));
  let escritos = 0;
  archivos.forEach(function (a) {
    if (PROTEGIDO.test(a.nombre)) return;
    const destino = path.resolve(RAIZ, a.nombre);
    if (destino.indexOf(RAIZ + path.sep) !== 0) return; // nada fuera de la carpeta de la app
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, a.datos);
    escritos++;
  });
  console.log('');
  console.log('  Listo: version nueva instalada (' + escritos + ' archivos).');
  console.log('  Abre "Cafeteria POS" como siempre.');
  return 0;
}

principal().then(
  function (codigo) {
    process.exitCode = codigo;
  },
  function (e) {
    console.log('');
    console.log('  No se pudo actualizar: ' + (e && e.message ? e.message : e));
    console.log('  La version anterior sigue funcionando.');
    process.exitCode = 1;
  },
);
