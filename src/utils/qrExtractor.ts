import jsQR from 'jsqr';
import {
  DEFAULT_QR_STYLE,
  renderQRToPngDataUrl,
  renderQRToSvgString,
} from './qrRenderer';

export interface QRExtractionResult {
  found: boolean;
  decodedText: string;
  croppedCorePng: string;
  vectorPng: string;
  vectorSvg: string;
  width: number;
  height: number;
  cropBox: { x: number; y: number; size: number };
}

interface Point {
  x: number;
  y: number;
}

/**
 * Solves an 8x8 linear system Ax = b using Gaussian elimination with partial pivoting
 * to compute the 3x3 projective homography matrix mapping dst (square) -> src (tilted QR).
 */
function computeHomography(src: Point[], dst: Point[]): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = dst[i].x;
    const sy = dst[i].y;
    const dx = src[i].x;
    const dy = src[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) {
        maxRow = row;
      }
    }
    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-10) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / pivot;
      for (let k = col; k < n; k++) {
        A[row][k] -= factor * A[col][k];
      }
      b[row] -= factor * b[col];
    }
  }

  const h = new Array<number>(9).fill(0);
  h[8] = 1;
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let k = row + 1; k < n; k++) {
      sum -= A[row][k] * h[k];
    }
    h[row] = Math.abs(A[row][row]) > 1e-10 ? sum / A[row][row] : 0;
  }
  return h;
}

/**
 * Warps a quadrilateral QR region from srcData into a crisp square canvas with 10% Quiet Zone.
 */
