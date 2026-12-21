import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Html5Qrcode } from 'html5-qrcode';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Copy,
  Crop,
  Download,
  ExternalLink,
  FileCode2,
  Image as ImageIcon,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ScanLine,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { ParsedCodeResult, SavedCodeItem } from '../types';
import { parseScannedContent } from '../utils/parser';
import {
  DEFAULT_QR_STYLE,
  renderQRToPngDataUrl,
  renderQRToSvgString,
} from '../utils/qrRenderer';
import { extractQRCoreFromDataUrl, loadImageElement } from '../utils/qrExtractor';
import {
  copyToClipboard,
  isNativePlatform,
  saveDataUrlAsFile,
  saveTextAsFile,
  shareImageDataUrl,
} from '../utils/native';

interface ScanCropTabProps {
  incomingSharedImage?: string | null;
  onClearIncomingSharedImage?: () => void;
  onAddHistory: (item: Omit<SavedCodeItem, 'id' | 'createdAt'>) => void;
  onSaveToVault: (draft: Omit<SavedCodeItem, 'id' | 'createdAt' | 'folderId' | 'pinned'>) => void;
  onToast: (msg: string) => void;
}

interface CropBox {
  x: number;
  y: number;
  size: number;
}

export const ScanCropTab: React.FC<ScanCropTabProps> = ({
  incomingSharedImage,
  onClearIncomingSharedImage,
  onAddHistory,
  onSaveToVault,
  onToast,
}) => {
  const [subMode, setSubMode] = useState<'scan' | 'crop'>('scan');

  // Scanner state
  const [webScanning, setWebScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ParsedCodeResult | null>(null);
  const [scanFormat, setScanFormat] = useState<string>('QR_CODE');
  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const scanImageInputRef = useRef<HTMLInputElement>(null);

  // Auto QR Core Extractor state
  const [sourceImgUrl, setSourceImgUrl] = useState<string>('');
  const [sourceImgObj, setSourceImgObj] = useState<HTMLImageElement | null>(null);
  const [cropBox, setCropBox] = useState<CropBox>({ x: 0.15, y: 0.15, size: 0.7 });
  const [quietZonePct, setQuietZonePct] = useState<number>(10);
  const [autoDetected, setAutoDetected] = useState<boolean>(false);
  const [showManualAdjust, setShowManualAdjust] = useState<boolean>(false);
  const [extracting, setExtracting] = useState<boolean>(false);
  const [decodedCoreText, setDecodedCoreText] = useState<string>('');
  const [croppedPng, setCroppedPng] = useState<string>('');
  const [rerenderedPng, setRerenderedPng] = useState<string>('');
  const [rerenderedSvg, setRerenderedSvg] = useState<string>('');

  const cropInputRef = useRef<HTMLInputElement>(null);
  const overlayContainerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    initBox: CropBox;
  } | null>(null);

  const handleScanSuccess = useCallback(
    (rawText: string, formatName = 'QR_CODE') => {
      const parsed = parseScannedContent(rawText, formatName);
      setScanResult(parsed);
      setScanFormat(formatName);
      onAddHistory({
        title: parsed.label,
        subtitle: parsed.summary,
        content: parsed.raw,
        kind: parsed.category === 'barcode' ? 'barcode' : 'qr',
        category: parsed.category,
        source: 'scanned',
      });
      onToast(`Đã quét: ${parsed.label}`);
    },
    [onAddHistory, onToast]
  );

  const stopWebScanner = useCallback(async () => {
    if (html5QrRef.current) {
      try {
        if (html5QrRef.current.isScanning) {
          await html5QrRef.current.stop();
        }
        html5QrRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      html5QrRef.current = null;
    }
    setWebScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopWebScanner();
    };
  }, [stopWebScanner]);

  const startCameraScan = async () => {
    if (isNativePlatform()) {
      try {
        const perm = await BarcodeScanner.requestPermissions();
        if (perm.camera !== 'granted' && perm.camera !== 'limited') {
          onToast('Vui lòng cấp quyền Camera để quét mã.');
          return;
        }
        const { barcodes } = await BarcodeScanner.scan();
        if (barcodes && barcodes.length > 0) {
          const first = barcodes[0];
          const val = first.rawValue || first.displayValue || '';
          if (val) {
            handleScanSuccess(val, first.format || 'QR_CODE');
          }
        }
      } catch (err) {
        onToast(
          err instanceof Error ? err.message : 'Không thể mở camera quét mã.'
        );
      }
      return;
    }

    try {
      setWebScanning(true);
      await new Promise((r) => setTimeout(r, 80));
      const scanner = new Html5Qrcode('qrmaster-web-reader');
      html5QrRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText, result) => {
          const fmt = result?.result?.format?.formatName || 'QR_CODE';
          handleScanSuccess(decodedText, fmt);
          stopWebScanner();
        },
        () => {}
      );
    } catch {
      setWebScanning(false);
      onToast('Không thể truy cập Camera trình duyệt. Hãy thử chọn ảnh từ máy.');
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const tempScanner = new Html5Qrcode('qrmaster-file-reader-hidden');
      try {
        const decoded = await tempScanner.scanFileV2(file, false);
        const fmt = decoded?.result?.format?.formatName || 'QR_CODE';
        handleScanSuccess(decoded.decodedText, fmt);
        tempScanner.clear();
        return;
      } catch {
        tempScanner.clear();
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const img = await loadImageElement(dataUrl);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas error');
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qr = jsQR(imgData.data, imgData.width, imgData.height);
      if (qr?.data) {
        handleScanSuccess(qr.data, 'QR_CODE');
      } else {
        onToast('Không tìm thấy mã QR/Barcode trong ảnh. Hãy thử chế độ Cắt lõi QR!');
      }
    } catch {
      onToast('Không thể đọc mã từ ảnh này.');
    }
  };

  // Auto QR Core Extraction with Perspective Transform (deskew)
  const loadImageForCoreExtractor = useCallback(
    async (dataUrl: string) => {
      setSourceImgUrl(dataUrl);
      setCroppedPng('');
      setRerenderedPng('');
      setRerenderedSvg('');
      setDecodedCoreText('');
      setAutoDetected(false);
      setShowManualAdjust(false);
      setExtracting(true);

      try {
        const img = await loadImageElement(dataUrl);
        setSourceImgObj(img);
        const result = await extractQRCoreFromDataUrl(dataUrl);
        setCropBox(result.cropBox);

        if (result.found) {
          setAutoDetected(true);
          setDecodedCoreText(result.decodedText);
          setCroppedPng(result.croppedCorePng);
          setRerenderedPng(result.vectorPng);
          setRerenderedSvg(result.vectorSvg);

          const parsed = parseScannedContent(result.decodedText);
          onAddHistory({
            title: `Cắt lõi tự động: ${parsed.label}`,
            subtitle: parsed.summary,
            content: result.decodedText,
            kind: 'qr',
            category: parsed.category,
            source: 'cropped',
          });
          onToast('Đã tự động nắn thẳng & trích xuất 2 phiên bản lõi QR!');
        } else {
          setAutoDetected(false);
          setShowManualAdjust(true);
          onToast('Ảnh hơi mờ — hãy dùng khung thủ công để căn khớp lõi QR.');
        }
      } catch {
        onToast('Không thể xử lý ảnh này.');
      } finally {
        setExtracting(false);
      }
    },
    [onAddHistory, onToast]
  );

  useEffect(() => {
    if (incomingSharedImage) {
      setSubMode('crop');
      loadImageForCoreExtractor(incomingSharedImage);
      onClearIncomingSharedImage?.();
    }
  }, [incomingSharedImage, loadImageForCoreExtractor, onClearIncomingSharedImage]);

  const handleCropFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadImageForCoreExtractor(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Manual adjustment crop re-computation (only runs when user opens manual adjust)
  useEffect(() => {
    if (!showManualAdjust || !sourceImgObj) return;
    const w = sourceImgObj.naturalWidth;
    const h = sourceImgObj.naturalHeight;
    const sidePx = Math.round(cropBox.size * Math.min(w, h));
    const sx = Math.max(0, Math.min(w - sidePx, Math.round(cropBox.x * w)));
    const sy = Math.max(0, Math.min(h - sidePx, Math.round(cropBox.y * h)));

    const outSize = 1024;
    const margin = Math.round((outSize * quietZonePct) / 100);
    const inner = outSize - margin * 2;

    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outSize, outSize);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceImgObj, sx, sy, sidePx, sidePx, margin, margin, inner, inner);

    const png = canvas.toDataURL('image/png');
    setCroppedPng(png);

    if (!decodedCoreText) {
      const croppedData = ctx.getImageData(0, 0, outSize, outSize);
      const qr = jsQR(croppedData.data, outSize, outSize, {
        inversionAttempts: 'attemptBoth',
      });
      if (qr?.data) {
        setDecodedCoreText(qr.data);
        const crispStyle = {
          ...DEFAULT_QR_STYLE,
          fgColor: '#000000',
          bgColor: '#FFFFFF',
          dotStyle: 'square' as const,
          errorCorrection: 'M' as const,
        };
        renderQRToPngDataUrl(qr.data, crispStyle, 1024).then(setRerenderedPng);
        setRerenderedSvg(renderQRToSvgString(qr.data, crispStyle, 1024));
      }
    }
  }, [showManualAdjust, sourceImgObj, cropBox, quietZonePct, decodedCoreText]);

  const startDrag = (e: React.PointerEvent, mode: 'move' | 'resize') => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      initBox: { ...cropBox },
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    const container = overlayContainerRef.current;
    if (!st || !st.active || !container || !sourceImgObj) return;

    const rect = container.getBoundingClientRect();
    const dx = (e.clientX - st.startX) / rect.width;
    const dy = (e.clientY - st.startY) / rect.height;

    const imgAspect = sourceImgObj.naturalWidth / sourceImgObj.naturalHeight;
    const boxWFrac = imgAspect >= 1 ? st.initBox.size / imgAspect : st.initBox.size;
    const boxHFrac = imgAspect >= 1 ? st.initBox.size : st.initBox.size * imgAspect;

    if (st.mode === 'move') {
      setCropBox({
        ...st.initBox,
        x: Math.max(0, Math.min(1 - boxWFrac, st.initBox.x + dx)),
        y: Math.max(0, Math.min(1 - boxHFrac, st.initBox.y + dy)),
      });
    } else {
      const delta = Math.max(dx, dy);
      const nextSize = Math.max(0.12, Math.min(1, st.initBox.size + delta));
      const nextWFrac = imgAspect >= 1 ? nextSize / imgAspect : nextSize;
      const nextHFrac = imgAspect >= 1 ? nextSize : nextSize * imgAspect;
      setCropBox({
        x: Math.min(st.initBox.x, Math.max(0, 1 - nextWFrac)),
        y: Math.min(st.initBox.y, Math.max(0, 1 - nextHFrac)),
        size: nextSize,
      });
    }
  };

  const endDrag = () => {
    if (dragStateRef.current) {
      dragStateRef.current.active = false;
    }
  };

  const overlayStyle = (() => {
    if (!sourceImgObj) return { left: '15%', top: '15%', width: '70%', height: '70%' };
    const aspect = sourceImgObj.naturalWidth / sourceImgObj.naturalHeight;
    const widthPct = (aspect >= 1 ? cropBox.size / aspect : cropBox.size) * 100;
    const heightPct = (aspect >= 1 ? cropBox.size : cropBox.size * aspect) * 100;
    return {
      left: `${cropBox.x * 100}%`,
      top: `${cropBox.y * 100}%`,
      width: `${widthPct}%`,
      height: `${heightPct}%`,
    };
  })();

  const downloadVCard = async (rawVcard: string, name: string) => {
    const res = await saveTextAsFile(
      rawVcard,
      `${name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'contact'}.vcf`,
      'text/vcard;charset=utf-8'
    );
    onToast(res.message);
  };

  return (
    <div className="space-y-4 pb-4">
      <div id="qrmaster-file-reader-hidden" className="hidden" />

      {/* Sub-mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] p-1.5 shadow-card">
        <button
          type="button"
          onClick={() => setSubMode('scan')}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-all ${
            subMode === 'scan'
              ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] hover:bg-[#F8FAFC] dark:hover:bg-slate-800'
          }`}
        >
          <ScanLine className="w-4 h-4 duotone-icon" />
          Quét đa chuẩn
        </button>
        <button
          type="button"
          onClick={() => {
            stopWebScanner();
            setSubMode('crop');
          }}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-all ${
            subMode === 'crop'
              ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] hover:bg-[#F8FAFC] dark:hover:bg-slate-800'
          }`}
        >
          <Crop className="w-4 h-4 duotone-icon" />
          Cắt lõi QR tự động
        </button>
      </div>

      {/* MODE 1: SCAN */}
      {subMode === 'scan' && (
        <div className="space-y-4">
          <div className="fintech-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                <ScanLine className="w-5 h-5 duotone-icon" />
              </span>
              <p className="text-xs leading-relaxed text-[#475569] dark:text-slate-400">
                Hỗ trợ quét QR Code (VietQR, Wi-Fi, vCard, URL...) và Mã vạch 1D (EAN-13, Code-128, UPC) qua Camera hoặc ảnh có sẵn.
              </p>
            </div>

            {webScanning && (
              <div className="space-y-2.5">
                <div
                  id="qrmaster-web-reader"
                  className="overflow-hidden rounded-2xl border-2 border-[#2563EB] bg-black"
                />
                <button
                  type="button"
                  onClick={stopWebScanner}
                  className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100"
                >
                  <Square className="w-3.5 h-3.5 duotone-icon" />
                  Dừng Camera
                </button>
              </div>
            )}

            <input
              ref={scanImageInputRef}
              type="file"
              accept="image/*"
              onChange={handleScanImageFile}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={startCameraScan}
                className="fintech-btn-primary flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-semibold"
              >
                <Camera className="w-4 h-4 duotone-icon" />
                Quét bằng Camera
              </button>
              <button
                type="button"
                onClick={() => scanImageInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-3 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#3B82F6] transition-colors"
              >
                <ImageIcon className="w-4 h-4 text-[#2563EB] dark:text-blue-400 duotone-icon" />
                Quét từ ảnh máy
              </button>
            </div>
          </div>

          {scanResult && (
            <div className="fintech-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
                  <CheckCircle2 className="w-3.5 h-3.5 duotone-icon" />
                  {scanResult.label}
                </span>
                <span className="rounded-md bg-[#FEF3C7] dark:bg-amber-950/50 px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:text-amber-300">
                  {scanFormat}
                </span>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] p-3.5 space-y-2">
                {Object.entries(scanResult.fields).map(([k, v]) => (
                  <div key={k} className="text-xs">
                    <span className="font-semibold text-[#475569] dark:text-slate-400">{k}: </span>
                    <span className="text-[#0F172A] dark:text-slate-100 break-all">{v}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {scanResult.category === 'url' && (
                  <a
                    href={scanResult.raw}
                    target="_blank"
                    rel="noreferrer"
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mở liên kết
                  </a>
                )}

                {scanResult.category === 'wifi' && scanResult.fields['Mật khẩu'] && (
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(scanResult.fields['Mật khẩu']);
                      onToast('Đã sao chép mật khẩu Wi-Fi');
                    }}
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Chép mật khẩu Wi-Fi
                  </button>
                )}

                {scanResult.category === 'vietqr' && scanResult.fields['Số tài khoản'] && (
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(scanResult.fields['Số tài khoản']);
                      onToast('Đã sao chép Số tài khoản');
                    }}
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Sao chép STK
                  </button>
                )}

                {scanResult.category === 'phone' && (
                  <a
                    href={scanResult.raw}
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Gọi điện ngay
                  </a>
                )}

                {scanResult.category === 'sms' && (
                  <a
                    href={`sms:${scanResult.fields['Số nhận'] || ''}`}
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Soạn SMS
                  </a>
                )}

                {scanResult.category === 'email' && (
                  <a
                    href={scanResult.raw}
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Gửi Email
                  </a>
                )}

                {scanResult.category === 'geo' && (
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(
                      scanResult.fields['Tọa độ'] || ''
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Mở bản đồ
                  </a>
                )}

                {scanResult.category === 'vcard' && (
                  <button
                    type="button"
                    onClick={() => downloadVCard(scanResult.raw, scanResult.summary)}
                    className="fintech-btn-primary flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Lưu danh bạ (.vcf)
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await copyToClipboard(scanResult.raw);
                    onToast('Đã sao chép dữ liệu gốc');
                  }}
                  className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#3B82F6]"
                >
                  <Copy className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400 duotone-icon" />
                  Sao chép
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onSaveToVault({
                      title: scanResult.summary || scanResult.label,
                      subtitle: scanResult.label,
                      content: scanResult.raw,
                      kind: scanResult.category === 'barcode' ? 'barcode' : 'qr',
                      category: scanResult.category,
                      source: 'scanned',
                    })
                  }
                  className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 py-2.5 text-xs font-semibold text-[#B45309] dark:text-amber-300 hover:bg-[#FEF3C7]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 duotone-icon" />
                  Lưu Thư mục
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: AUTO QR CORE EXTRACTOR */}
      {subMode === 'crop' && (
        <div className="space-y-4">
          <div className="fintech-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#B45309] dark:text-amber-300">
                <Crop className="w-5 h-5 duotone-icon" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Auto QR Core Extractor (Nắn thẳng & Cắt lõi tự động)
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#475569] dark:text-slate-400">
                  Tự động bắt 4 góc ma trận, nắn thẳng ảnh nghiêng bằng biến đổi phối cảnh và xuất ngay 2 phiên bản: Lõi cắt trực tiếp (10% Quiet Zone) + Lõi tái tạo siêu nét 1024px.
                </p>
              </div>
            </div>

            <input
              ref={cropInputRef}
              type="file"
              accept="image/*"
              onChange={handleCropFileChange}
              className="hidden"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={extracting}
                onClick={() => cropInputRef.current?.click()}
                className="fintech-btn-primary flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-semibold"
              >
                <Upload className="w-4 h-4 duotone-icon" />
                {extracting
                  ? 'Đang tự động nắn thẳng & cắt lõi...'
                  : sourceImgUrl
                  ? 'Chọn ảnh QR khác'
                  : 'Tải ảnh QR (tự động cắt lõi)'}
              </button>

              {sourceImgUrl && (
                <button
                  type="button"
                  onClick={() => setShowManualAdjust((v) => !v)}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-semibold transition-colors ${
                    showManualAdjust
                      ? 'border-[#2563EB] bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                      : 'border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span className="hidden sm:inline">Chỉnh khung thủ công</span>
                </button>
              )}
            </div>
          </div>

          {/* Manual Adjust Box — Hidden by default, shown only when clicked or auto-detect fails */}
          {sourceImgUrl && showManualAdjust && (
            <div className="fintech-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                  Chỉnh khung thủ công
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    autoDetected
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                      : 'bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]/30'
                  }`}
                >
                  {autoDetected ? '✓ Đã nhận diện góc' : 'Kéo khung khớp lõi QR'}
                </span>
              </div>

              <div
                ref={overlayContainerRef}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className="relative mx-auto w-full max-w-[340px] select-none touch-none overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC]"
              >
                <img
                  src={sourceImgUrl}
                  alt="Original QR"
                  draggable={false}
                  className="block w-full h-auto"
                />
                <div
                  style={overlayStyle}
                  onPointerDown={(e) => startDrag(e, 'move')}
                  className="absolute border-2 border-[#3B82F6] bg-white/10 shadow-[0_0_0_9999px_rgba(30,58,138,0.45)] cursor-move"
                >
                  <div className="absolute -top-1 -left-1 h-3.5 w-3.5 border-t-4 border-l-4 border-[#F59E0B]" />
                  <div className="absolute -top-1 -right-1 h-3.5 w-3.5 border-t-4 border-r-4 border-[#F59E0B]" />
                  <div className="absolute -bottom-1 -left-1 h-3.5 w-3.5 border-b-4 border-l-4 border-[#F59E0B]" />
                  <div
                    onPointerDown={(e) => startDrag(e, 'resize')}
                    className="absolute -bottom-2 -right-2 h-6 w-6 rounded-full bg-[#1E3A8A] border-2 border-[#F59E0B] cursor-nwse-resize shadow-md"
                    title="Kéo để đổi kích thước"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#475569] dark:text-slate-400">
                  <span>Kích thước khung cắt</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-300">
                    {Math.round(cropBox.size * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={Math.round(cropBox.size * 100)}
                  onChange={(e) =>
                    setCropBox((b) => ({ ...b, size: Number(e.target.value) / 100 }))
                  }
                  className="w-full accent-[#2563EB]"
                />

                <div className="flex items-center justify-between text-[11px] font-medium text-[#475569] dark:text-slate-400">
                  <span>Vùng trắng an toàn (Quiet Zone)</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-300">
                    {quietZonePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={16}
                  value={quietZonePct}
                  onChange={(e) => setQuietZonePct(Number(e.target.value))}
                  className="w-full accent-[#2563EB]"
                />
              </div>
            </div>
          )}

          {/* Dual Output Card */}
          {sourceImgUrl && (croppedPng || rerenderedPng) && (
            <div className="fintech-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
                  2 Phiên bản Lõi QR
                </span>
                {decodedCoreText && (
                  <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    ✓ Đã giải mã & nắn thẳng
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Cropped & Deskewed Core */}
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] p-3.5 flex flex-col items-center">
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300 mb-2">
                    1. Lõi cắt trực tiếp (Quiet Zone 10%)
                  </span>
                  {croppedPng && (
                    <img
                      src={croppedPng}
                      alt="Cropped Core"
                      className="w-44 h-44 object-contain rounded-xl bg-white border border-[#E2E8F0] shadow-sm"
                    />
                  )}
                  <div className="mt-3 flex w-full gap-2">
                    <button
                      type="button"
                      disabled={!croppedPng}
                      onClick={async () => {
                        const res = await saveDataUrlAsFile(
                          croppedPng,
                          `qrbank_core_${Date.now()}.png`
                        );
                        onToast(res.message);
                      }}
                      className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#3B82F6]"
                    >
                      <Download className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400" />
                      Lưu PNG
                    </button>
                    <button
                      type="button"
                      disabled={!croppedPng}
                      onClick={async () => {
                        const msg = await shareImageDataUrl(
                          croppedPng,
                          `qrbank_core_${Date.now()}.png`,
                          'QR Core'
                        );
                        onToast(msg);
                      }}
                      className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#3B82F6]"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-blue-400" />
                      Chia sẻ
                    </button>
                  </div>
                </div>

                {/* 2. Vector Re-rendered Core */}
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] p-3.5 flex flex-col items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300 mb-2">
                    2. Lõi tái tạo siêu nét (1024px)
                  </span>
                  {rerenderedPng ? (
                    <img
                      src={rerenderedPng}
                      alt="Vector Re-rendered QR"
                      className="w-44 h-44 object-contain rounded-xl bg-white border border-[#E2E8F0] shadow-sm"
                    />
                  ) : (
                    <div className="w-44 h-44 rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col items-center justify-center p-3 text-center">
                      <Sparkles className="w-6 h-6 text-[#D97706] mb-1.5 duotone-icon" />
                      <span className="text-[11px] text-[#475569] dark:text-slate-400">
                        Chưa giải mã được dữ liệu để tái tạo Vector
                      </span>
                    </div>
                  )}

                  {rerenderedPng && (
                    <div className="mt-3 w-full grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await saveDataUrlAsFile(
                            rerenderedPng,
                            `qrbank_vector_${Date.now()}.png`
                          );
                          onToast(res.message);
                        }}
                        className="flex items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 py-2 text-[11px] font-semibold text-[#0F172A] dark:text-slate-100"
                      >
                        <Download className="w-3 h-3 text-[#2563EB]" />
                        PNG
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await saveTextAsFile(
                            rerenderedSvg,
                            `qrbank_vector_${Date.now()}.svg`,
                            'image/svg+xml;charset=utf-8'
                          );
                          onToast(res.message);
                        }}
                        className="flex items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 py-2 text-[11px] font-semibold text-[#0F172A] dark:text-slate-100"
                      >
                        <FileCode2 className="w-3 h-3 text-[#2563EB]" />
                        SVG
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = parseScannedContent(decodedCoreText);
                          onSaveToVault({
                            title: parsed.summary || parsed.label,
                            subtitle: parsed.label,
                            content: decodedCoreText,
                            kind: 'qr',
                            category: parsed.category,
                            source: 'cropped',
                          });
                        }}
                        className="flex items-center justify-center gap-1 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 py-2 text-[11px] font-semibold text-[#B45309] dark:text-amber-300"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                        Lưu
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
