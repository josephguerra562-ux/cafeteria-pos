import type { Ajustes, Arte, Categoria, Dispositivo, GrupoMod, Insumo, ItemReceta, Producto } from '../lib/tipos';

/* ───────── Insumos de ejemplo (costos aproximados en USD por g, ml o unidad) ───────── */
type BaseInsumo = [id: string, nombre: string, unidad: Insumo['unidad'], stockInicial: number, minimo: number, costo: number];

const INSUMOS_BASE: BaseInsumo[] = [
  ['cafe', 'Café en grano', 'g', 3200, 1000, 0.024],
  ['leche', 'Leche entera', 'ml', 9000, 4000, 0.0011],
  ['leche-deslac', 'Leche deslactosada', 'ml', 2000, 1000, 0.0013],
  ['leche-descrem', 'Leche descremada', 'ml', 1000, 500, 0.0011],
  ['leche-almendras', 'Leche de almendras', 'ml', 900, 500, 0.004],
  ['leche-avena', 'Leche de avena', 'ml', 1800, 500, 0.0035],
  ['leche-coco', 'Leche de coco', 'ml', 600, 500, 0.004],
  ['chocolate', 'Chocolate en polvo', 'g', 1500, 400, 0.012],
  ['crema', 'Crema batida', 'g', 1200, 300, 0.008],
  ['jarabe-vainilla', 'Jarabe de vainilla', 'ml', 700, 200, 0.012],
  ['jarabe-caramelo', 'Jarabe de caramelo', 'ml', 700, 200, 0.012],
  ['jarabe-avellana', 'Jarabe de avellana', 'ml', 700, 200, 0.012],
  ['salsa-chocolate', 'Salsa de chocolate', 'ml', 500, 200, 0.01],
  ['matcha', 'Té matcha', 'g', 180, 100, 0.09],
  ['chai', 'Chai en polvo', 'g', 600, 200, 0.015],
  ['galleta-triturada', 'Galleta triturada', 'g', 800, 200, 0.01],
  ['te-negro', 'Té negro (sobres)', 'unid', 40, 10, 0.08],
  ['te-verde', 'Té verde (sobres)', 'unid', 30, 10, 0.09],
  ['hierbas', 'Hierbas aromáticas (porción)', 'unid', 25, 10, 0.1],
  ['frutos-rojos', 'Frutos rojos (sobres)', 'unid', 20, 10, 0.12],
  ['croissant', 'Croissant', 'unid', 14, 5, 0.55],
  ['croissant-jq', 'Croissant jamón y queso', 'unid', 8, 4, 1],
  ['brownie', 'Brownie', 'unid', 10, 4, 0.6],
  ['cheesecake', 'Cheesecake (porción)', 'unid', 3, 4, 1.1],
  ['torta-choc', 'Torta de chocolate (porción)', 'unid', 6, 3, 0.95],
  ['muffin', 'Muffin de arándanos', 'unid', 9, 4, 0.7],
  ['galletas', 'Galletas con chips (paquete de 2)', 'unid', 20, 6, 0.4],
  ['sanduche-mixto', 'Sánduche mixto', 'unid', 7, 3, 1.2],
  ['sanduche-pollo', 'Sánduche de pollo', 'unid', 5, 3, 1.4],
  ['pan-yuca', 'Pan de yuca (porción de 3)', 'unid', 18, 6, 0.45],
  ['empanada-viento', 'Empanada de viento', 'unid', 0, 4, 0.55],
  ['empanada-verde', 'Empanada de verde', 'unid', 6, 4, 0.55],
];

export function insumosIniciales(): { insumos: Insumo[]; stock: Record<string, number> } {
  const stock: Record<string, number> = {};
  const insumos = INSUMOS_BASE.map(([id, nombre, unidad, inicial, minimo, costo], i) => {
    stock[id] = inicial;
    return { id, nombre, unidad, stockMinimo: minimo, costo, bloquear: unidad === 'unid', orden: i + 1 };
  });
  return { insumos, stock };
}