function warpPerspectiveQR(
  srcData: ImageData,
  corners: [Point, Point, Point, Point],
  outSize = 1024,
  quietZoneRatio = 0.1
): string {
  const margin = Math.round(outSize * quietZoneRatio);
  const inner = outSize - margin * 2;

  const dstCorners: Point[] = [
    { x: 0, y: 0 },
    { x: inner, y: 0 },
    { x: inner, y: inner },
    { x: 0, y: inner },
  ];

  const H = computeHomography(corners, dstCorners);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outSize;
  outCanvas.height = outSize;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return '';

  outCtx.fillStyle = '#FFFFFF';
  outCtx.fillRect(0, 0, outSize, outSize);

  const dstImg = outCtx.getImageData(margin, margin, inner, inner);
  const dstBuf = dstImg.data;
  const srcBuf = srcData.data;
  const sw = srcData.width;
  const sh = srcData.height;

  for (let y = 0; y < inner; y++) {
    for (let x = 0; x < inner; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      if (Math.abs(denom) < 1e-8) continue;
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(sw - 1, Math.max(0, x0 + 1));
      const y1 = Math.min(sh - 1, Math.max(0, y0 + 1));
      const cx0 = Math.min(sw - 1, Math.max(0, x0));
      const cy0 = Math.min(sh - 1, Math.max(0, y0));

      const fx = Math.max(0, Math.min(1, sx - x0));
      const fy = Math.max(0, Math.min(1, sy - y0));

      const idx00 = (cy0 * sw + cx0) * 4;
      const idx10 = (cy0 * sw + x1) * 4;
      const idx01 = (y1 * sw + cx0) * 4;
      const idx11 = (y1 * sw + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const outIdx = (y * inner + x) * 4;
      dstBuf[outIdx] =
        srcBuf[idx00] * w00 + srcBuf[idx10] * w10 + srcBuf[idx01] * w01 + srcBuf[idx11] * w11;
      dstBuf[outIdx + 1] =
        srcBuf[idx00 + 1] * w00 +
        srcBuf[idx10 + 1] * w10 +
        srcBuf[idx01 + 1] * w01 +
        srcBuf[idx11 + 1] * w11;
      dstBuf[outIdx + 2] =
        srcBuf[idx00 + 2] * w00 +
        srcBuf[idx10 + 2] * w10 +
        srcBuf[idx01 + 2] * w01 +
        srcBuf[idx11 + 2] * w11;
      dstBuf[outIdx + 3] = 255;
    }
  }

  outCtx.putImageData(dstImg, margin, margin);
  return outCanvas.toDataURL('image/png');
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export interface RobustQRDecodeResult {
  data: string;
  corners: [Point, Point, Point, Point];
}

function makeCanvasFromRegion(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; imgData: ImageData } {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  return { canvas, ctx, imgData };
}

function binarizeImageData(src: ImageData): ImageData {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const d = out.data;
  let sum = 0;
  const totalPixels = src.width * src.height;
  for (let i = 0; i < d.length; i += 4) {
    sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }
  const threshold = Math.min(200, Math.max(85, sum / totalPixels));
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = lum < threshold ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  return out;
}

function mapCornersToOriginal(
  loc: {
    topLeftCorner: Point;
    topRightCorner: Point;
    bottomRightCorner: Point;
    bottomLeftCorner: Point;
  },
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  cw: number,
  ch: number
): [Point, Point, Point, Point] {
  const mapPt = (p: Point): Point => ({
    x: sx + (p.x / cw) * sw,
    y: sy + (p.y / ch) * sh,
  });
  return [
    mapPt(loc.topLeftCorner),
    mapPt(loc.topRightCorner),
    mapPt(loc.bottomRightCorner),
    mapPt(loc.bottomLeftCorner),
  ];
}

/**
 * Multi-pass QR decoder for decorative / "SCAN ME" / high-res / low-contrast images:
 * Pass 1: Original image (attemptBoth)
 * Pass 2: Downscaled to 800px & 500px width
 * Pass 3: Top 80%-height square & Center 75% square (strips "SCAN ME" banners)
 * Pass 4: Grayscale high-contrast binarization on 800px & center crop
 */
export function decodeQRRobust(img: HTMLImageElement): RobustQRDecodeResult | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) return null;

  // Pass 1: Direct scan on original image
  {
    const { imgData } = makeCanvasFromRegion(img, 0, 0, w, h, w, h);
    const found = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
    if (found?.data) {
      return {
        data: found.data,
        corners: mapCornersToOriginal(found.location, 0, 0, w, h, w, h),
      };
    }
  }

  // Pass 2: Downscale to standard 800px and 500px widths
  for (const targetW of [800, 500]) {
    if (w > targetW * 1.05 || w < targetW * 0.8) {
      const targetH = Math.max(1, Math.round((h * targetW) / w));
      const { imgData } = makeCanvasFromRegion(img, 0, 0, w, h, targetW, targetH);
      const found = jsQR(imgData.data, targetW, targetH, {
        inversionAttempts: 'attemptBoth',
      });
      if (found?.data) {
        return {
          data: found.data,
          corners: mapCornersToOriginal(found.location, 0, 0, w, h, targetW, targetH),
        };
      }
    }
  }

  // Pass 3: Top 80%-height square & Center 75% square (strip "SCAN ME" & borders)
  const topSide = Math.min(w, Math.round(h * 0.8));
  const topSx = Math.max(0, Math.round((w - topSide) / 2));
  const centerSide = Math.round(Math.min(w, h) * 0.75);
  const centerSx = Math.max(0, Math.round((w - centerSide) / 2));
  const centerSy = Math.max(0, Math.round((h - centerSide) / 2));

  const regions = [
    { sx: topSx, sy: 0, sw: topSide, sh: topSide },
    { sx: centerSx, sy: centerSy, sw: centerSide, sh: centerSide },
  ];

  for (const reg of regions) {
    const outSide = Math.min(800, reg.sw);
    const { imgData } = makeCanvasFromRegion(
      img,
      reg.sx,
      reg.sy,
      reg.sw,
      reg.sh,
      outSide,
      outSide
    );
    const found = jsQR(imgData.data, outSide, outSide, {
      inversionAttempts: 'attemptBoth',
    });
    if (found?.data) {
      return {
        data: found.data,
        corners: mapCornersToOriginal(
          found.location,
          reg.sx,
          reg.sy,
          reg.sw,
          reg.sh,
          outSide,
          outSide
        ),
      };
    }
  }

  // Pass 4: High-contrast grayscale binarization
  const bin800W = Math.min(800, w);
  const bin800H = Math.max(1, Math.round((h * bin800W) / w));
  {
    const { imgData } = makeCanvasFromRegion(img, 0, 0, w, h, bin800W, bin800H);
    const bin = binarizeImageData(imgData);
    const found = jsQR(bin.data, bin800W, bin800H, {
      inversionAttempts: 'attemptBoth',
    });
    if (found?.data) {
      return {
        data: found.data,
        corners: mapCornersToOriginal(found.location, 0, 0, w, h, bin800W, bin800H),
      };
    }
  }

  {
    const outSide = Math.min(640, centerSide);
    const { imgData } = makeCanvasFromRegion(
      img,
      centerSx,
      centerSy,
      centerSide,
      centerSide,
      outSide,
      outSide
    );
    const bin = binarizeImageData(imgData);
    const found = jsQR(bin.data, outSide, outSide, {
      inversionAttempts: 'attemptBoth',
    });
    if (found?.data) {
      return {
        data: found.data,
        corners: mapCornersToOriginal(
          found.location,
          centerSx,
          centerSy,
          centerSide,
          centerSide,
          outSide,
          outSide
        ),
      };
    }
  }

  return null;
}

