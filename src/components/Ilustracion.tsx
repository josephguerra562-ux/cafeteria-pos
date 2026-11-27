import { memo, type ReactElement, type ReactNode } from 'react';
import type { Arte } from '../lib/tipos';

/* Ilustraciones vectoriales propias de bebidas y comidas.
   Se usan cuando el producto aún no tiene una foto subida.
   Rendimiento: cada dibujo se convierte UNA sola vez en una imagen (data URL) y se
   reutiliza; así la pantalla tiene 1 elemento por dibujo en vez de ~35. */

function rgb(h: string): [number, number, number] {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** k > 0 aclara hacia blanco, k < 0 oscurece */
export function ajustar(hex: string, k: number): string {
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return '#' + rgb(hex).map((c) => f(c).toString(16).padStart(2, '0')).join('');
}

function esOscuro(hex: string): boolean {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.45;
}

const BORDE = '#e2dbc8';
const VIDRIO = '#c3d2c6';
const VERDE = '#1b5236';
const CREMA = '#f5f1e3';

export const TONO_DEFECTO: Record<Arte, string> = {
  espresso: '#6e3f22',
  americano: '#3b2416',
  cappuccino: '#8b5a3a',
  latte: '#a8744a',
  mocaccino: '#7b4a2e',
  frio: '#8a5a3a',
  frappe: '#b98a5e',
  te: '#b5672a',
  infusion: '#a3283d',
  chocolate: '#5a3220',
  jugo: '#f0932b',
  croissant: '#dc9c4f',
  pastel: '#4a2a1b',
  galleta: '#d9a35f',
  muffin: '#d79a52',
  sanduche: '#e8908f',
  empanada: '#e3a552',
  pan: '#e8b866',
  granos: '#6b3f26',
};

export const NOMBRE_ARTE: Record<Arte, string> = {
  espresso: 'Taza de espresso',
  americano: 'Taza alta (mug)',
  cappuccino: 'Taza de cappuccino',
  latte: 'Vaso de latte',
  mocaccino: 'Vaso con crema',
  frio: 'Vaso con hielo',
  frappe: 'Vaso de frappé',
  te: 'Taza de té',
  infusion: 'Infusión con hojas',
  chocolate: 'Chocolate con malvaviscos',
  jugo: 'Jugo / té helado',
  croissant: 'Croissant',
  pastel: 'Porción de torta',
  galleta: 'Galletas',
  muffin: 'Muffin',
  sanduche: 'Sánduche',
  empanada: 'Empanada',
  pan: 'Panes',
  granos: 'Granos de café',
};

const Sombra = ({ y = 109, rx = 34 }: { y?: number; rx?: number }) => <ellipse cx="60" cy={y} rx={rx} ry="4.5" fill="#1f2a22" opacity=".09" />;

const Vapor = ({ x = 60, y = 40 }: { x?: number; y?: number }) => (
  <g fill="none" stroke="#bdb5a3" strokeWidth="2.2" strokeLinecap="round" opacity=".55">
    <path d={`M${x - 9} ${y} c-4 -5 4 -9 0 -15`} />
    <path d={`M${x} ${y - 4} c-4 -5 4 -9 0 -15`} />
    <path d={`M${x + 9} ${y} c-4 -5 4 -9 0 -15`} />
  </g>
);

const Platillo = ({ y = 99, rx = 42 }: { y?: number; rx?: number }) => (
  <g>
    <ellipse cx="60" cy={y} rx={rx} ry="8.5" fill="#fff" stroke={BORDE} strokeWidth="1.5" />
    <ellipse cx="60" cy={y - 1.5} rx={rx * 0.62} ry="4.2" fill="#f2ede1" />
  </g>
);

const Asa = ({ d, ancho = 5 }: { d: string; ancho?: number }) => (
  <g fill="none" strokeLinecap="round">
    <path d={d} stroke={BORDE} strokeWidth={ancho + 3} />
    <path d={d} stroke="#fff" strokeWidth={ancho} />
  </g>
);

const Pajita = ({ x1, y1, x2, y2, ancho = 5 }: { x1: number; y1: number; x2: number; y2: number; ancho?: number }) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={VERDE} strokeWidth={ancho} strokeLinecap="round" />
);

