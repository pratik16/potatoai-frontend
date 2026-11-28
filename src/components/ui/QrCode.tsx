import { useMemo } from 'react';
import { encode } from 'uqr';

interface QrCodeProps {
  /** What the code encodes. Drawn here, in the browser: it is never sent anywhere. */
  value:     string;
  /** Accessible name, e.g. "QR code for your authenticator app". */
  label:     string;
  /** Rendered size in CSS pixels. */
  size?:     number;
  className?: string;
}

/**
 * A QR code drawn as one SVG path from a locally computed module matrix (uqr, no
 * network). Always dark-on-white with a quiet zone, whatever the theme, because
 * phone cameras read inverted or low-contrast codes badly.
 */
export function QrCode({ value, label, size = 192, className }: QrCodeProps) {
  const { d, dim } = useMemo(() => {
    // `border` is the quiet zone in modules; the spec asks for 4, 2 scans fine on a white card.
    const { data, size: n } = encode(value, { ecc: 'M', border: 2 });
    let path = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (data[y][x]) path += `M${x} ${y}h1v1h-1z`;
      }
    }
    return { d: path, dim: n };
  }, [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${dim} ${dim}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      data-testid="qr-code"
    >
      <rect width={dim} height={dim} fill="#ffffff" />
      <path d={d} fill="#111111" />
    </svg>
  );
}