/**
 * Automatically detects QR 4 corners using multi-pass decodeQRRobust, deskews via
 * perspective transform, crops to ~7% Quiet Zone, and re-renders a crisp 1024px Vector PNG & SVG.
 */
export async function extractQRCoreFromDataUrl(
  dataUrl: string
): Promise<QRExtractionResult> {
  const img = await loadImageElement(dataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const { imgData } = makeCanvasFromRegion(img, 0, 0, w, h, w, h);
  const decoded = decodeQRRobust(img);

  if (decoded) {
    const [tl, tr, br, bl] = decoded.corners;
    const croppedCorePng = warpPerspectiveQR(imgData, [tl, tr, br, bl], 1024, 0.07);

    const crispStyle = {
      ...DEFAULT_QR_STYLE,
      fgColor: '#000000',
      bgColor: '#FFFFFF',
      dotStyle: 'square' as const,
      errorCorrection: 'M' as const,
    };
    const vectorPng = await renderQRToPngDataUrl(decoded.data, crispStyle, 1024);
    const vectorSvg = renderQRToSvgString(decoded.data, crispStyle, 1024);

    const minX = Math.max(0, Math.min(tl.x, tr.x, br.x, bl.x));
    const maxX = Math.min(w, Math.max(tl.x, tr.x, br.x, bl.x));
    const minY = Math.max(0, Math.min(tl.y, tr.y, br.y, bl.y));
    const maxY = Math.min(h, Math.max(tl.y, tr.y, br.y, bl.y));
    const rawSide = Math.max(maxX - minX, maxY - minY);
    // Add ~7% Quiet Zone padding around detected corners
    const paddedSide = Math.min(Math.min(w, h), rawSide * 1.14);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const boxX = Math.max(0, Math.min(w - paddedSide, cx - paddedSide / 2));
    const boxY = Math.max(0, Math.min(h - paddedSide, cy - paddedSide / 2));

    return {
      found: true,
      decodedText: decoded.data,
      croppedCorePng,
      vectorPng,
      vectorSvg,
      width: w,
      height: h,
      cropBox: {
        x: boxX / w,
        y: boxY / h,
        size: Math.min(1, Math.max(0.1, paddedSide / Math.min(w, h))),
      },
    };
  }

  return {
    found: false,
    decodedText: '',
    croppedCorePng: '',
    vectorPng: '',
    vectorSvg: '',
    width: w,
    height: h,
    cropBox: { x: 0.15, y: 0.15, size: 0.7 },
  };
}

export interface MultiQRItem {
  id: string;
  raw: string;
  croppedCorePng: string;
}

/**
 * Iteratively scans an image for multiple QR codes by masking each detected QR
 * region with white on an offscreen canvas and continuing until no more are found.
 */
export async function scanMultipleQRsFromDataUrl(
  dataUrl: string,
  maxCodes = 12
): Promise<MultiQRItem[]> {
  const img = await loadImageElement(dataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0);

  const results: MultiQRItem[] = [];
  const seenCoords: { cx: number; cy: number; raw: string }[] = [];

  for (let i = 0; i < maxCodes; i++) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const found = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
    if (!found || !found.data) break;

    const tl = found.location.topLeftCorner;
    const tr = found.location.topRightCorner;
    const br = found.location.bottomRightCorner;
    const bl = found.location.bottomLeftCorner;

    const cx = (tl.x + tr.x + br.x + bl.x) / 4;
    const cy = (tl.y + tr.y + br.y + bl.y) / 4;

    const isDup = seenCoords.some(
      (s) => s.raw === found.data && Math.hypot(s.cx - cx, s.cy - cy) < 20
    );
    if (!isDup) {
      seenCoords.push({ cx, cy, raw: found.data });
      const croppedCorePng = warpPerspectiveQR(imgData, [tl, tr, br, bl], 512, 0.1);
      results.push({
        id: `mqr_${Date.now()}_${i}`,
        raw: found.data,
        croppedCorePng,
      });
    }

    // Mask out detected QR polygon (+ small padding) so jsQR can find the next QR
    const minX = Math.max(0, Math.min(tl.x, tr.x, br.x, bl.x) - 8);
    const maxX = Math.min(w, Math.max(tl.x, tr.x, br.x, bl.x) + 8);
    const minY = Math.max(0, Math.min(tl.y, tr.y, br.y, bl.y) - 8);
    const maxY = Math.min(h, Math.max(tl.y, tr.y, br.y, bl.y) + 8);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  }

  return results;
}