/* ───────── Opciones ───────── */
export const GRUPOS_MOD: GrupoMod[] = [
  {
    id: 'tamano',
    nombre: 'Tamaño',
    tipo: 'unico',
    defecto: 'regular',
    opciones: [
      { id: 'regular', nombre: 'Regular 12 oz', precio: 0 },
      { id: 'grande', nombre: 'Grande 16 oz', precio: 0.5, factor: 1.33 },
      { id: 'xl', nombre: 'Extra grande 20 oz', precio: 1, factor: 1.67 },
    ],
  },
  {
    id: 'leche',
    nombre: 'Leche',
    tipo: 'unico',
    defecto: 'entera',
    opciones: [
      { id: 'entera', nombre: 'Leche entera', precio: 0 },
      { id: 'deslactosada', nombre: 'Deslactosada', precio: 0, reemplaza: { de: 'leche', a: 'leche-deslac' } },
      { id: 'descremada', nombre: 'Descremada', precio: 0, reemplaza: { de: 'leche', a: 'leche-descrem' } },
      { id: 'almendras', nombre: 'Leche de almendras', precio: 0.6, reemplaza: { de: 'leche', a: 'leche-almendras' } },
      { id: 'avena', nombre: 'Leche de avena', precio: 0.6, reemplaza: { de: 'leche', a: 'leche-avena' } },
      { id: 'coco', nombre: 'Leche de coco', precio: 0.6, reemplaza: { de: 'leche', a: 'leche-coco' } },
    ],
  },
  {
    id: 'azucar',
    nombre: 'Azúcar',
    tipo: 'unico',
    defecto: 'normal',
    opciones: [
      { id: 'normal', nombre: 'Azúcar normal', precio: 0 },
      { id: 'poca', nombre: 'Poca azúcar', precio: 0 },
      { id: 'sin', nombre: 'Sin azúcar', precio: 0 },
      { id: 'stevia', nombre: 'Con stevia', precio: 0 },
      { id: 'panela', nombre: 'Con panela', precio: 0 },
    ],
  },
  {
    id: 'hielo',
    nombre: 'Hielo',
    tipo: 'unico',
    defecto: 'normal',
    opciones: [
      { id: 'normal', nombre: 'Hielo normal', precio: 0 },
      { id: 'poco', nombre: 'Poco hielo', precio: 0 },
      { id: 'sin', nombre: 'Sin hielo', precio: 0 },
      { id: 'extra', nombre: 'Extra hielo', precio: 0 },
    ],
  },
  {
    id: 'extras',
    nombre: 'Extras',
    tipo: 'multiple',
    opciones: [
      { id: 'shot', nombre: 'Shot extra de espresso', precio: 0.75, receta: [{ insumoId: 'cafe', cantidad: 9 }] },
      { id: 'crema', nombre: 'Crema batida', precio: 0.5, receta: [{ insumoId: 'crema', cantidad: 25 }] },
      { id: 'vainilla', nombre: 'Jarabe de vainilla', precio: 0.5, receta: [{ insumoId: 'jarabe-vainilla', cantidad: 15 }] },
      { id: 'caramelo', nombre: 'Jarabe de caramelo', precio: 0.5, receta: [{ insumoId: 'jarabe-caramelo', cantidad: 15 }] },
      { id: 'avellana', nombre: 'Jarabe de avellana', precio: 0.5, receta: [{ insumoId: 'jarabe-avellana', cantidad: 15 }] },
      { id: 'chocolate', nombre: 'Salsa de chocolate', precio: 0.5, receta: [{ insumoId: 'salsa-chocolate', cantidad: 15 }] },
      { id: 'canela', nombre: 'Canela', precio: 0 },
    ],
  },
  {
    id: 'calentar',
    nombre: 'Preparación',
    tipo: 'unico',
    defecto: 'normal',
    opciones: [
      { id: 'normal', nombre: 'Al natural', precio: 0 },
      { id: 'caliente', nombre: 'Calentado', precio: 0 },
    ],
  },
];

export const CATEGORIAS: Categoria[] = [
  { id: 'calientes', nombre: 'Cafés calientes', arte: 'americano', orden: 1 },
  { id: 'frios', nombre: 'Cafés fríos', arte: 'frio', orden: 2 },
  { id: 'cappuccinos', nombre: 'Cappuccinos', arte: 'cappuccino', orden: 3 },
  { id: 'espresso', nombre: 'Espresso', arte: 'espresso', orden: 4 },
  { id: 'americano', nombre: 'Americano', arte: 'americano', orden: 5 },
  { id: 'latte', nombre: 'Latte', arte: 'latte', orden: 6 },
  { id: 'mocaccino', nombre: 'Mocaccino', arte: 'mocaccino', orden: 7 },
  { id: 'frappes', nombre: 'Frappés', arte: 'frappe', orden: 8 },
  { id: 'te', nombre: 'Té e infusiones', arte: 'te', orden: 9 },
  { id: 'postres', nombre: 'Postres y panadería', arte: 'pastel', orden: 10 },
  { id: 'snacks', nombre: 'Snacks y salados', arte: 'sanduche', orden: 11 },
];

