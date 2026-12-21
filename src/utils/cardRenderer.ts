import { loadImageElement } from './qrExtractor';

export type CardTemplateId = 'fintech-blue' | 'obsidian-gold' | 'minimal-white';

export interface QRCardOptions {
  template: CardTemplateId;
  title: string;
  subtitle: string;
  badge?: string;
  qrPngDataUrl: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates a 1080x1350px high-resolution Smart QR Card PNG ready for sharing or printing.
 */
export async function renderSmartQRCard(opts: QRCardOptions): Promise<string> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể khởi tạo Canvas');

  const isDark = opts.template === 'obsidian-gold';
  const isBlue = opts.template === 'fintech-blue';

  // Background
  if (isBlue) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0F2557');
    grad.addColorStop(0.5, '#1E3A8A');
    grad.addColorStop(1, '#2563EB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else if (isDark) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0B1120');
    grad.addColorStop(1, '#1E293B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle decorative glow circles
  ctx.save();
  ctx.globalAlpha = isDark || isBlue ? 0.14 : 0.08;
  ctx.fillStyle = isDark ? '#F59E0B' : '#60A5FA';
  ctx.beginPath();
  ctx.arc(W * 0.88, H * 0.1, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isBlue ? '#F59E0B' : '#2563EB';
  ctx.beginPath();
  ctx.arc(W * 0.12, H * 0.9, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Inner Card Surface
  const cardX = 72;
  const cardY = 84;
  const cardW = W - 144;
  const cardH = H - 168;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = isDark ? '#111827' : '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fill();
  ctx.restore();

  // Border
  ctx.strokeStyle = isDark ? 'rgba(245, 158, 11, 0.45)' : '#E2E8F0';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.stroke();

  // Top Header Band inside card
  const badgeText = (opts.badge || 'QR BANK VERIFIED').toUpperCase();
  ctx.fillStyle = isDark ? 'rgba(245, 158, 11, 0.16)' : '#EFF6FF';
  drawRoundedRect(ctx, W / 2 - 180, cardY + 56, 360, 52, 26);
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(245, 158, 11, 0.45)' : '#BFDBFE';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = isDark ? '#FBBF24' : '#1D4ED8';
  ctx.font = '700 22px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, W / 2, cardY + 82);

  // Title
  ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
  ctx.font = '800 46px Inter, Arial, sans-serif';
  ctx.fillText((opts.title || 'QR Bank').slice(0, 28), W / 2, cardY + 178, cardW - 100);

  // Subtitle
  if (opts.subtitle.trim()) {
    ctx.fillStyle = isDark ? '#CBD5E1' : '#475569';
    ctx.font = '600 30px Inter, Arial, sans-serif';
    ctx.fillText(opts.subtitle.trim().slice(0, 40), W / 2, cardY + 236, cardW - 100);
  }

  // QR Frame
  const qrSize = 610;
  const qrX = (W - qrSize) / 2;
  const qrY = cardY + 300;

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, qrX - 28, qrY - 28, qrSize + 56, qrSize + 56, 36);
  ctx.fill();
  ctx.strokeStyle = isDark ? '#F59E0B' : '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.stroke();

  const qrImg = await loadImageElement(opts.qrPngDataUrl);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Corner Viewfinder Accents
  const cLen = 44;
  const pad = 34;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';

  // Top-left (#1E3A8A or #F59E0B)
  ctx.strokeStyle = isDark ? '#F59E0B' : '#1E3A8A';
  ctx.beginPath();
  ctx.moveTo(qrX - pad, qrY - pad + cLen);
  ctx.lineTo(qrX - pad, qrY - pad);
  ctx.lineTo(qrX - pad + cLen, qrY - pad);
  ctx.stroke();

  // Top-right (#D97706)
  ctx.strokeStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(qrX + qrSize + pad - cLen, qrY - pad);
  ctx.lineTo(qrX + qrSize + pad, qrY - pad);
  ctx.lineTo(qrX + qrSize + pad, qrY - pad + cLen);
  ctx.stroke();

  // Bottom-left (#D97706)
  ctx.strokeStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(qrX - pad, qrY + qrSize + pad - cLen);
  ctx.lineTo(qrX - pad, qrY + qrSize + pad);
  ctx.lineTo(qrX - pad + cLen, qrY + qrSize + pad);
  ctx.stroke();

  // Bottom-right (#1E3A8A or #F59E0B)
  ctx.strokeStyle = isDark ? '#F59E0B' : '#1E3A8A';
  ctx.beginPath();
  ctx.moveTo(qrX + qrSize + pad - cLen, qrY + qrSize + pad);
  ctx.lineTo(qrX + qrSize + pad, qrY + qrSize + pad);
  ctx.lineTo(qrX + qrSize + pad, qrY + qrSize + pad - cLen);
  ctx.stroke();

  // Footer
  ctx.fillStyle = isDark ? '#94A3B8' : '#64748B';
  ctx.font = '600 24px Inter, Arial, sans-serif';
  ctx.fillText('Quét mã bằng ứng dụng Ngân hàng hoặc Camera', W / 2, cardY + cardH - 110);

  ctx.fillStyle = isDark ? '#FBBF24' : '#1E3A8A';
  ctx.font = '700 22px Inter, Arial, sans-serif';
  ctx.fillText('Powered by QR Bank', W / 2, cardY + cardH - 64);

  return canvas.toDataURL('image/png');
}
