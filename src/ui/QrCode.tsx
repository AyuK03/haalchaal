import QRCode from 'qrcode';
import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { palette } from './tokens';

/** A scannable QR code, drawn as one SVG path (dark ink on paper, with the standard quiet zone). */
export function QrCode({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const { d, cells } = useMemo(() => {
    const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const n = modules.size;
    let path = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (modules.get(x, y)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { d: path, cells: n + 8 };
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${cells} ${cells}`} accessibilityLabel={label} accessibilityRole="image">
      <Rect width={cells} height={cells} fill={palette.white} />
      <Path d={d} fill={palette.ink} />
    </Svg>
  );
}
