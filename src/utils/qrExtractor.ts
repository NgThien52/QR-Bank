import jsQR from 'jsqr';
import { BrowserQRCodeReader } from '@zxing/browser';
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

export interface RobustQRDecodeResult {
  data: string;
  corners: [Point, Point, Point, Point];
}

interface BarcodeDetectorLike {
  detect: (
    source: HTMLImageElement | HTMLCanvasElement
  ) => Promise<
    {
      rawValue: string;
      cornerPoints?: Point[];
      boundingBox?: { x: number; y: number; width: number; height: number };
    }[]
  >;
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
 * Warps a quadrilateral QR region from srcData into a crisp square canvas with Quiet Zone.
 */
function warpPerspectiveQR(
  srcData: ImageData,
  corners: [Point, Point, Point, Point],
  outSize = 1024,
  quietZoneRatio = 0.06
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

function makePaddedRegionCanvas(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
  quietPad = 0
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; imgData: ImageData } {
  const canvas = document.createElement('canvas');
  canvas.width = targetW + quietPad * 2;
  canvas.height = targetH + quietPad * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, quietPad, quietPad, targetW, targetH);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { canvas, ctx, imgData };
}

function binarizeCanvas(canvas: HTMLCanvasElement, quietPad = 0): ImageData {
  const ctx = canvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = src.data;
  let sum = 0;
  let count = 0;
  for (let y = quietPad; y < canvas.height - quietPad; y++) {
    for (let x = quietPad; x < canvas.width - quietPad; x++) {
      const i = (y * canvas.width + x) * 4;
      sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      count++;
    }
  }
  const threshold = Math.min(205, Math.max(85, count > 0 ? sum / count : 128));
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = lum < threshold ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(src, 0, 0);
  return src;
}

function mapPtsToOriginal(
  pts: [Point, Point, Point, Point],
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
  quietPad: number,
  origW: number,
  origH: number
): [Point, Point, Point, Point] {
  const mapPt = (p: Point): Point => ({
    x: Math.max(0, Math.min(origW, sx + ((p.x - quietPad) / targetW) * sw)),
    y: Math.max(0, Math.min(origH, sy + ((p.y - quietPad) / targetH) * sh)),
  });
  return [mapPt(pts[0]), mapPt(pts[1]), mapPt(pts[2]), mapPt(pts[3])];
}

/**
 * Expands ZXing's 3 finder-pattern centers into the 4 outer corners of the QR matrix.
 */
function expandZXingPointsToCorners(
  rawPoints: { getX: () => number; getY: () => number }[],
  cw: number,
  ch: number
): [Point, Point, Point, Point] {
  if (rawPoints.length < 3) {
    return [
      { x: 0, y: 0 },
      { x: cw, y: 0 },
      { x: cw, y: ch },
      { x: 0, y: ch },
    ];
  }
  // Standard ZXing QR ResultPoints order: [bottomLeft, topLeft, topRight, (optional alignment)]
  const bl = { x: rawPoints[0].getX(), y: rawPoints[0].getY() };
  const tl = { x: rawPoints[1].getX(), y: rawPoints[1].getY() };
  const tr = { x: rawPoints[2].getX(), y: rawPoints[2].getY() };

  // Vectors along top edge (tl -> tr) and left edge (tl -> bl)
  const vx = tr.x - tl.x;
  const vy = tr.y - tl.y;
  const ux = bl.x - tl.x;
  const uy = bl.y - tl.y;

  // Finder center is 3.5 modules from outer edge; typical QR distance between centers is ~22 modules -> expand ~16%
  const expand = 0.16;
  const outTL = { x: tl.x - vx * expand - ux * expand, y: tl.y - vy * expand - uy * expand };
  const outTR = { x: tr.x + vx * expand - ux * expand, y: tr.y + vy * expand - uy * expand };
  const outBL = { x: bl.x - vx * expand + ux * expand, y: bl.y - vy * expand + uy * expand };
  const outBR = {
    x: outTR.x + (outBL.x - outTL.x),
    y: outTR.y + (outBL.y - outTL.y),
  };

  return [outTL, outTR, outBR, outBL];
}

let sharedZXingReader: BrowserQRCodeReader | null = null;
function getZXingReader(): BrowserQRCodeReader {
  if (!sharedZXingReader) {
    sharedZXingReader = new BrowserQRCodeReader();
  }
  return sharedZXingReader;
}

function tryDecodeCanvasWithZXingAndJsQR(
  canvas: HTMLCanvasElement,
  imgData: ImageData
): { data: string; corners: [Point, Point, Point, Point] } | null {
  // Try jsQR first on this region for pixel-exact 4 outer corners
  const qr = jsQR(imgData.data, canvas.width, canvas.height, {
    inversionAttempts: 'attemptBoth',
  });
  if (qr?.data) {
    return {
      data: qr.data,
      corners: [
        qr.location.topLeftCorner,
        qr.location.topRightCorner,
        qr.location.bottomRightCorner,
        qr.location.bottomLeftCorner,
      ],
    };
  }

  // Try ZXing BrowserQRCodeReader
  try {
    const reader = getZXingReader();
    const res = reader.decodeFromCanvas(canvas);
    const text = res?.getText();
    if (text) {
      const pts = res.getResultPoints() || [];
      return {
        data: text,
        corners: expandZXingPointsToCorners(pts, canvas.width, canvas.height),
      };
    }
  } catch {
    // Not found in this pass
  }
  return null;
}

/**
 * Universal 4-layer QR decoder:
 * Layer 1: Native window.BarcodeDetector({ formats: ['qr_code'] })
 * Layer 2: @zxing/browser BrowserQRCodeReader + jsQR on original & 800px canvas
 * Layer 3: Progressive inset crops (12%/16%/20% top/sides, 25%/32% bottom) + 20px Quiet Zone
 * Layer 4: Grayscale high-contrast binarization on Layer 3 crops
 */
export async function decodeQRUniversal(
  img: HTMLImageElement
): Promise<RobustQRDecodeResult | null> {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) return null;

