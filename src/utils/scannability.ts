import jsQR from 'jsqr';
import { loadImageElement } from './qrExtractor';

export interface ScannabilityReport {
  status: 'good' | 'warning';
  contrastRatio: number;
  decodedOk: boolean;
  message: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(hexToRgb(fgHex));
  const l2 = relativeLuminance(hexToRgb(bgHex));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Verifies contrast ratio and runs jsQR on the rendered QR preview image
 * to ensure real-world camera scannability.
 */
export async function checkQRScannability(
  pngDataUrl: string,
  fgColor: string,
  bgColor = '#FFFFFF'
): Promise<ScannabilityReport> {
  const contrastRatio = computeContrastRatio(fgColor, bgColor);

  let decodedOk = false;
  try {
    const img = await loadImageElement(pngDataUrl);
    const size = 384;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size);
      const found = jsQR(data.data, size, size, { inversionAttempts: 'attemptBoth' });
      decodedOk = Boolean(found?.data);
    }
  } catch {
    decodedOk = false;
  }

  if (contrastRatio >= 3.5 && decodedOk) {
    return {
      status: 'good',
      contrastRatio,
      decodedOk: true,
      message: `Sẵn sàng quét (Độ tương phản tốt • ${contrastRatio.toFixed(1)}:1)`,
    };
  }

  return {
    status: 'warning',
    contrastRatio,
    decodedOk,
    message:
      'Cảnh báo: Màu quá nhạt hoặc logo che lớn, camera có thể khó đọc',
  };
}
