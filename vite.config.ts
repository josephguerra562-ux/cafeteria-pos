import { defineConfig, type Plugin } from 'vite';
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
  plugins: [listaSinConexion()],
  base: './',
  // Preact en lugar de React: misma forma de programar, ~50 KB menos para descargar y leer
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact/compat' } },
  resolve: {
    alias: [
      { find: /^react$/, replacement: 'preact/compat' },
      { find: /^react-dom$/, replacement: 'preact/compat' },
      { find: /^react-dom\/client$/, replacement: 'preact/compat/client' },
      { find: /^react\/jsx-runtime$/, replacement: 'preact/compat/jsx-runtime' },
      { find: /^react\/jsx-dev-runtime$/, replacement: 'preact/compat/jsx-dev-runtime' },
    ],
  },
  // Compatible con tablets y celulares de varios años (Android con Chrome 88+, iPad/iPhone con iOS 15+)
  build: {
    target: ['es2020', 'chrome88', 'safari15', 'firefox90', 'edge88'],
    cssTarget: ['chrome88', 'safari15', 'firefox90', 'edge88'],
  },
  preview: { port: 5181, strictPort: true, host: true },
});