function Crema({ circulos }: { circulos: [number, number, number][] }) {
  return (
    <g>
      {circulos.map(([cx, cy, r], i) => (
        <circle key={`b${i}`} cx={cx} cy={cy} r={r + 1.3} fill="#e9dfcb" />
      ))}
      {circulos.map(([cx, cy, r], i) => (
        <circle key={`f${i}`} cx={cx} cy={cy} r={r} fill="#fffaf1" />
      ))}
    </g>
  );
}

function dibujar(arte: Arte, t: string, id: string): ReactNode {
  const g = (n: string) => `${id}-${n}`;
  const url = (n: string) => `url(#${g(n)})`;

  switch (arte) {
    case 'espresso':
      return (
        <>
          <Sombra />
          <Platillo />
          <Asa d="M83 66 q15 -3 14 9 q-1 11 -17 10" />
          <path d="M36 60 h48 c0 22 -8 36 -24 36 c-16 0 -24 -14 -24 -36z" fill={url('taza')} stroke={BORDE} strokeWidth="1.5" />
          <ellipse cx="60" cy="60" rx="24" ry="5.5" fill="#fff" stroke={BORDE} strokeWidth="1.5" />
          <ellipse cx="60" cy="60.8" rx="20.5" ry="3.8" fill={t} />
          <ellipse cx="56" cy="60.2" rx="8" ry="1.3" fill={ajustar(t, 0.4)} opacity=".8" />
          <Vapor y={48} />
        </>
      );

    case 'americano':
    case 'chocolate':
      return (
        <>
          <Sombra y={106} rx={30} />
          <Asa d="M82 54 h4 a12 12 0 0 1 0 24 h-4" ancho={6} />
          <rect x="32" y="42" width="50" height="60" rx="10" fill={url('taza')} stroke={BORDE} strokeWidth="1.5" />
          <rect x="32.8" y="76" width="48.4" height="9" fill={arte === 'chocolate' ? '#7a4a30' : VERDE} />
          <circle cx="57" cy="80.5" r="2.2" fill={CREMA} />
          <ellipse cx="57" cy="42" rx="25" ry="5.5" fill="#fff" stroke={BORDE} strokeWidth="1.5" />
          <ellipse cx="57" cy="42.8" rx="21.5" ry="3.8" fill={t} />
          {arte === 'chocolate' ? (
            <g stroke="#eadfd2" strokeWidth=".8">
              <rect x="45" y="37" width="8" height="6" rx="1.5" fill="#fff" transform="rotate(-12 49 40)" />
              <rect x="54" y="35.5" width="8" height="6" rx="1.5" fill="#f8d7de" transform="rotate(8 58 38)" />
              <rect x="62" y="38" width="8" height="6" rx="1.5" fill="#fff" transform="rotate(18 66 41)" />
            </g>
          ) : (
            <ellipse cx="53" cy="42.3" rx="8" ry="1.2" fill={ajustar(t, 0.35)} opacity=".7" />
          )}
          <Vapor x={57} y={32} />
        </>
      );

    case 'cappuccino':
      return (
        <>
          <Sombra />
          <Platillo y={100} rx={44} />
          <Asa d="M93 63 q14 0 12 12 q-2 10 -16 8" />
          <path d="M24 58 h72 c0 26 -14 40 -36 40 c-22 0 -36 -14 -36 -40z" fill={url('taza')} stroke={BORDE} strokeWidth="1.5" />
          <path d="M25 58.5 c2 -15 68 -15 70 0 z" fill="#f6ecdb" stroke="#ebdcc2" strokeWidth="1" />
          <path d="M60 55 c-4 -5 -11 -2 -8 3 c1.5 2.4 5 4 8 6 c3 -2 6.5 -3.6 8 -6 c3 -5 -4 -8 -8 -3z" fill={ajustar(t, 0.35)} opacity=".85" />
          {[
            [40, 54],
            [46, 50],
            [74, 51],
            [80, 55],
            [68, 48.5],
            [52, 48],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="1.1" fill={t} opacity=".7" />
          ))}
          <ellipse cx="60" cy="58.5" rx="36" ry="4" fill="none" stroke={BORDE} strokeWidth="1.2" />
          <Vapor y={40} />
        </>
      );

    case 'latte':
    case 'mocaccino': {
      const G = 'M38 24 h44 l-4.5 74 a8 8 0 0 1 -8 7.5 h-19 a8 8 0 0 1 -8 -7.5 z';
      const tope = arte === 'latte' ? 32 : 30;
      return (
        <>
          <Sombra y={107} rx={28} />
          <path d={G} fill="#fff" opacity=".6" />
          <g clipPath={url('clip')}>
            <rect x="30" y={tope} width="60" height="80" fill={url('liq')} />
          </g>
          {arte === 'mocaccino' && (
            <>
              <Crema
                circulos={[
                  [46, 25, 9],
                  [59, 19, 11],
                  [73, 24, 9.5],
                  [52, 14, 6],
                  [65, 12, 6.5],
                ]}
              />
              <path d="M41 23 q6 -7 12 -1 t12 -1 t12 1" fill="none" stroke={ajustar(t, -0.35)} strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="58" cy="9" r="1.4" fill={ajustar(t, -0.3)} />
              <circle cx="64" cy="8" r="1.2" fill={ajustar(t, -0.3)} />
            </>
          )}
          <path d={G} fill="none" stroke={VIDRIO} strokeWidth="1.8" />
          {arte === 'latte' && <ellipse cx="60" cy="24" rx="22" ry="2.6" fill="#fff" fillOpacity=".5" stroke={VIDRIO} strokeWidth="1.5" />}
          <path d="M44 34 l3.2 62" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
        </>
      );
    }

    case 'frio':
    case 'jugo': {
      const G = 'M36 20 h48 l-5 78 a8 8 0 0 1 -8 7.5 h-22 a8 8 0 0 1 -8 -7.5 z';
      return (
        <>
          <Sombra y={107} rx={30} />
          <Pajita x1={75} y1={4} x2={63} y2={90} />
          <path d={G} fill="#fff" opacity=".55" />
          <g clipPath={url('clip')}>
            <rect x="30" y="31" width="60" height="80" fill={url('liq')} opacity=".95" />
            <g fill="#fff" fillOpacity=".45" stroke="#fff" strokeOpacity=".9" strokeWidth="1.4">
              <rect x="42" y="28" width="15" height="13" rx="3" transform="rotate(-12 49 34)" />
              <rect x="59" y="25" width="15" height="13" rx="3" transform="rotate(12 66 31)" />
              <rect x="50" y="42" width="13" height="12" rx="3" transform="rotate(22 56 48)" />
            </g>
          </g>
          <path d={G} fill="none" stroke={VIDRIO} strokeWidth="1.8" />
          <path d="M42 30 l3.5 64" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
          <g fill="#fff" opacity=".8">
            <ellipse cx="72" cy="70" rx="1.2" ry="1.8" />
            <ellipse cx="68" cy="84" rx="1" ry="1.5" />
            <ellipse cx="51" cy="88" rx="1" ry="1.4" />
          </g>
          {arte === 'jugo' && (
            <g transform="translate(40 21)">
              <circle r="11" fill="#f7c948" stroke="#e8891c" strokeWidth="2" />
              {[0, 45, 90, 135].map((a) => (
                <line key={a} x1={-8 * Math.cos((a * Math.PI) / 180)} y1={-8 * Math.sin((a * Math.PI) / 180)} x2={8 * Math.cos((a * Math.PI) / 180)} y2={8 * Math.sin((a * Math.PI) / 180)} stroke="#fbe7a1" strokeWidth="1.2" />
              ))}
            </g>
          )}
        </>
      );
    }

    case 'frappe': {
      const C = 'M37 46 h46 l-5.5 52 a7 7 0 0 1 -7 6 h-21 a7 7 0 0 1 -7 -6 z';
      return (
        <>
          <Sombra y={107} rx={28} />
          <path d={C} fill={url('liq')} />
          <path d="M40 50 l4 50" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".35" />
          <circle cx="60" cy="75" r="9.5" fill={VERDE} />
          <ellipse cx="60" cy="75" rx="3.4" ry="5" fill={CREMA} transform="rotate(30 60 75)" />
          <path d="M58.3 71.5 q3.4 3.5 0 7" stroke={VERDE} strokeWidth="1.1" fill="none" transform="rotate(30 60 75)" />
          <Crema
            circulos={[
              [48, 39, 9],
              [60, 33, 11],
              [72, 39, 9],
              [54, 27, 6],
              [66, 27, 6],
            ]}
          />
          <path d="M44 37 q8 -8 16 -2 t16 0" fill="none" stroke={ajustar(t, -0.35)} strokeWidth="2.2" strokeLinecap="round" />
          <Pajita x1={64} y1={40} x2={77} y2={2} ancho={6} />
          <path d="M35 44 c0 -33 50 -33 50 0" fill="#fff" fillOpacity=".25" stroke={VIDRIO} strokeWidth="1.6" />
          <rect x="33" y="42" width="54" height="6" rx="3" fill="#f4f7f4" stroke={VIDRIO} strokeWidth="1.2" />
          <path d="M42 30 q4 -12 14 -15" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".8" />
        </>
      );
    }

    case 'te':
    case 'infusion': {
      const C = 'M30 54 h60 c0 25 -12 40 -30 40 c-18 0 -30 -15 -30 -40 z';
      return (
        <>
          <Sombra />
          <Platillo />
          <path d="M89 62 q13 -1 12 10 q-1 10 -15 10" fill="none" stroke={VIDRIO} strokeWidth="4" strokeLinecap="round" />
          <path d={C} fill="#fff" opacity=".5" />
          <path d="M33 59 h54 c-1.5 20 -11.5 31 -27 31 c-15.5 0 -25.5 -11 -27 -31 z" fill={url('liq')} />
          <ellipse cx="60" cy="59" rx="27" ry="4" fill={ajustar(t, 0.28)} />
          {arte === 'infusion' ? (
            <>
              <path d="M64 59 q9 -10 19 -4 q-8 8 -19 4 z" fill="#5f9a48" />
              <path d="M64 59 q9 -2 19 -4" stroke="#3f7a32" strokeWidth=".8" fill="none" />
              <ellipse cx="47" cy="59.5" rx="8" ry="2.4" fill="#f2d14b" stroke="#e0b52c" strokeWidth="1" />
            </>
          ) : (
            <>
              <path d="M55 58 q-14 -3 -19 15" fill="none" stroke="#cfc6b0" strokeWidth="1.2" />
              <rect x="29" y="72" width="13" height="15" rx="2" fill={VERDE} />
              <circle cx="35.5" cy="79.5" r="2.2" fill={CREMA} />
            </>
          )}
          <path d={C} fill="none" stroke={VIDRIO} strokeWidth="1.8" />
          <ellipse cx="60" cy="54" rx="30" ry="4.5" fill="none" stroke={VIDRIO} strokeWidth="1.5" />
          <path d="M37 62 q3 18 14 25" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".7" />
          <Vapor y={42} />
        </>
      );
    }

    case 'croissant': {
      const borde = ajustar(t, -0.35);
      const seg = (cx: number, cy: number, rx: number, ry: number, rot: number) => (
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${rot} ${cx} ${cy})`} fill={url('dorado')} stroke={borde} strokeWidth="1.3" />
      );
      return (
        <>
          <Sombra y={104} rx={40} />
          <ellipse cx="60" cy="94" rx="46" ry="10" fill="#fff" stroke={BORDE} strokeWidth="1.5" />
          <ellipse cx="60" cy="92.5" rx="30" ry="5.5" fill="#f2ede1" />
          {seg(28, 80, 9, 12, -55)}
          {seg(92, 80, 9, 12, 55)}
          {seg(41, 72, 12, 16, -32)}
          {seg(79, 72, 12, 16, 32)}
          {seg(60, 67, 15, 19, 0)}
          <ellipse cx="55" cy="59" rx="4" ry="8" fill="#fff" opacity=".25" />
          <ellipse cx="38" cy="66" rx="2.5" ry="5" fill="#fff" opacity=".2" transform="rotate(-32 38 66)" />
        </>
      );
    }

    case 'pastel': {
      const oscuro = esOscuro(t);
      const banda = (a: number, b: number, color: string) => <polygon points={`24,${74 + a} 98,${62 + a} 98,${62 + b} 24,${74 + b}`} fill={color} />;
      return (
        <>
          <Sombra y={106} rx={40} />
          <ellipse cx="62" cy="99" rx="46" ry="9.5" fill="#fff" stroke={BORDE} strokeWidth="1.5" />
          <ellipse cx="62" cy="97.5" rx="30" ry="5" fill="#f2ede1" />
          {oscuro ? (
            <>
              {banda(0, 5, t)}
              {banda(5, 13, ajustar(t, 0.22))}
              {banda(13, 16, '#f1e2c6')}
              {banda(16, 24, ajustar(t, 0.22))}
              {banda(24, 28, ajustar(t, 0.1))}
            </>
          ) : (
            <>
              {banda(0, 4, t)}
              {banda(4, 21, '#fbf0d6')}
              {banda(21, 28, '#c98b4a')}
            </>
          )}
          <polygon points="24,74 76,50 98,62" fill={oscuro ? ajustar(t, 0.08) : t} />
          <polygon points="24,74 98,62 98,90 24,102" fill="none" stroke="#00000018" strokeWidth="1" />
          <circle cx="76" cy="57" r="5.5" fill="#fffaf1" stroke="#e9dfcb" strokeWidth="1" />
          <circle cx="76" cy="51.5" r="4" fill="#c8343f" />
          <path d="M76 47.5 l-2 -3 m2 3 l2 -3" stroke="#3f7a32" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="74.8" cy="50.5" r="1" fill="#fff" opacity=".6" />
        </>
      );
    }

    case 'galleta': {
      const chip = (x: number, y: number, r = 0) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="3" ry="2.4" fill="#4a2a1b" transform={`rotate(${r} ${x} ${y})`} />;
      return (
        <>
          <Sombra y={105} rx={36} />
          <circle cx="71" cy="68" r="22" fill={ajustar(t, -0.08)} stroke={ajustar(t, -0.3)} strokeWidth="1.3" />
          {[chip(76, 58, 20), chip(85, 70), chip(66, 55, -15)]}
          <circle cx="50" cy="80" r="25" fill={t} stroke={ajustar(t, -0.3)} strokeWidth="1.5" />
          {[chip(41, 71, 15), chip(56, 68, -20), chip(48, 86), chip(62, 83, 30), chip(36, 84, -10), chip(53, 96, 10)]}
          {[
            [45, 78],
            [58, 76],
            [40, 93],
            [64, 92],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="1" fill={ajustar(t, -0.18)} />
          ))}
          <circle cx="86" cy="98" r="1.6" fill={t} />
          <circle cx="91" cy="95" r="1.1" fill={t} />
        </>
      );
    }

    case 'muffin':
      return (
        <>
          <Sombra y={105} rx={30} />
          <path d="M33 70 h54 l-7 32 h-40 z" fill={VERDE} />
          {[39, 45, 51, 57, 63, 69, 75, 81].map((x) => (
            <line key={x} x1={x} y1={71} x2={x + (60 - x) * 0.13} y2={101} stroke="#fff" strokeOpacity=".2" strokeWidth="1.6" />
          ))}
          <path d="M27 74 c-6 -16 4 -38 33 -38 c29 0 39 22 33 38 c-10 4 -56 4 -66 0 z" fill={url('dorado')} stroke={ajustar(t, -0.3)} strokeWidth="1.2" />
          {[
            [46, 56, 4],
            [62, 50, 4.5],
            [75, 60, 4],
            [56, 64, 3.5],
            [39, 68, 3],
            [82, 70, 3],
          ].map(([x, y, r]) => (
            <g key={`${x}${y}`}>
              <circle cx={x} cy={y} r={r} fill="#3d3f7a" />
              <circle cx={x - 1.2} cy={y - 1.2} r={r / 3} fill="#fff" opacity=".45" />
            </g>
          ))}
          <ellipse cx="50" cy="46" rx="9" ry="4" fill="#fff" opacity=".25" transform="rotate(-15 50 46)" />
        </>
      );

    case 'sanduche':
      return (
        <>
          <Sombra y={104} rx={40} />
          <rect x="22" y="84" width="76" height="13" rx="6" fill="#f3d9a4" stroke="#c48a45" strokeWidth="2.5" />
          <rect x="20" y="78" width="80" height="7" rx="3.5" fill={t} />
          <path d="M22 72 h76 v5 l-9 8 l-8 -8 h-28 l-7 7 l-7 -7 h-17 z" fill="#f4c542" />
          <rect x="24" y="67" width="72" height="6" rx="3" fill="#e0503f" />
          <path d="M19 67 q5 -6 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 v4 h-80 z" fill="#7cb342" />
          <rect x="22" y="45" width="76" height="18" rx="8" fill={url('pan')} stroke="#c48a45" strokeWidth="2.5" />
          <path d="M32 50 h30" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".5" />
          <line x1="60" y1="26" x2="60" y2="50" stroke="#d9c49b" strokeWidth="2" />
          <path d="M60 26 l13 4.5 l-13 4.5 z" fill={VERDE} />
        </>
      );

    case 'empanada': {
      const bultos: ReactNode[] = [];
      for (let a = 188; a <= 352; a += 14) {
        const rad = (a * Math.PI) / 180;
        bultos.push(<circle key={a} cx={60 + 40 * Math.cos(rad)} cy={86 + 40 * Math.sin(rad)} r="5.2" fill={ajustar(t, -0.08)} stroke={ajustar(t, -0.32)} strokeWidth="1.1" />);
      }
      return (
        <>
          <Sombra y={104} rx={44} />
          <ellipse cx="60" cy="93" rx="50" ry="10" fill="#fff" stroke={BORDE} strokeWidth="1.5" />
          <ellipse cx="60" cy="91.5" rx="32" ry="5" fill="#f2ede1" />
          {bultos}
          <path d="M20 86 a40 40 0 0 1 80 0 z" fill={url('dorado')} />
          <path d="M20 86 h80" stroke={ajustar(t, -0.3)} strokeWidth="1.5" />
          <ellipse cx="50" cy="62" rx="14" ry="6" fill="#fff" opacity=".22" transform="rotate(-18 50 62)" />
          {[
            [46, 70],
            [58, 60],
            [70, 72],
            [78, 64],
            [62, 78],
            [40, 79],
            [84, 78],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="1.1" fill="#fff" opacity=".85" />
          ))}
        </>
      );
    }

    case 'pan':
      return (
        <>
          <Sombra y={104} rx={42} />
          <ellipse cx="60" cy="94" rx="47" ry="10" fill="#fff" stroke={BORDE} strokeWidth="1.5" />
          {[
            [60, 63],
            [41, 80],
            [79, 80],
          ].map(([x, y]) => (
            <g key={`${x}${y}`}>
              <circle cx={x} cy={y} r="17.5" fill={url('panr')} stroke={ajustar(t, -0.3)} strokeWidth="1.2" />
              <ellipse cx={x - 5} cy={y - 7} rx="6" ry="3.5" fill="#fff" opacity=".3" transform={`rotate(-25 ${x - 5} ${y - 7})`} />
              <circle cx={x + 4} cy={y + 2} r="1.2" fill={ajustar(t, -0.25)} />
              <circle cx={x - 3} cy={y + 6} r="1" fill={ajustar(t, -0.25)} />
            </g>
          ))}
        </>
      );

    case 'granos':
    default: {
      const grano = (x: number, y: number, rot: number, k: number) => (
        <g transform={`rotate(${rot} ${x} ${y})`} key={`${x}${y}`}>
          <ellipse cx={x} cy={y} rx="14" ry="19" fill={ajustar(t, k)} />
          <path d={`M${x} ${y - 17} q-7 17 0 34`} stroke={ajustar(t, 0.35)} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <ellipse cx={x - 6} cy={y - 7} rx="3" ry="6" fill="#fff" opacity=".18" />
        </g>
      );
      return (
        <>
          <Sombra y={106} rx={36} />
          {grano(74, 56, 28, 0.08)}
          {grano(44, 64, -32, 0)}
          {grano(68, 86, -72, -0.12)}
        </>
      );
    }
  }
}

function degradados(arte: Arte, t: string, id: string): ReactNode {
  const g = (n: string) => `${id}-${n}`;
  const comunes = (
    <linearGradient id={g('taza')} x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset=".6" stopColor="#fbf9f4" />
      <stop offset="1" stopColor="#e7e0cf" />
    </linearGradient>
  );
  let liq: ReactNode = null;
  let clip: ReactNode = null;
  switch (arte) {
    case 'latte':
      liq = (
        <linearGradient id={g('liq')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fbf6ec" />
          <stop offset=".14" stopColor="#f2e6d1" />
          <stop offset=".24" stopColor={ajustar(t, 0.15)} />
          <stop offset=".48" stopColor={t} />
          <stop offset=".68" stopColor={ajustar(t, 0.5)} />
          <stop offset="1" stopColor="#eadcc4" />
        </linearGradient>
      );
      clip = <path d="M38 24 h44 l-4.5 74 a8 8 0 0 1 -8 7.5 h-19 a8 8 0 0 1 -8 -7.5 z" />;
      break;
    case 'mocaccino':
      liq = (
        <linearGradient id={g('liq')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={ajustar(t, 0.6)} />
          <stop offset=".25" stopColor={ajustar(t, 0.25)} />
          <stop offset=".55" stopColor={t} />
          <stop offset=".8" stopColor={ajustar(t, -0.25)} />
          <stop offset="1" stopColor={ajustar(t, -0.4)} />
        </linearGradient>
      );
      clip = <path d="M38 24 h44 l-4.5 74 a8 8 0 0 1 -8 7.5 h-19 a8 8 0 0 1 -8 -7.5 z" />;
      break;
    case 'frio':
    case 'jugo':
      liq = (
        <linearGradient id={g('liq')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={ajustar(t, arte === 'jugo' ? 0.25 : 0.55)} />
          <stop offset=".3" stopColor={ajustar(t, 0.2)} />
          <stop offset=".65" stopColor={t} />
          <stop offset="1" stopColor={ajustar(t, -0.2)} />
        </linearGradient>
      );
      clip = <path d="M36 20 h48 l-5 78 a8 8 0 0 1 -8 7.5 h-22 a8 8 0 0 1 -8 -7.5 z" />;
      break;
    case 'frappe':
    case 'te':
    case 'infusion':
      liq = (
        <linearGradient id={g('liq')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={ajustar(t, 0.3)} />
          <stop offset="1" stopColor={ajustar(t, -0.12)} />
        </linearGradient>
      );
      break;
    case 'croissant':
    case 'muffin':
    case 'empanada':
      liq = (
        <linearGradient id={g('dorado')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={ajustar(t, 0.22)} />
          <stop offset="1" stopColor={ajustar(t, -0.22)} />
        </linearGradient>
      );
      break;
    case 'sanduche':
      liq = (
        <linearGradient id={g('pan')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f8e4b8" />
          <stop offset="1" stopColor="#e6bb79" />
        </linearGradient>
      );
      break;
    case 'pan':
      liq = (
        <radialGradient id={g('panr')} cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor={ajustar(t, 0.4)} />
          <stop offset="1" stopColor={ajustar(t, -0.18)} />
        </radialGradient>
      );
      break;
  }
  return (
    <defs>
      {comunes}
      {liq}
      {clip && <clipPath id={g('clip')}>{clip}</clipPath>}
    </defs>
  );
}

/* ───────── Conversión a imagen ───────── */

function nombreAtributo(k: string): string {
  return k === 'viewBox' ? k : k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
}

function escapar(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Convierte los elementos del dibujo en texto SVG (sin montarlos en pantalla) */
function aTexto(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return escapar(String(n));
  if (Array.isArray(n)) return n.map(aTexto).join('');
  const { type, props } = n as ReactElement<Record<string, unknown>>;
  if (typeof type === 'function') return aTexto((type as (p: unknown) => ReactNode)(props));
  if (typeof type !== 'string') return aTexto(props.children as ReactNode);
  let atributos = '';
  for (const [k, v] of Object.entries(props)) {
    if (k === 'children' || v === undefined || v === null || v === false) continue;
    atributos += ` ${nombreAtributo(k)}="${escapar(String(v))}"`;
  }
  return `<${type}${atributos}>${aTexto(props.children as ReactNode)}</${type}>`;
}

const cache = new Map<string, string>();

export function urlIlustracion(arte: Arte, tono?: string): string {
  const t = tono || TONO_DEFECTO[arte] || '#6b3f26';
  const clave = arte + t;
  let url = cache.get(clave);
  if (!url) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${aTexto(degradados(arte, t, 'i'))}${aTexto(dibujar(arte, t, 'i'))}</svg>`;
    url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    cache.set(clave, url);
  }
  return url;
}

export const Ilustracion = memo(function Ilustracion({ arte, tono, className }: { arte: Arte; tono?: string; className?: string }) {
  return <img src={urlIlustracion(arte, tono)} alt="" className={className ? `ilus ${className}` : 'ilus'} draggable={false} decoding="async" />;
});

/** Foto del producto si existe; si no, su ilustración */
export const ImagenProducto = memo(function ImagenProducto({ foto, arte, tono, nombre, className }: { foto?: string; arte: Arte; tono?: string; nombre: string; className?: string }) {
  if (foto) return <img src={foto} alt={nombre} className={className} draggable={false} decoding="async" />;
  return <Ilustracion arte={arte} tono={tono} className={className} />;
});
