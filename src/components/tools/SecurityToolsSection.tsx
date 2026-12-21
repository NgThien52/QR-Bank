import React, { useEffect, useRef, useState } from 'react';
import { Download, Eraser, PenTool, ShieldCheck, Upload } from 'lucide-react';
import { loadImageElement, fileToDataUrl } from '../../utils/qrExtractor';
import { saveDataUrlAsFile } from '../../utils/native';

interface SecurityToolsSectionProps {
  onToast: (msg: string) => void;
}

export const SecurityToolsSection: React.FC<SecurityToolsSectionProps> = ({ onToast }) => {
  // 1. Anti-Scam Watermark state
  const [docImageUrl, setDocImageUrl] = useState('');
  const [docImgObj, setDocImgObj] = useState<HTMLImageElement | null>(null);
  const [watermarkText, setWatermarkText] = useState(
    `CHỈ DÙNG XÁC MINH DỊCH VỤ - ${new Date().toLocaleDateString('vi-VN')}`
  );
  const [density, setDensity] = useState(3); // 1..5
  const [opacity, setOpacity] = useState(0.28);
  const [fontSizePct, setFontSizePct] = useState(4);
  const [watermarkedPng, setWatermarkedPng] = useState('');
  const docInputRef = useRef<HTMLInputElement>(null);

  // 2. Electronic Signature Pad state
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [inkColor, setInkColor] = useState<'#0F172A' | '#1E3A8A'>('#1E3A8A');
  const [strokeWidth, setStrokeWidth] = useState(3.5);
  const [hasSignature, setHasSignature] = useState(false);
  const drawingRef = useRef(false);

  const handleDocPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const url = await fileToDataUrl(file);
    setDocImageUrl(url);
    const img = await loadImageElement(url);
    setDocImgObj(img);
  };

  // Render offline watermark onto HTML5 Canvas
  useEffect(() => {
    if (!docImgObj) return;
    const w = docImgObj.naturalWidth;
    const h = docImgObj.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(docImgObj, 0, 0);

    const text = watermarkText.trim() || 'CONFIDENTIAL';
    const pxSize = Math.max(18, Math.round((Math.min(w, h) * fontSizePct) / 100));
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#1E3A8A';
    ctx.font = `800 ${pxSize}px Inter, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const stepY = Math.max(pxSize * 2.4, Math.round(h / (density + 1)));
    const textWidth = ctx.measureText(text).width;
    const stepX = Math.max(textWidth + pxSize * 2, Math.round(w / density));

    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6); // -30 deg diagonal

    const diag = Math.hypot(w, h);
    for (let y = -diag; y <= diag; y += stepY) {
      for (let x = -diag; x <= diag; x += stepX) {
        ctx.fillText(text, x, y);
      }
    }
    ctx.restore();

    setWatermarkedPng(canvas.toDataURL('image/png'));
  }, [docImgObj, watermarkText, density, opacity, fontSizePct]);

  // Signature Pad drawing handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onSigDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth * 2;
    setHasSignature(true);
  };

  const onSigMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !sigCanvasRef.current) return;
    const ctx = sigCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onSigUp = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const exportSignaturePng = async () => {
    const canvas = sigCanvasRef.current;
    if (!canvas || !hasSignature) return;
    const dataUrl = canvas.toDataURL('image/png');
    const res = await saveDataUrlAsFile(dataUrl, `QRBank_Signature_${Date.now()}.png`);
    onToast(res.message);
  };

  return (
    <div className="space-y-6">
      {/* 1. ANTI-SCAM WATERMARK */}
      <div className="fintech-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
            <ShieldCheck className="w-5 h-5 duotone-icon" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Đóng dấu chống lừa đảo (Anti-Scam Watermark)
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400">
              Xử lý 100% offline trên thiết bị — bảo vệ ảnh CCCD, hộ chiếu, hợp đồng trước khi gửi qua mạng.
            </p>
          </div>
        </div>

        <input
          ref={docInputRef}
          type="file"
          accept="image/*"
          onChange={handleDocPick}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => docInputRef.current?.click()}
          className="fintech-btn-primary w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
        >
          <Upload className="w-4 h-4" />
          {docImageUrl ? 'Chọn ảnh giấy tờ khác' : 'Chọn ảnh CCCD / Hợp đồng'}
        </button>

        <input
          type="text"
          value={watermarkText}
          onChange={(e) => setWatermarkText(e.target.value)}
          placeholder="Nội dung đóng dấu..."
          className="fintech-input"
        />

        <div className="grid grid-cols-3 gap-2.5 text-[11px] font-medium text-[#475569] dark:text-slate-400">
          <div>
            <span>Mật độ ({density})</span>
            <input
              type="range"
              min={1}
              max={6}
              value={density}
              onChange={(e) => setDensity(Number(e.target.value))}
              className="w-full accent-[#2563EB]"
            />
          </div>
          <div>
            <span>Độ mờ ({Math.round(opacity * 100)}%)</span>
            <input
              type="range"
              min={10}
              max={70}
              value={Math.round(opacity * 100)}
              onChange={(e) => setOpacity(Number(e.target.value) / 100)}
              className="w-full accent-[#2563EB]"
            />
          </div>
          <div>
            <span>Cỡ chữ ({fontSizePct}%)</span>
            <input
              type="range"
              min={2}
              max={9}
              value={fontSizePct}
              onChange={(e) => setFontSizePct(Number(e.target.value))}
              className="w-full accent-[#2563EB]"
            />
          </div>
        </div>

        {watermarkedPng && (
          <div className="space-y-3">
            <img
              src={watermarkedPng}
              alt="Watermarked Document"
              className="w-full max-h-80 object-contain rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC]"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await saveDataUrlAsFile(
                  watermarkedPng,
                  `QRBank_Protected_${Date.now()}.png`
                );
                onToast(res.message);
              }}
              className="fintech-btn-primary w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              Xuất ảnh đã đóng dấu (PNG)
            </button>
          </div>
        )}
      </div>

      {/* 2. SIGNATURE PAD */}
      <div className="fintech-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FEF3C7] dark:bg-amber-950/50 text-[#B45309] dark:text-amber-300">
              <PenTool className="w-4 h-4 duotone-icon" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Bảng Ký Tên Điện Tử
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-slate-400">
                Xuất file PNG nền trong suốt để chèn vào PDF/Word
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {(['#1E3A8A', '#0F172A'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setInkColor(c)}
                className={`h-6 w-6 rounded-full border-2 ${
                  inkColor === c ? 'border-[#F59E0B] scale-110' : 'border-white shadow'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-slate-400">
          <span>Độ dày nét ký</span>
          <input
            type="range"
            min={2}
            max={8}
            step={0.5}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            className="w-40 accent-[#2563EB]"
          />
        </div>

        <div className="relative rounded-2xl border-2 border-dashed border-[#CBD5E1] dark:border-slate-600 bg-white overflow-hidden">
          <canvas
            ref={sigCanvasRef}
            width={900}
            height={380}
            onPointerDown={onSigDown}
            onPointerMove={onSigMove}
            onPointerUp={onSigUp}
            onPointerCancel={onSigUp}
            className="w-full h-48 touch-none cursor-crosshair block"
          />
          {!hasSignature && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-[#94A3B8]">
              Ký tên của bạn vào khung này...
            </span>
          )}
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={clearSignature}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-2.5 text-xs font-semibold text-[#475569] dark:text-slate-300"
          >
            <Eraser className="w-4 h-4" />
            Xóa chữ ký
          </button>
          <button
            type="button"
            disabled={!hasSignature}
            onClick={exportSignaturePng}
            className="fintech-btn-primary flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            Xuất PNG trong suốt
          </button>
        </div>
      </div>
    </div>
  );
};
