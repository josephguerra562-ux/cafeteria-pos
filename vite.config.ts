import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Escribe en dist/sw.js la lista de archivos de la app para que funcione sin internet */
function listaSinConexion(): Plugin {
  let archivos: string[] = [];
  let salida = 'dist';
  return {
    name: 'lista-sin-conexion',
    apply: 'build',
    configResolved(c) {
      salida = c.build.outDir;
    },
    generateBundle(_, bundle) {
      archivos = Object.keys(bundle);
    },
    closeBundle() {
      const ruta = join(process.cwd(), salida, 'sw.js');
      const fijos = ['./', 'index.html', 'manifest.webmanifest', 'icono.svg', 'icono-192.png', 'icono-512.png'];
      const lista = [...fijos, ...archivos.map((a) => './' + a)];
      const sw = readFileSync(ruta, 'utf8')
        .replace('[] /*__ARCHIVOS__*/', JSON.stringify(lista))
        .replace('__VERSION__', Date.now().toString(36));
      writeFileSync(ruta, sw);
    },
  };
}

export default defineConfig({
  plugins: [react(), listaSinConexion()],
  base: './',
  preview: { port: 5181, strictPort: true, host: true },
});