const CAFE = ['tamano', 'leche', 'azucar', 'extras'];
const CAFE_SIN_LECHE = ['tamano', 'azucar', 'extras'];
const FRIO = ['tamano', 'leche', 'azucar', 'hielo', 'extras'];

/** Receta corta: R({ cafe: 9, leche: 150 }) */
function R(x: Record<string, number>): ItemReceta[] {
  return Object.entries(x).map(([insumoId, cantidad]) => ({ insumoId, cantidad }));
}

type Base = [nombre: string, precio: number, arte: Arte, descripcion: string, receta: ItemReceta[], extra?: Partial<Producto>];

const LISTA: Record<string, { mods: string[]; items: Base[] }> = {
  calientes: {
    mods: CAFE,
    items: [
      ['Café pasado', 1.5, 'americano', 'Café de filtro tradicional, recién pasado.', R({ cafe: 12 }), { modificadores: CAFE_SIN_LECHE }],
      ['Café con leche', 1.9, 'latte', 'Café pasado con leche caliente.', R({ cafe: 10, leche: 150 }), { tono: '#c79a6c' }],
      ['Cortado', 2, 'espresso', 'Espresso cortado con un toque de leche texturizada.', R({ cafe: 9, leche: 40 }), { tono: '#8a5534' }],
      ['Chocolate caliente', 2.25, 'chocolate', 'Cacao ecuatoriano con leche cremosa.', R({ chocolate: 30, leche: 220 })],
    ],
  },
  espresso: {
    mods: ['azucar', 'extras'],
    items: [
      ['Espresso', 1.75, 'espresso', 'Shot intenso de grano 100% arábico.', R({ cafe: 9 })],
      ['Espresso doble', 2.25, 'espresso', 'Doble carga, cuerpo y aroma.', R({ cafe: 18 })],
      ['Macchiato', 2, 'espresso', 'Espresso manchado con espuma de leche.', R({ cafe: 9, leche: 30 }), { tono: '#a06a40', modificadores: ['leche', 'azucar', 'extras'] }],
      ['Ristretto', 1.75, 'espresso', 'Extracción corta, sabor concentrado.', R({ cafe: 9 })],
    ],
  },
  americano: {
    mods: CAFE_SIN_LECHE,
    items: [
      ['Americano', 1.9, 'americano', 'Espresso alargado con agua caliente.', R({ cafe: 9 })],
      ['Americano con leche', 2.1, 'americano', 'Americano con un chorrito de leche.', R({ cafe: 9, leche: 60 }), { tono: '#7a4b2c', modificadores: CAFE }],
      ['Americano vainilla', 2.4, 'americano', 'Americano con jarabe de vainilla.', R({ cafe: 9, 'jarabe-vainilla': 15 }), { tono: '#5b3620' }],
    ],
  },
  cappuccinos: {
    mods: CAFE,
    items: [
      ['Cappuccino', 2.5, 'cappuccino', 'Espresso, leche y espuma en partes iguales.', R({ cafe: 9, leche: 150 })],
      ['Cappuccino vainilla', 2.9, 'cappuccino', 'Cappuccino con jarabe de vainilla.', R({ cafe: 9, leche: 150, 'jarabe-vainilla': 15 })],
      ['Cappuccino avellana', 2.9, 'cappuccino', 'Cappuccino con jarabe de avellana.', R({ cafe: 9, leche: 150, 'jarabe-avellana': 15 })],
      ['Cappuccino canela', 2.75, 'cappuccino', 'Con canela espolvoreada.', R({ cafe: 9, leche: 150 })],
    ],
  },
  latte: {
    mods: CAFE,
    items: [
      ['Latte', 2.6, 'latte', 'Espresso con abundante leche vaporizada.', R({ cafe: 9, leche: 220 })],
      ['Latte caramelo', 3, 'latte', 'Latte con jarabe de caramelo.', R({ cafe: 9, leche: 220, 'jarabe-caramelo': 15 }), { tono: '#c08442' }],
      ['Latte vainilla', 3, 'latte', 'Latte con jarabe de vainilla.', R({ cafe: 9, leche: 220, 'jarabe-vainilla': 15 }), { tono: '#d2b07c' }],
      ['Matcha latte', 3.5, 'latte', 'Té matcha japonés con leche.', R({ matcha: 4, leche: 220 }), { tono: '#7da453' }],
    ],
  },
  mocaccino: {
    mods: CAFE,
    items: [
      ['Mocaccino', 3, 'mocaccino', 'Espresso, chocolate, leche y crema.', R({ cafe: 9, leche: 180, chocolate: 20, crema: 25 })],
      ['Mocaccino blanco', 3.2, 'mocaccino', 'Con chocolate blanco.', R({ cafe: 9, leche: 180, chocolate: 20, crema: 25 }), { tono: '#e9d9bd' }],
      ['Mocaccino menta', 3.2, 'mocaccino', 'Chocolate con un toque de menta.', R({ cafe: 9, leche: 180, chocolate: 20, crema: 25 }), { tono: '#6f9a7c' }],
    ],
  },
  frios: {
    mods: FRIO,
    items: [
      ['Café helado', 2.75, 'frio', 'Café frío con leche sobre hielo.', R({ cafe: 18, leche: 120 })],
      ['Cold brew', 3.25, 'frio', 'Infusión en frío por 18 horas.', R({ cafe: 25 }), { tono: '#3d2416', modificadores: ['tamano', 'azucar', 'hielo', 'extras'] }],
      ['Latte helado', 3, 'frio', 'Espresso y leche fría con hielo.', R({ cafe: 9, leche: 200 }), { tono: '#b98b62' }],
      ['Americano helado', 2.5, 'frio', 'Americano servido sobre hielo.', R({ cafe: 9 }), { tono: '#4a2c1a', modificadores: ['tamano', 'azucar', 'hielo', 'extras'] }],
      ['Caramelo helado', 3.25, 'frio', 'Latte frío con caramelo.', R({ cafe: 9, leche: 200, 'jarabe-caramelo': 20 }), { tono: '#c48a4c' }],
    ],
  },
  frappes: {
    mods: CAFE,
    items: [
      ['Frappé de café', 3.5, 'frappe', 'Café licuado con hielo y crema batida.', R({ cafe: 18, leche: 150, crema: 30 })],
      ['Frappé moca', 3.75, 'frappe', 'Café, chocolate y crema.', R({ cafe: 18, leche: 150, crema: 30, chocolate: 20 }), { tono: '#6b3f26' }],
      ['Frappé caramelo', 3.75, 'frappe', 'Café con caramelo y crema.', R({ cafe: 18, leche: 150, crema: 30, 'jarabe-caramelo': 20 }), { tono: '#c48a4c' }],
      ['Frappé cookies', 3.9, 'frappe', 'Galletas de chocolate y crema.', R({ cafe: 9, leche: 150, crema: 30, 'galleta-triturada': 25 }), { tono: '#8f8178' }],
      ['Frappé matcha', 4, 'frappe', 'Matcha licuado con leche y hielo.', R({ matcha: 5, leche: 180, crema: 30 }), { tono: '#8db35e' }],
    ],
  },
  te: {
    mods: ['tamano', 'azucar'],
    items: [
      ['Té negro', 1.5, 'te', 'Té negro aromático.', R({ 'te-negro': 1 })],
      ['Té verde', 1.5, 'te', 'Té verde suave.', R({ 'te-verde': 1 }), { tono: '#a7b450' }],
      ['Chai latte', 2.75, 'latte', 'Té chai especiado con leche.', R({ chai: 25, leche: 200 }), { tono: '#c99a63', modificadores: CAFE }],
      ['Horchata lojana', 1.5, 'infusion', 'Infusión de hierbas tradicional de Loja.', R({ hierbas: 1 }), { tono: '#c8475a' }],
      ['Infusión frutos rojos', 1.75, 'infusion', 'Mezcla de frutos rojos e hibisco.', R({ 'frutos-rojos': 1 }), { tono: '#a3283d' }],
      ['Aromática de hierbaluisa', 1.25, 'infusion', 'Hierbaluisa fresca con limón.', R({ hierbas: 1 }), { tono: '#d6b54a' }],
      ['Té helado de durazno', 2.25, 'jugo', 'Té negro frío con durazno.', R({ 'te-negro': 1 }), { tono: '#d9893a', modificadores: ['tamano', 'azucar', 'hielo'] }],
    ],
  },
  postres: {
    mods: ['calentar'],
    items: [
      ['Croissant', 1.75, 'croissant', 'Croissant de mantequilla horneado hoy.', R({ croissant: 1 })],
      ['Croissant jamón y queso', 2.75, 'croissant', 'Relleno de jamón y queso.', R({ 'croissant-jq': 1 }), { tono: '#c9813d' }],
      ['Brownie', 2, 'pastel', 'Brownie de chocolate con nueces.', R({ brownie: 1 }), { tono: '#5a3322' }],
      ['Cheesecake de maracuyá', 3.25, 'pastel', 'Base de galleta y salsa de maracuyá.', R({ cheesecake: 1 }), { tono: '#f2b630' }],
      ['Torta de chocolate', 3, 'pastel', 'Bizcocho húmedo de cacao fino.', R({ 'torta-choc': 1 }), { tono: '#4a2a1b' }],
      ['Muffin de arándanos', 2.25, 'muffin', 'Esponjoso con arándanos.', R({ muffin: 1 })],
      ['Galletas con chips (2)', 1.5, 'galleta', 'Galletas de chispas de chocolate.', R({ galletas: 1 })],
    ],
  },
  snacks: {
    mods: ['calentar'],
    items: [
      ['Sánduche mixto', 3.25, 'sanduche', 'Jamón, queso, lechuga y tomate.', R({ 'sanduche-mixto': 1 })],
      ['Sánduche de pollo', 3.75, 'sanduche', 'Pollo desmechado con salsa de la casa.', R({ 'sanduche-pollo': 1 }), { tono: '#e8c07a' }],
      ['Pan de yuca (3)', 1.5, 'pan', 'Recién horneados, con queso.', R({ 'pan-yuca': 1 })],
      ['Empanada de viento', 1.75, 'empanada', 'Con queso y azúcar espolvoreada.', R({ 'empanada-viento': 1 })],
      ['Empanada de verde', 1.75, 'empanada', 'De plátano verde rellena de queso.', R({ 'empanada-verde': 1 }), { tono: '#d7a23c' }],
    ],
  },
};