  // LAYER 1: Native BarcodeDetector API (Chrome / Android WebView)
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const Ctor = (
        window as unknown as {
          BarcodeDetector: new (opts: { formats: string[] }) => BarcodeDetectorLike;
        }
      ).BarcodeDetector;
      const detector = new Ctor({ formats: ['qr_code'] });
      const detected = await detector.detect(img);
      if (detected && detected.length > 0 && detected[0].rawValue) {
        const first = detected[0];
        let corners: [Point, Point, Point, Point];
        if (first.cornerPoints && first.cornerPoints.length >= 4) {
          corners = [
            first.cornerPoints[0],
            first.cornerPoints[1],
            first.cornerPoints[2],
            first.cornerPoints[3],
          ];
        } else if (first.boundingBox) {
          const b = first.boundingBox;
          corners = [
            { x: b.x, y: b.y },
            { x: b.x + b.width, y: b.y },
            { x: b.x + b.width, y: b.y + b.height },
            { x: b.x, y: b.y + b.height },
          ];
        } else {
          corners = [
            { x: 0, y: 0 },
            { x: w, y: 0 },
            { x: w, y: h },
            { x: 0, y: h },
          ];
        }
        return { data: first.rawValue, corners };
      }
    } catch {
      // Fall through to Layer 2
    }
  }

  // LAYER 2: ZXing + jsQR on full image (capped at 1400px) & 800px scaled image
  const layer2Widths = [Math.min(w, 1400), 800].filter(
    (v, i, arr) => v > 0 && arr.indexOf(v) === i
  );
  for (const targetW of layer2Widths) {
    const targetH = Math.max(1, Math.round((h * targetW) / w));
    const { canvas, imgData } = makePaddedRegionCanvas(img, 0, 0, w, h, targetW, targetH, 0);
    const found = tryDecodeCanvasWithZXingAndJsQR(canvas, imgData);
    if (found) {
      return {
        data: found.data,
        corners: mapPtsToOriginal(found.corners, 0, 0, w, h, targetW, targetH, 0, w, h),
      };
    }
  }

  // LAYER 3: Progressive frame-stripping crops (12%/16%/20% top/sides, 25%/32% bottom) + 20px Quiet Zone
  const cropPresets = [
    { top: 0.12, side: 0.12, bottom: 0.25 },
    { top: 0.16, side: 0.16, bottom: 0.25 },
    { top: 0.16, side: 0.16, bottom: 0.32 },
    { top: 0.2, side: 0.2, bottom: 0.32 },
    { top: 0.12, side: 0.12, bottom: 0.12 },
    { top: 0.2, side: 0.2, bottom: 0.2 },
  ];

  const quietPad = 20;
  const layer3Canvases: {
    canvas: HTMLCanvasElement;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
    tw: number;
    th: number;
  }[] = [];

  for (const p of cropPresets) {
    const sx = Math.round(w * p.side);
    const sy = Math.round(h * p.top);
    const sw = Math.max(64, Math.round(w * (1 - p.side * 2)));
    const sh = Math.max(64, Math.round(h * (1 - p.top - p.bottom)));
    const tw = Math.min(720, sw);
    const th = Math.max(64, Math.round((sh * tw) / sw));

    const { canvas, imgData } = makePaddedRegionCanvas(img, sx, sy, sw, sh, tw, th, quietPad);
    layer3Canvases.push({ canvas, sx, sy, sw, sh, tw, th });

    const found = tryDecodeCanvasWithZXingAndJsQR(canvas, imgData);
    if (found) {
      return {
        data: found.data,
        corners: mapPtsToOriginal(found.corners, sx, sy, sw, sh, tw, th, quietPad, w, h),
      };
    }
  }

  // LAYER 4: High-contrast grayscale binarization on Layer 3 crops
  for (const item of layer3Canvases) {
    const binImgData = binarizeCanvas(item.canvas, quietPad);
    const found = tryDecodeCanvasWithZXingAndJsQR(item.canvas, binImgData);
    if (found) {
      return {
        data: found.data,
        corners: mapPtsToOriginal(
          found.corners,
          item.sx,
          item.sy,
          item.sw,
          item.sh,
          item.tw,
          item.th,
          quietPad,
          w,
          h
        ),
      };
    }
  }

  return null;
}

