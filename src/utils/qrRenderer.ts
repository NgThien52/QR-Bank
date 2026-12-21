import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import type { BarcodeFormat, QRStyleOptions } from '../types';

export const DEFAULT_QR_STYLE: QRStyleOptions = {
  fgColor: '#0A0A0D',
  bgColor: '#FFFFFF',
  dotStyle: 'square',
  errorCorrection: 'M',
};

function isFinderModule(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fill();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

/**
 * Renders a crisp high-resolution QR Code onto a PNG data URL (default 1024x1024).
 */
export async function renderQRToPngDataUrl(
  text: string,
  style: QRStyleOptions = DEFAULT_QR_STYLE,
  size = 1024,
  caption?: string
): Promise<string> {
  if (!text) throw new Error('Nội dung mã QR đang trống.');

  const ecLevel = style.logoDataUrl ? 'H' : style.errorCorrection;
  const qr = QRCode.create(text, { errorCorrectionLevel: ecLevel });
  const count = qr.modules.size;
  const quietZone = 4;
  const totalModules = count + quietZone * 2;
  const moduleSize = size / totalModules;

  const captionText = (caption || '').trim();
  const captionHeight = captionText ? Math.round(size * 0.11) : 0;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size + captionHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể khởi tạo Canvas 2D.');

  // Background
  ctx.fillStyle = style.bgColor || '#FFFFFF';
  ctx.fillRect(0, 0, size, size + captionHeight);

  // Modules
  ctx.fillStyle = style.fgColor || '#0A0A0D';

  const centerClearRadius = style.logoDataUrl ? Math.floor(count * 0.14) : 0;
  const centerIdx = count / 2;

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!qr.modules.get(r, c)) continue;

      // Clear center zone for logo
      if (
        centerClearRadius > 0 &&
        Math.abs(r + 0.5 - centerIdx) < centerClearRadius &&
        Math.abs(c + 0.5 - centerIdx) < centerClearRadius
      ) {
        continue;
      }

      const x = (c + quietZone) * moduleSize;
      const y = (r + quietZone) * moduleSize;
      const isFinder = isFinderModule(r, c, count);

      if (style.dotStyle === 'dots' && !isFinder) {
        ctx.beginPath();
        ctx.arc(
          x + moduleSize / 2,
          y + moduleSize / 2,
          moduleSize * 0.44,
          0,
          Math.PI * 2
        );
        ctx.fill();
      } else if (style.dotStyle === 'rounded') {
        const pad = isFinder ? 0 : moduleSize * 0.05;
        drawRoundedRect(
          ctx,
          x + pad,
          y + pad,
          moduleSize - pad * 2 + 0.25,
          moduleSize - pad * 2 + 0.25,
          moduleSize * (isFinder ? 0.22 : 0.36)
        );
      } else {
        ctx.fillRect(x, y, moduleSize + 0.35, moduleSize + 0.35);
      }
    }
  }

  // Center logo
  if (style.logoDataUrl) {
    try {
      const img = await loadImage(style.logoDataUrl);
      const logoBox = size * 0.22;
      const logoPad = size * 0.022;
      const boxX = (size - logoBox) / 2;
      const boxY = (size - logoBox) / 2;

      ctx.fillStyle = style.bgColor || '#FFFFFF';
      drawRoundedRect(
        ctx,
        boxX - logoPad,
        boxY - logoPad,
        logoBox + logoPad * 2,
        logoBox + logoPad * 2,
        size * 0.03
      );

      ctx.save();
      const clipRadius = size * 0.022;
      ctx.beginPath();
      ctx.moveTo(boxX + clipRadius, boxY);
      ctx.arcTo(boxX + logoBox, boxY, boxX + logoBox, boxY + logoBox, clipRadius);
      ctx.arcTo(boxX + logoBox, boxY + logoBox, boxX, boxY + logoBox, clipRadius);
      ctx.arcTo(boxX, boxY + logoBox, boxX, boxY, clipRadius);
      ctx.arcTo(boxX, boxY, boxX + logoBox, boxY, clipRadius);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, boxX, boxY, logoBox, logoBox);
      ctx.restore();
    } catch {
      // Ignore logo decode failure and return QR without logo
    }
  }

  // Optional bottom caption for product/warranty stickers
  if (captionText && captionHeight > 0) {
    ctx.fillStyle = style.fgColor || '#0F172A';
    ctx.font = `700 ${Math.round(size * 0.04)}px Inter, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(captionText.slice(0, 44), size / 2, size + captionHeight * 0.38, size * 0.9);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Renders a scalable Vector SVG string for the QR Code.
 */
export function renderQRToSvgString(
  text: string,
  style: QRStyleOptions = DEFAULT_QR_STYLE,
  size = 1024,
  caption?: string
): string {
  if (!text) throw new Error('Nội dung mã QR đang trống.');

  const ecLevel = style.logoDataUrl ? 'H' : style.errorCorrection;
  const qr = QRCode.create(text, { errorCorrectionLevel: ecLevel });
  const count = qr.modules.size;
  const quietZone = 4;
  const totalModules = count + quietZone * 2;
  const moduleSize = size / totalModules;

  const captionText = (caption || '').trim();
  const captionHeight = captionText ? Math.round(size * 0.11) : 0;

  const centerClearRadius = style.logoDataUrl ? Math.floor(count * 0.14) : 0;
  const centerIdx = count / 2;

  const shapes: string[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!qr.modules.get(r, c)) continue;
      if (
        centerClearRadius > 0 &&
        Math.abs(r + 0.5 - centerIdx) < centerClearRadius &&
        Math.abs(c + 0.5 - centerIdx) < centerClearRadius
      ) {
        continue;
      }

      const x = ((c + quietZone) * moduleSize).toFixed(2);
      const y = ((r + quietZone) * moduleSize).toFixed(2);
      const isFinder = isFinderModule(r, c, count);

      if (style.dotStyle === 'dots' && !isFinder) {
        const cx = ((c + quietZone + 0.5) * moduleSize).toFixed(2);
        const cy = ((r + quietZone + 0.5) * moduleSize).toFixed(2);
        const rad = (moduleSize * 0.44).toFixed(2);
        shapes.push(`<circle cx="${cx}" cy="${cy}" r="${rad}" />`);
      } else if (style.dotStyle === 'rounded') {
        const rx = (moduleSize * (isFinder ? 0.22 : 0.36)).toFixed(2);
        const s = moduleSize.toFixed(2);
        shapes.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${rx}" ry="${rx}" />`);
      } else {
        const s = (moduleSize + 0.2).toFixed(2);
        shapes.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" />`);
      }
    }
  }

  let logoSvg = '';
  if (style.logoDataUrl) {
    const logoBox = size * 0.22;
    const logoPad = size * 0.022;
    const boxX = (size - logoBox) / 2;
    const boxY = (size - logoBox) / 2;
    logoSvg = `
      <rect x="${(boxX - logoPad).toFixed(1)}" y="${(boxY - logoPad).toFixed(1)}" width="${(logoBox + logoPad * 2).toFixed(1)}" height="${(logoBox + logoPad * 2).toFixed(1)}" rx="${(size * 0.03).toFixed(1)}" fill="${style.bgColor || '#FFFFFF'}" />
      <image href="${style.logoDataUrl}" x="${boxX.toFixed(1)}" y="${boxY.toFixed(1)}" width="${logoBox.toFixed(1)}" height="${logoBox.toFixed(1)}" preserveAspectRatio="xMidYMid slice" />
    `;
  }

  const escXml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const captionSvg =
    captionText && captionHeight > 0
      ? `<text x="${size / 2}" y="${(size + captionHeight * 0.42).toFixed(
          1
        )}" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-weight="700" font-size="${Math.round(
          size * 0.04
        )}" fill="${style.fgColor || '#0F172A'}">${escXml(captionText.slice(0, 44))}</text>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size + captionHeight}" width="${size}" height="${size + captionHeight}">
  <rect width="100%" height="100%" fill="${style.bgColor || '#FFFFFF'}" />
  <g fill="${style.fgColor || '#0A0A0D'}">
    ${shapes.join('\n    ')}
  </g>
  ${logoSvg}
  ${captionSvg}
</svg>`;
}