export function productosIniciales(): Producto[] {
  const productos: Producto[] = [];
  let orden = 0;
  for (const cat of CATEGORIAS) {
    const grupo = LISTA[cat.id];
    if (!grupo) continue;
    grupo.items.forEach(([nombre, precio, arte, descripcion, receta, extra], i) => {
      orden++;
      productos.push({
        id: `${cat.id}-${i + 1}`,
        nombre,
        categoriaId: cat.id,
        precio,
        descripcion,
        arte,
        modificadores: grupo.mods,
        disponible: true,
        receta,
        orden,
        ...extra,
      });
    });
  }
  return productos;
}

/** Recetas de ejemplo por id de producto (para pasar a inventario una versión anterior) */
export function recetasDeEjemplo(): Map<string, ItemReceta[]> {
  return new Map(productosIniciales().map((p) => [p.id, p.receta]));
}

export function ajustesIniciales(): Ajustes {
  return {
    negocio: {
      nombre: 'Grano Verde Café',
      ruc: '0999999999001',
      direccion: 'Av. Principal y Calle 10',
      telefono: '099 999 9999',
      pie: '¡Gracias por tu visita! Vuelve pronto.',
    },
    ivaPorcentaje: 15,
    preciosIncluyenIva: true,
    cajeros: ['Ana', 'Carlos', 'Administrador'],
    mesas: 12,
    gruposMod: GRUPOS_MOD,
  };
}

export function dispositivoInicial(id: string): Dispositivo {
  const ua = navigator.userAgent;
  const tipo = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? 'Tablet' : /Mobile|iPhone|Android/i.test(ua) ? 'Celular' : 'Computadora';
  return { id, nombre: tipo, punto: '001', siguienteNumero: 1, anchoRecibo: 80, imprimirAlCobrar: false, cajeroActual: 'Ana', pedirCaja: true };
}