/**
 * Fallback estimator when decoding fails: finds the tightest high-density dark/edge square
 * in the upper 78% of the image (avoiding bottom "SCAN ME" banners).
 */
function estimateDarkDensitySquareBox(img: HTMLImageElement): {
  x: number;
  y: number;
  size: number;
} {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const sw = 180;
  const sh = Math.max(60, Math.round((h * sw) / w));

  const { imgData } = makePaddedRegionCanvas(img, 0, 0, w, h, sw, sh, 0);
  const d = imgData.data;

  // Build integral image of dark pixels + horizontal edge transitions
  const searchH = Math.max(40, Math.round(sh * 0.78));
  const integral = new Int32Array((sw + 1) * (searchH + 1));

  for (let y = 0; y < searchH; y++) {
    let rowSum = 0;
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const isDark = lum < 125 ? 1 : 0;
      let isEdge = 0;
      if (x > 0) {
        const pi = (y * sw + (x - 1)) * 4;
        const pLum = 0.299 * d[pi] + 0.587 * d[pi + 1] + 0.114 * d[pi + 2];
        if (Math.abs(lum - pLum) > 65) isEdge = 2;
      }
      rowSum += isDark + isEdge;
      integral[(y + 1) * (sw + 1) + (x + 1)] =
        integral[y * (sw + 1) + (x + 1)] + rowSum;
    }
  }

  const minDim = Math.min(sw, searchH);
  let bestScore = -1;
  let bestX = Math.round(sw * 0.2);
  let bestY = Math.round(searchH * 0.15);
  let bestSide = Math.round(minDim * 0.6);

  const step = 4;
  for (let frac = 0.42; frac <= 0.76; frac += 0.08) {
    const side = Math.round(minDim * frac);
    if (side < 24) continue;
    for (let y = 0; y <= searchH - side; y += step) {
      for (let x = 0; x <= sw - side; x += step) {
        const total =
          integral[(y + side) * (sw + 1) + (x + side)] -
          integral[y * (sw + 1) + (x + side)] -
          integral[(y + side) * (sw + 1) + x] +
          integral[y * (sw + 1) + x];
        // Prefer high average density + slight center bias
        const density = total / (side * side);
        const cxDist = Math.abs(x + side / 2 - sw / 2) / sw;
        const score = density * (1 - cxDist * 0.35);
        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestY = y;
          bestSide = side;
        }
      }
    }
  }

  return {
    x: bestX / sw,
    y: bestY / sh,
    size: Math.min(0.85, Math.max(0.25, bestSide / Math.min(sw, sh))),
  };
}

/**
 * Automatically detects QR 4 corners using 4-layer decodeQRUniversal, deskews via
 * perspective transform, crops to ~6% Quiet Zone, and re-renders a crisp 1024px Vector PNG & SVG.
 */
export async function extractQRCoreFromDataUrl(
  dataUrl: string
): Promise<QRExtractionResult> {
  const img = await loadImageElement(dataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const { imgData } = makePaddedRegionCanvas(img, 0, 0, w, h, w, h, 0);
  const decoded = await decodeQRUniversal(img);

  if (decoded) {
    const [tl, tr, br, bl] = decoded.corners;
    const croppedCorePng = warpPerspectiveQR(imgData, [tl, tr, br, bl], 1024, 0.06);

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
    // Add ~6% Quiet Zone padding on each side
    const paddedSide = Math.min(Math.min(w, h), rawSide * 1.12);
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

  // Fallback: estimate tight dark-pixel density square in upper portion
  const estimatedBox = estimateDarkDensitySquareBox(img);

  return {
    found: false,
    decodedText: '',
    croppedCorePng: '',
    vectorPng: '',
    vectorSvg: '',
    width: w,
    height: h,
    cropBox: estimatedBox,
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
 * Falls back to decodeQRUniversal if standard single-pass jsQR finds 0 codes.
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
      const croppedCorePng = warpPerspectiveQR(imgData, [tl, tr, br, bl], 512, 0.06);
      results.push({
        id: `mqr_${Date.now()}_${i}`,
        raw: found.data,
        croppedCorePng,
      });
    }

    const minX = Math.max(0, Math.min(tl.x, tr.x, br.x, bl.x) - 8);
    const maxX = Math.min(w, Math.max(tl.x, tr.x, br.x, bl.x) + 8);
    const minY = Math.max(0, Math.min(tl.y, tr.y, br.y, bl.y) - 8);
    const maxY = Math.min(h, Math.max(tl.y, tr.y, br.y, bl.y) + 8);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  }

  // If raw jsQR found nothing (e.g., decorative "SCAN ME" frame), run decodeQRUniversal!
  if (results.length === 0) {
    const universal = await decodeQRUniversal(img);
    if (universal) {
      const { imgData } = makePaddedRegionCanvas(img, 0, 0, w, h, w, h, 0);
      const croppedCorePng = warpPerspectiveQR(imgData, universal.corners, 512, 0.06);
      results.push({
        id: `mqr_uni_${Date.now()}`,
        raw: universal.data,
        croppedCorePng,
      });
    }
  }

  return results;
}
