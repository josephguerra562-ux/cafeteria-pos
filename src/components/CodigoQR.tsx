import { useMemo } from 'react';
import { encode } from 'uqr';

/** Código QR dibujado en la pantalla (para escanearlo con la cámara de una tablet o celular) */
export function CodigoQR({ texto, tamano = 168, onClick }: { texto: string; tamano?: number; onClick?: () => void }) {
  const { lado, trazo } = useMemo(() => {
    const qr = encode(texto, { ecc: 'M', border: 2 });
    let d = '';
    qr.data.forEach((fila, y) =>
      fila.forEach((oscuro, x) => {
        if (oscuro) d += `M${x} ${y}h1v1h-1z`;
      }),
    );
    return { lado: qr.size, trazo: d };
  }, [texto]);
  return (
    <svg
      className={`qr${onClick ? ' qr-tocable' : ''}`}
      viewBox={`0 0 ${lado} ${lado}`}
      width={tamano}
      height={tamano}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`Código QR de ${texto}`}
      onClick={onClick}
    >
      <rect width={lado} height={lado} fill="#ffffff" />
      <path d={trazo} fill="#10251a" />
    </svg>
  );
}