/**
 * Renders a 1D Barcode (CODE128, EAN13, UPC) to PNG data URL and SVG string.
 */
export function renderBarcodeOutputs(
  value: string,
  format: BarcodeFormat,
  fgColor = '#0A0A0D',
  bgColor = '#FFFFFF',
  caption?: string
): { pngDataUrl: string; svgString: string } {
  const clean = value.trim();
  if (!clean) throw new Error('Vui lòng nhập giá trị mã vạch.');

  // Canvas PNG
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, clean, {
    format,
    lineColor: fgColor,
    background: bgColor,
    width: 4,
    height: 180,
    displayValue: true,
    fontSize: 32,
    margin: 28,
    fontOptions: 'bold',
  });

  let pngDataUrl = canvas.toDataURL('image/png');
  const captionText = (caption || '').trim();
  if (captionText) {
    const out = document.createElement('canvas');
    const extraH = 54;
    out.width = canvas.width;
    out.height = canvas.height + extraH;
    const octx = out.getContext('2d');
    if (octx) {
      octx.fillStyle = bgColor;
      octx.fillRect(0, 0, out.width, out.height);
      octx.drawImage(canvas, 0, 0);
      octx.fillStyle = fgColor;
      octx.font = '700 28px Inter, -apple-system, sans-serif';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillText(captionText.slice(0, 48), out.width / 2, canvas.height + extraH * 0.35, out.width * 0.92);
      pngDataUrl = out.toDataURL('image/png');
    }
  }

  // Vector SVG
  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(svgEl, clean, {
    format,
    lineColor: fgColor,
    background: bgColor,
    width: 3,
    height: 140,
    displayValue: true,
    fontSize: 24,
    margin: 24,
    fontOptions: 'bold',
  });
  const svgString = new XMLSerializer().serializeToString(svgEl);

  return { pngDataUrl, svgString };
}
