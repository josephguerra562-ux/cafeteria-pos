import type { Ajustes, Arte, Categoria, GrupoMod, Producto } from '../lib/tipos';

export const GRUPOS_MOD: GrupoMod[] = [
  {
    id: 'tamano',
    nombre: 'Tamaño',
    tipo: 'unico',
    defecto: 'regular',
    opciones: [
      { id: 'regular', nombre: 'Regular 12 oz', precio: 0 },
      { id: 'grande', nombre: 'Grande 16 oz', precio: 0.5 },
      { id: 'xl', nombre: 'Extra grande 20 oz', precio: 1 },
    ],
  },
  {
    id: 'leche',
    nombre: 'Leche',
    tipo: 'unico',
    defecto: 'entera',
    opciones: [
      { id: 'entera', nombre: 'Leche entera', precio: 0 },
      { id: 'deslactosada', nombre: 'Deslactosada', precio: 0 },
      { id: 'descremada', nombre: 'Descremada', precio: 0 },
      { id: 'almendras', nombre: 'Leche de almendras', precio: 0.6 },
      { id: 'avena', nombre: 'Leche de avena', precio: 0.6 },
      { id: 'coco', nombre: 'Leche de coco', precio: 0.6 },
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
      { id: 'shot', nombre: 'Shot extra de espresso', precio: 0.75 },
      { id: 'crema', nombre: 'Crema batida', precio: 0.5 },
      { id: 'vainilla', nombre: 'Jarabe de vainilla', precio: 0.5 },
      { id: 'caramelo', nombre: 'Jarabe de caramelo', precio: 0.5 },
      { id: 'avellana', nombre: 'Jarabe de avellana', precio: 0.5 },
      { id: 'chocolate', nombre: 'Salsa de chocolate', precio: 0.5 },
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

type Base = [nombre: string, precio: number, arte: Arte, descripcion: string, extra?: Partial<Producto>];

const LISTA: Record<string, { mods: string[]; items: Base[] }> = {
  calientes: {
    mods: CAFE,
    items: [
      ['Café pasado', 1.5, 'americano', 'Café de filtro tradicional, recién pasado.', { modificadores: CAFE_SIN_LECHE }],
      ['Café con leche', 1.9, 'latte', 'Café pasado con leche caliente.', { tono: '#c79a6c' }],
      ['Cortado', 2, 'espresso', 'Espresso cortado con un toque de leche texturizada.', { tono: '#8a5534' }],
      ['Chocolate caliente', 2.25, 'chocolate', 'Cacao ecuatoriano con leche cremosa.'],
    ],
  },
  espresso: {
    mods: ['azucar', 'extras'],
    items: [
      ['Espresso', 1.75, 'espresso', 'Shot intenso de grano 100% arábico.'],
      ['Espresso doble', 2.25, 'espresso', 'Doble carga, cuerpo y aroma.'],
      ['Macchiato', 2, 'espresso', 'Espresso manchado con espuma de leche.', { tono: '#a06a40', modificadores: ['leche', 'azucar', 'extras'] }],
      ['Ristretto', 1.75, 'espresso', 'Extracción corta, sabor concentrado.'],
    ],
  },
  americano: {
    mods: CAFE_SIN_LECHE,
    items: [
      ['Americano', 1.9, 'americano', 'Espresso alargado con agua caliente.'],
      ['Americano con leche', 2.1, 'americano', 'Americano con un chorrito de leche.', { tono: '#7a4b2c', modificadores: CAFE }],
      ['Americano vainilla', 2.4, 'americano', 'Americano con jarabe de vainilla.', { tono: '#5b3620' }],
    ],
  },
  cappuccinos: {
    mods: CAFE,
    items: [
      ['Cappuccino', 2.5, 'cappuccino', 'Espresso, leche y espuma en partes iguales.'],
      ['Cappuccino vainilla', 2.9, 'cappuccino', 'Cappuccino con jarabe de vainilla.'],
      ['Cappuccino avellana', 2.9, 'cappuccino', 'Cappuccino con jarabe de avellana.'],
      ['Cappuccino canela', 2.75, 'cappuccino', 'Con canela espolvoreada.'],
    ],
  },
  latte: {
    mods: CAFE,
    items: [
      ['Latte', 2.6, 'latte', 'Espresso con abundante leche vaporizada.'],
      ['Latte caramelo', 3, 'latte', 'Latte con jarabe de caramelo.', { tono: '#c08442' }],
      ['Latte vainilla', 3, 'latte', 'Latte con jarabe de vainilla.', { tono: '#d2b07c' }],
      ['Matcha latte', 3.5, 'latte', 'Té matcha japonés con leche.', { tono: '#7da453' }],
    ],
  },
  mocaccino: {
    mods: CAFE,
    items: [
      ['Mocaccino', 3, 'mocaccino', 'Espresso, chocolate, leche y crema.'],
      ['Mocaccino blanco', 3.2, 'mocaccino', 'Con chocolate blanco.', { tono: '#e9d9bd' }],
      ['Mocaccino menta', 3.2, 'mocaccino', 'Chocolate con un toque de menta.', { tono: '#6f9a7c' }],
    ],
  },
  frios: {
    mods: FRIO,
    items: [
      ['Café helado', 2.75, 'frio', 'Café frío con leche sobre hielo.'],
      ['Cold brew', 3.25, 'frio', 'Infusión en frío por 18 horas.', { tono: '#3d2416', modificadores: ['tamano', 'azucar', 'hielo', 'extras'] }],
      ['Latte helado', 3, 'frio', 'Espresso y leche fría con hielo.', { tono: '#b98b62' }],
      ['Americano helado', 2.5, 'frio', 'Americano servido sobre hielo.', { tono: '#4a2c1a', modificadores: ['tamano', 'azucar', 'hielo', 'extras'] }],
      ['Caramelo helado', 3.25, 'frio', 'Latte frío con caramelo.', { tono: '#c48a4c' }],
    ],
  },
  frappes: {
    mods: CAFE,
    items: [
      ['Frappé de café', 3.5, 'frappe', 'Café licuado con hielo y crema batida.'],
      ['Frappé moca', 3.75, 'frappe', 'Café, chocolate y crema.', { tono: '#6b3f26' }],
      ['Frappé caramelo', 3.75, 'frappe', 'Café con caramelo y crema.', { tono: '#c48a4c' }],
      ['Frappé cookies', 3.9, 'frappe', 'Galletas de chocolate y crema.', { tono: '#8f8178' }],
      ['Frappé matcha', 4, 'frappe', 'Matcha licuado con leche y hielo.', { tono: '#8db35e' }],
    ],
  },
  te: {
    mods: ['tamano', 'azucar'],
    items: [
      ['Té negro', 1.5, 'te', 'Té negro aromático.'],
      ['Té verde', 1.5, 'te', 'Té verde suave.', { tono: '#a7b450' }],
      ['Chai latte', 2.75, 'latte', 'Té chai especiado con leche.', { tono: '#c99a63', modificadores: CAFE }],
      ['Horchata lojana', 1.5, 'infusion', 'Infusión de hierbas tradicional de Loja.', { tono: '#c8475a' }],
      ['Infusión frutos rojos', 1.75, 'infusion', 'Mezcla de frutos rojos e hibisco.', { tono: '#a3283d' }],
      ['Aromática de hierbaluisa', 1.25, 'infusion', 'Hierbaluisa fresca con limón.', { tono: '#d6b54a' }],
      ['Té helado de durazno', 2.25, 'jugo', 'Té negro frío con durazno.', { tono: '#d9893a', modificadores: ['tamano', 'azucar', 'hielo'] }],
    ],
  },
  postres: {
    mods: ['calentar'],
    items: [
      ['Croissant', 1.75, 'croissant', 'Croissant de mantequilla horneado hoy.', { controlStock: true, stock: 14, stockMinimo: 5 }],
      ['Croissant jamón y queso', 2.75, 'croissant', 'Relleno de jamón y queso.', { controlStock: true, stock: 8, stockMinimo: 4, tono: '#c9813d' }],
      ['Brownie', 2, 'pastel', 'Brownie de chocolate con nueces.', { controlStock: true, stock: 10, stockMinimo: 4, tono: '#5a3322' }],
      ['Cheesecake de maracuyá', 3.25, 'pastel', 'Base de galleta y salsa de maracuyá.', { controlStock: true, stock: 3, stockMinimo: 4, tono: '#f2b630' }],
      ['Torta de chocolate', 3, 'pastel', 'Bizcocho húmedo de cacao fino.', { controlStock: true, stock: 6, stockMinimo: 3, tono: '#4a2a1b' }],
      ['Muffin de arándanos', 2.25, 'muffin', 'Esponjoso con arándanos.', { controlStock: true, stock: 9, stockMinimo: 4 }],
      ['Galletas con chips (2)', 1.5, 'galleta', 'Galletas de chispas de chocolate.', { controlStock: true, stock: 20, stockMinimo: 6 }],
    ],
  },
  snacks: {
    mods: ['calentar'],
    items: [
      ['Sánduche mixto', 3.25, 'sanduche', 'Jamón, queso, lechuga y tomate.', { controlStock: true, stock: 7, stockMinimo: 3 }],
      ['Sánduche de pollo', 3.75, 'sanduche', 'Pollo desmechado con salsa de la casa.', { controlStock: true, stock: 5, stockMinimo: 3, tono: '#e8c07a' }],
      ['Pan de yuca (3)', 1.5, 'pan', 'Recién horneados, con queso.', { controlStock: true, stock: 18, stockMinimo: 6 }],
      ['Empanada de viento', 1.75, 'empanada', 'Con queso y azúcar espolvoreada.', { controlStock: true, stock: 0, stockMinimo: 4 }],
      ['Empanada de verde', 1.75, 'empanada', 'De plátano verde rellena de queso.', { controlStock: true, stock: 6, stockMinimo: 4, tono: '#d7a23c' }],
    ],
  },
};

export function productosIniciales(): Producto[] {
  const productos: Producto[] = [];
  let orden = 0;
  for (const cat of CATEGORIAS) {
    const grupo = LISTA[cat.id];
    if (!grupo) continue;
    grupo.items.forEach(([nombre, precio, arte, descripcion, extra], i) => {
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
        controlStock: false,
        stock: 0,
        stockMinimo: 0,
        orden,
        ...extra,
      });
    });
  }
  return productos;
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
    anchoRecibo: 80,
    imprimirAlCobrar: false,
    cajeros: ['Ana', 'Carlos', 'Administrador'],
    cajeroActual: 'Ana',
    mesas: 12,
    siguienteNumero: 1,
    gruposMod: GRUPOS_MOD,
  };
}
