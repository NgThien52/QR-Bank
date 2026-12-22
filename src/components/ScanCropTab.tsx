import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Html5Qrcode } from 'html5-qrcode';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Copy,
  Crop,
  Download,
  ExternalLink,
  FileCode2,
  Flashlight,
  FlashlightOff,
  Image as ImageIcon,
  Layers,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ScanLine,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  UserPlus,
  X,
  ZoomIn,
} from 'lucide-react';
import type { ParsedCodeResult, SavedCodeItem } from '../types';
import { parseScannedContent } from '../utils/parser';
import { parseVietQRPayload } from '../utils/vietqr';
import { inspectUrlSafety } from '../utils/quishingGuard';
import {
  DEFAULT_QR_STYLE,
  renderQRToPngDataUrl,
  renderQRToSvgString,
} from '../utils/qrRenderer';
import {
  extractQRCoreFromDataUrl,
  fileToDataUrl,
  loadImageElement,
  scanMultipleQRsFromDataUrl,
} from '../utils/qrExtractor';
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
  onSaveMultipleToVault?: (
    drafts: Omit<SavedCodeItem, 'id' | 'createdAt' | 'folderId' | 'pinned'>[]
  ) => void;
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
  onSaveMultipleToVault,
  onToast,
}) => {
  const [subMode, setSubMode] = useState<'scan' | 'crop'>('scan');

  // Scanner state
  const [webScanning, setWebScanning] = useState(false);
  const [nativeScanning, setNativeScanning] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRatio, setZoomRatio] = useState(1);
  const [zoomBounds, setZoomBounds] = useState<{ min: number; max: number }>({
    min: 1,
    max: 3,
  });
  const [scanResult, setScanResult] = useState<ParsedCodeResult | null>(null);
  const [scanFormat, setScanFormat] = useState<string>('QR_CODE');
  const [multiScanResults, setMultiScanResults] = useState<
    {
      id: string;
      raw: string;
      croppedCorePng: string;
      parsed: ParsedCodeResult;
      selected: boolean;
    }[]
  >([]);
  const webVideoRef = useRef<HTMLVideoElement | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);
  const webScanTimerRef = useRef<number | null>(null);
  const webHasHardwareZoomRef = useRef(false);
  const webZoomRef = useRef(1);
  const nativeListenerRef = useRef<PluginListenerHandle | null>(null);
  const scanImageInputRef = useRef<HTMLInputElement>(null);

  // Auto QR Core Extractor state
  const [sourceImgUrl, setSourceImgUrl] = useState<string>('');
  const [sourceImgObj, setSourceImgObj] = useState<HTMLImageElement | null>(null);
  const [cropBox, setCropBox] = useState<CropBox>({ x: 0.15, y: 0.15, size: 0.7 });
  const [quietZonePct, setQuietZonePct] = useState<number>(6);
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
        title: parsed.suggestedTitle || parsed.label,
        subtitle: parsed.suggestedSubtitle || parsed.summary,
        content: parsed.raw,
        kind: parsed.category === 'barcode' ? 'barcode' : 'qr',
        category: parsed.category,
        source: 'scanned',
      });
      onToast(`Đã quét: ${parsed.label}`);
    },
    [onAddHistory, onToast]
  );

  const stopNativeScanner = useCallback(async () => {
    try {
      await nativeListenerRef.current?.remove();
    } catch {
      // Ignore listener removal errors
    }
    nativeListenerRef.current = null;
    try {
      await BarcodeScanner.stopScan();
    } catch {
      // Ignore stopScan errors
    }
    document.documentElement.classList.remove('barcode-scanner-active');
    document.body.classList.remove('barcode-scanner-active');
    setNativeScanning(false);
    setTorchAvailable(false);
    setTorchOn(false);
    setZoomRatio(1);
  }, []);

  const stopWebScanner = useCallback(async () => {
    if (webScanTimerRef.current !== null) {
      window.clearInterval(webScanTimerRef.current);
      webScanTimerRef.current = null;
    }
    if (webStreamRef.current) {
      webStreamRef.current.getTracks().forEach((t) => t.stop());
      webStreamRef.current = null;
    }
    if (webVideoRef.current) {
      webVideoRef.current.srcObject = null;
    }
    webHasHardwareZoomRef.current = false;
    webZoomRef.current = 1;
    setWebScanning(false);
    setTorchAvailable(false);
    setTorchOn(false);
    setZoomRatio(1);
  }, []);

  useEffect(() => {
    return () => {
      stopWebScanner();
      stopNativeScanner();
    };
  }, [stopWebScanner, stopNativeScanner]);

  const handleToggleTorch = async () => {
    if (nativeScanning) {
      try {
        await BarcodeScanner.toggleTorch();
        const { enabled } = await BarcodeScanner.isTorchEnabled().catch(() => ({
          enabled: !torchOn,
        }));
        setTorchOn(Boolean(enabled));
      } catch {
        onToast('Thiết bị không hỗ trợ đèn Flash.');
      }
      return;
    }
    if (webScanning && webStreamRef.current) {
      const track = webStreamRef.current.getVideoTracks()[0];
      if (!track) return;
      const next = !torchOn;
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as MediaTrackConstraintSet],
        });
        setTorchOn(next);
      } catch {
        onToast('Trình duyệt không hỗ trợ bật đèn Flash.');
      }
    }
  };

  const handleZoomChange = async (nextVal: number) => {
    const clamped = Math.max(zoomBounds.min, Math.min(zoomBounds.max, nextVal));
    setZoomRatio(clamped);
    webZoomRef.current = clamped;

    if (nativeScanning) {
      try {
        await BarcodeScanner.setZoomRatio({ zoomRatio: clamped });
      } catch {
        // Ignore zoom errors
      }
      return;
    }

    if (webScanning && webStreamRef.current && webHasHardwareZoomRef.current) {
      const track = webStreamRef.current.getVideoTracks()[0];
      if (!track) return;
      try {
        await track.applyConstraints({
          advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
        });
      } catch {
        // Ignore hardware zoom constraint errors
      }
    }
  };

  const startCameraScan = async () => {
    if (isNativePlatform()) {
      const formats = [
        BarcodeFormat.QrCode,
        BarcodeFormat.Code128,
        BarcodeFormat.Ean13,
        BarcodeFormat.Ean8,
        BarcodeFormat.UpcA,
        BarcodeFormat.UpcE,
        BarcodeFormat.Code39,
        BarcodeFormat.DataMatrix,
        BarcodeFormat.Pdf417,
      ];

      try {
        const perm = await BarcodeScanner.requestPermissions();
        if (perm.camera !== 'granted' && perm.camera !== 'limited') {
          onToast('Vui lòng cấp quyền Camera để quét mã.');
          return;
        }

        document.documentElement.classList.add('barcode-scanner-active');
        document.body.classList.add('barcode-scanner-active');
        setNativeScanning(true);
        setTorchOn(false);
        setZoomBounds({ min: 1, max: 3 });
        setZoomRatio(1);

        let handled = false;
        const listener = await BarcodeScanner.addListener(
          'barcodesScanned',
          async (event) => {
            if (handled) return;
            const first = event.barcodes?.[0];
            const val = first?.rawValue || first?.displayValue || '';
            if (!val) return;
            handled = true;
            await stopNativeScanner();
            handleScanSuccess(val, first.format || 'QR_CODE');
          }
        );
        nativeListenerRef.current = listener;

        await BarcodeScanner.startScan({ formats });

        try {
          const torchRes = await BarcodeScanner.isTorchAvailable();
          setTorchAvailable(Boolean(torchRes?.available));
        } catch {
          setTorchAvailable(false);
        }

        try {
          const minRes = await BarcodeScanner.getMinZoomRatio();
          const maxRes = await BarcodeScanner.getMaxZoomRatio();
          const minZ = Math.max(1, Number(minRes?.zoomRatio) || 1);
          const maxZ = Math.min(3, Math.max(minZ, Number(maxRes?.zoomRatio) || 3));
          setZoomBounds({ min: minZ, max: maxZ });
          setZoomRatio(minZ);
        } catch {
          setZoomBounds({ min: 1, max: 3 });
        }
      } catch {
        await stopNativeScanner();
        // Fallback to built-in MLKit scan modal if startScan fails
        try {
          const { barcodes } = await BarcodeScanner.scan({ formats });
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
      }
      return;
    }

    // High-resolution Web Camera Scanner:
    // 1. Ideal 1920x1080 + continuous autofocus
    // 2. Native BarcodeDetector API -> jsQR -> @zxing/browser
    try {
      await stopWebScanner();
      setWebScanning(true);
      setZoomBounds({ min: 1, max: 3 });
      setZoomRatio(1);
      webZoomRef.current = 1;

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { min: 1280, ideal: 1920 },
            height: { min: 720, ideal: 1080 },
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      }

      webStreamRef.current = stream;
      await new Promise((r) => setTimeout(r, 60));

      const video = webVideoRef.current;
      if (!video) {
        await stopWebScanner();
        return;
      }

      video.srcObject = stream;
      await video.play();

      const track = stream.getVideoTracks()[0];
      if (track) {
        track
          .applyConstraints({
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          })
          .catch(() => {});

        const caps = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
        setTorchAvailable(Boolean(caps.torch));

        if (
          caps.zoom &&
          typeof caps.zoom === 'object' &&
          'min' in caps.zoom &&
          'max' in caps.zoom
        ) {
          const zCaps = caps.zoom as { min: number; max: number };
          const minZ = Math.max(1, Number(zCaps.min) || 1);
          const maxZ = Math.min(3, Math.max(minZ, Number(zCaps.max) || 3));
          webHasHardwareZoomRef.current = maxZ > minZ;
          setZoomBounds({ min: minZ, max: maxZ });
        } else {
          webHasHardwareZoomRef.current = false;
        }
      }

      type DetectorCtor = new (opts: { formats: string[] }) => {
        detect: (
          source: HTMLCanvasElement
        ) => Promise<Array<{ rawValue?: string; format?: string }>>;
      };
      const NativeDetector = (
        window as unknown as { BarcodeDetector?: DetectorCtor }
      ).BarcodeDetector;
      const detector = NativeDetector
        ? new NativeDetector({
            formats: [
              'qr_code',
              'code_128',
              'ean_13',
              'ean_8',
              'upc_a',
              'upc_e',
              'code_39',
              'data_matrix',
            ],
          })
        : null;
      const zxingReader = new BrowserMultiFormatReader();

      const offCanvas = document.createElement('canvas');
      const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
      let tickCount = 0;
      let busy = false;
      let found = false;

      webScanTimerRef.current = window.setInterval(async () => {
        if (found || busy || !video || video.readyState < 2 || !offCtx) return;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) return;

        busy = true;
        tickCount += 1;

        try {
          const zoom = webHasHardwareZoomRef.current ? 1 : webZoomRef.current;
          const srcW = Math.round(vw / zoom);
          const srcH = Math.round(vh / zoom);
          const srcX = Math.round((vw - srcW) / 2);
          const srcY = Math.round((vh - srcH) / 2);

          offCanvas.width = srcW;
          offCanvas.height = srcH;
          offCtx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

          // Layer 1: Native browser BarcodeDetector (fast, high-density QR + 1D)
          if (detector) {
            try {
              const detected = await detector.detect(offCanvas);
              if (detected && detected.length > 0 && detected[0].rawValue) {
                found = true;
                const val = detected[0].rawValue;
                const fmt = (detected[0].format || 'QR_CODE').toUpperCase();
                await stopWebScanner();
                handleScanSuccess(val, fmt);
                return;
              }
            } catch {
              // Fall through to jsQR
            }
          }

          // Layer 2: jsQR on full-res frame
          const imgData = offCtx.getImageData(0, 0, srcW, srcH);
          const qr = jsQR(imgData.data, srcW, srcH, {
            inversionAttempts: 'attemptBoth',
          });
          if (qr?.data) {
            found = true;
            await stopWebScanner();
            handleScanSuccess(qr.data, 'QR_CODE');
            return;
          }

          // Layer 3: @zxing/browser every 2nd frame for dense QR / 1D barcodes
          if (tickCount % 2 === 0) {
            try {
              const zx = zxingReader.decodeFromCanvas(offCanvas);
              if (zx?.getText()) {
                found = true;
                const fmtName =
                  zx.getBarcodeFormat()?.toString() || 'QR_CODE';
                await stopWebScanner();
                handleScanSuccess(zx.getText(), fmtName);
                return;
              }
            } catch {
              // Not found on this frame
            }
          }
        } finally {
          busy = false;
        }
      }, 140);
    } catch {
      await stopWebScanner();
      onToast('Không thể truy cập Camera trình duyệt. Hãy thử chọn ảnh từ máy.');
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const dataUrl = await fileToDataUrl(file);
      const multi = await scanMultipleQRsFromDataUrl(dataUrl);

      if (multi.length >= 2) {
        setScanResult(null);
        const mapped = multi.map((m) => {
          const parsed = parseScannedContent(m.raw, 'QR_CODE');
          onAddHistory({
            title: parsed.label,
            subtitle: parsed.summary,
            content: parsed.raw,
            kind: 'qr',
            category: parsed.category,
            source: 'scanned',
          });
          return { ...m, parsed, selected: true };
        });
        setMultiScanResults(mapped);
        onToast(`Phát hiện ${mapped.length} mã QR trong cùng một ảnh!`);
        return;
      }

      setMultiScanResults([]);
      if (multi.length === 1) {
        handleScanSuccess(multi[0].raw, 'QR_CODE');
        return;
      }

      // Fallback to Html5Qrcode for 1D barcodes (EAN-13, Code-128, etc.)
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

      onToast('Không tìm thấy mã QR/Barcode trong ảnh. Hãy thử chế độ Cắt lõi QR!');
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
            title: parsed.suggestedTitle || parsed.label,
            subtitle: parsed.suggestedSubtitle || parsed.summary,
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

  // Support Ctrl+V image paste directly in Scan & Crop tab
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const url = await fileToDataUrl(file);
            setSubMode('crop');
            loadImageForCoreExtractor(url);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadImageForCoreExtractor]);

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
    <>
      {/* Native MLKit Transparent Camera Overlay (Android) */}
      {nativeScanning && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-between bg-transparent p-4 safe-top safe-bottom">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[#182030]/80 border border-[#475A80] px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm whitespace-nowrap shrink-0">
              Quét ML Kit HD
            </span>
            <div className="flex items-center gap-2">
              {torchAvailable && (
                <button
                  type="button"
                  onClick={handleToggleTorch}
                  className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold backdrop-blur-sm transition-colors ${
                    torchOn
                      ? 'border-[#3B82F6] bg-[#2563EB] text-white'
                      : 'border-[#475A80] bg-[#182030]/80 text-white'
                  }`}
                >
                  {torchOn ? (
                    <Flashlight className="w-4 h-4 shrink-0" />
                  ) : (
                    <FlashlightOff className="w-4 h-4 shrink-0" />
                  )}
                  Đèn Flash
                </button>
              )}
              <button
                type="button"
                onClick={stopNativeScanner}
                className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full border border-[#475A80] bg-[#182030]/80 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm"
              >
                <X className="w-4 h-4 shrink-0" />
                Đóng
              </button>
            </div>
          </div>

          {/* Center Viewfinder Frame */}
          <div className="flex flex-col items-center justify-center pointer-events-none">
            <div className="relative h-64 w-64 rounded-2xl border border-white/25">
              <span className="absolute -top-0.5 -left-0.5 h-8 w-8 rounded-tl-2xl border-t-4 border-l-4 border-[#3B82F6]" />
              <span className="absolute -top-0.5 -right-0.5 h-8 w-8 rounded-tr-2xl border-t-4 border-r-4 border-[#3B82F6]" />
              <span className="absolute -bottom-0.5 -left-0.5 h-8 w-8 rounded-bl-2xl border-b-4 border-l-4 border-[#3B82F6]" />
              <span className="absolute -bottom-0.5 -right-0.5 h-8 w-8 rounded-br-2xl border-b-4 border-r-4 border-[#3B82F6]" />
            </div>
            <p className="mt-4 rounded-full bg-[#182030]/75 px-3.5 py-1 text-xs font-medium text-slate-200 backdrop-blur-sm">
              Đưa mã QR / CCCD / mã vạch vào giữa khung
            </p>
          </div>

          {/* Bottom Zoom Slider (1x - 3x) */}
          <div className="mx-auto w-full max-w-sm rounded-2xl border border-[#475A80] bg-[#182030]/85 px-4 py-3 backdrop-blur-sm space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-white">
              <span className="inline-flex items-center gap-1.5">
                <ZoomIn className="w-4 h-4 text-sky-300" />
                Thu phóng (Zoom)
              </span>
              <span className="text-sky-300">{zoomRatio.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={zoomBounds.min}
              max={zoomBounds.max}
              step={0.1}
              value={zoomRatio}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              className="w-full accent-[#2563EB]"
            />
          </div>
        </div>
      )}

      <div className="scanner-hide-when-active space-y-4 pb-4">
        <div id="qrmaster-file-reader-hidden" className="hidden" />

      {/* Sub-mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#475A80] bg-[#313F5B] p-1.5">
        <button
          type="button"
          onClick={() => setSubMode('scan')}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-all ${
            subMode === 'scan'
              ? 'bg-[#2563EB] text-white '
              : 'text-[#F1F5F9] hover:text-white hover:bg-[#222C40]'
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
              ? 'bg-[#2563EB] text-white '
              : 'text-[#F1F5F9] hover:text-white hover:bg-[#222C40]'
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
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#222C40] text-[#93C5FD]">
                <ScanLine className="w-5 h-5 duotone-icon" />
              </span>
              <p className="text-xs leading-relaxed text-[#F1F5F9]">
                Hỗ trợ quét QR Code (VietQR, Wi-Fi, vCard, URL...) và Mã vạch 1D (EAN-13, Code-128, UPC) qua Camera hoặc ảnh có sẵn.
              </p>
            </div>

            {webScanning && (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-2xl border-2 border-[#2563EB] bg-black aspect-[4/3]">
                  <video
                    ref={webVideoRef}
                    playsInline
                    muted
                    autoPlay
                    style={{
                      transform: webHasHardwareZoomRef.current
                        ? undefined
                        : `scale(${zoomRatio})`,
                    }}
                    className="h-full w-full object-cover transition-transform duration-150"
                  />
                  {/* Viewfinder overlay */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="relative h-48 w-48 rounded-2xl border border-white/25">
                      <span className="absolute -top-0.5 -left-0.5 h-6 w-6 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#3B82F6]" />
                      <span className="absolute -top-0.5 -right-0.5 h-6 w-6 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#3B82F6]" />
                      <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#3B82F6]" />
                      <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-[#3B82F6]" />
                    </div>
                  </div>
                </div>

                {/* Zoom (1x - 3x) & Torch Controls */}
                <div className="rounded-xl border border-[#475A80] bg-[#222C40] px-3 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <ZoomIn className="w-3.5 h-3.5 text-sky-300" />
                      Zoom: <strong className="text-sky-300">{zoomRatio.toFixed(1)}x</strong>
                    </span>
                    {torchAvailable && (
                      <button
                        type="button"
                        onClick={handleToggleTorch}
                        className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          torchOn
                            ? 'border-[#3B82F6] bg-[#2563EB] text-white'
                            : 'border-[#475A80] bg-[#182030] text-slate-200'
                        }`}
                      >
                        {torchOn ? (
                          <Flashlight className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <FlashlightOff className="w-3.5 h-3.5 shrink-0" />
                        )}
                        Đèn Flash
                      </button>
                    )}
                  </div>
                  <input
                    type="range"
                    min={zoomBounds.min}
                    max={zoomBounds.max}
                    step={0.1}
                    value={zoomRatio}
                    onChange={(e) => handleZoomChange(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </div>

                <button
                  type="button"
                  onClick={stopWebScanner}
                  className="w-full flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#475A80] bg-[#222C40] py-2.5 text-xs font-semibold text-white"
                >
                  <Square className="w-3.5 h-3.5 shrink-0 duotone-icon" />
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
                className="flex items-center justify-center gap-2 rounded-xl border border-[#475A80] bg-[#222C40] py-3 text-xs font-semibold text-white hover:border-[#3B82F6] transition-colors"
              >
                <ImageIcon className="w-4 h-4 text-[#60A5FA] duotone-icon" />
                Quét từ ảnh máy
              </button>
            </div>
          </div>

          {/* Multi-QR Batch Scan Results (>= 2 QRs detected in one image) */}
          {multiScanResults.length >= 2 && (
            <div className="fintech-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Layers className="w-4 h-4 text-[#60A5FA] duotone-icon" />
                  Phát hiện {multiScanResults.length} mã QR trong ảnh
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const drafts = multiScanResults.map((m) => ({
                      title: m.parsed.suggestedTitle || m.parsed.summary || m.parsed.label,
                      subtitle: m.parsed.suggestedSubtitle || m.parsed.summary || m.raw,
                      content: m.raw,
                      kind: 'qr' as const,
                      category: m.parsed.category,
                      croppedPreviewUrl: m.croppedCorePng,
                      source: 'scanned' as const,
                    }));
                    onSaveMultipleToVault?.(drafts);
                    setMultiScanResults([]);
                  }}
                  className="fintech-btn-primary rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  Lưu tất cả ({multiScanResults.length})
                </button>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {multiScanResults.map((item) => (
                  <label
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-[#475A80] bg-[#222C40] p-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setMultiScanResults((prev) =>
                          prev.map((x) =>
                            x.id === item.id ? { ...x, selected: e.target.checked } : x
                          )
                        )
                      }
                      className="h-4 w-4 accent-[#2563EB] shrink-0"
                    />
                    <img
                      src={item.croppedCorePng}
                      alt={item.parsed.label}
                      className="w-12 h-12 rounded-lg bg-[#222C40] p-0.5 border border-[#475A80] shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">
                        {item.parsed.label}: {item.parsed.summary}
                      </p>
                      <p className="text-[11px] text-[#F1F5F9] truncate">
                        {item.raw}
                      </p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!multiScanResults.some((x) => x.selected)}
                  onClick={() => {
                    const selected = multiScanResults.filter((x) => x.selected);
                    onSaveMultipleToVault?.(
                      selected.map((m) => ({
                        title: m.parsed.suggestedTitle || m.parsed.summary || m.parsed.label,
                        subtitle: m.parsed.suggestedSubtitle || m.parsed.summary || m.raw,
                        content: m.raw,
                        kind: 'qr' as const,
                        category: m.parsed.category,
                        croppedPreviewUrl: m.croppedCorePng,
                        source: 'scanned' as const,
                      }))
                    );
                    setMultiScanResults([]);
                  }}
                  className="flex-1 rounded-xl border border-[#4F648E] bg-[#222C40] py-2 text-xs font-semibold text-[#93C5FD] disabled:opacity-40"
                >
                  Lưu mục đã chọn ({multiScanResults.filter((x) => x.selected).length})
                </button>
                <button
                  type="button"
                  onClick={() => setMultiScanResults([])}
                  className="rounded-xl border border-[#475A80] px-4 py-2 text-xs font-semibold text-[#F1F5F9]"
                >
                  Đóng
                </button>
              </div>
            </div>
          )}

          {scanResult && (
            <div className="fintech-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#4F648E] bg-[#222C40] px-2.5 py-1 text-xs font-semibold text-[#93C5FD]">
                  <CheckCircle2 className="w-3.5 h-3.5 duotone-icon" />
                  {scanResult.label}
                </span>
                <span className="whitespace-nowrap shrink-0 rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                  {scanFormat}
                </span>
              </div>

              <div className="rounded-xl border border-[#475A80] bg-[#222C40] p-3.5 space-y-2">
                {Object.entries(scanResult.fields).map(([k, v]) => (
                  <div key={k} className="text-xs">
                    <span className="font-semibold text-[#F1F5F9]">{k}: </span>
                    <span className="text-white break-all">{v}</span>
                  </div>
                ))}
              </div>

              {/* EMVCo VietQR Structure Analyzer Card */}
              {scanResult.category === 'vietqr' && (() => {
                const emv = parseVietQRPayload(scanResult.raw);
                if (!emv) return null;
                return (
                  <div className="rounded-xl border border-[#4F648E] bg-[#222C40] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#93C5FD]">
                        Chi tiết cấu trúc EMVCo
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          emv.crcValid
                            ? 'bg-blue-400/20 text-blue-200'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {emv.crcValid
                          ? `✓ CRC-16 Hợp lệ (${emv.crcProvided})`
                          : `⚠ Lỗi toàn vẹn CRC-16 (${emv.crcProvided} ≠ ${emv.crcComputed})`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <div>
                        <span className="text-[#F1F5F9]">Ngân hàng: </span>
                        <strong className="text-white">{emv.bankName}</strong>
                      </div>
                      <div>
                        <span className="text-[#F1F5F9]">Mã BIN: </span>
                        <strong className="text-white">{emv.bankBin}</strong>
                      </div>
                      <div>
                        <span className="text-[#F1F5F9]">STK: </span>
                        <strong className="text-white">{emv.accountNumber}</strong>
                      </div>
                      <div>
                        <span className="text-[#F1F5F9]">Số tiền: </span>
                        <strong className="text-white">
                          {emv.amount ? `${Number(emv.amount).toLocaleString('vi-VN')} đ` : 'Không cố định'}
                        </strong>
                      </div>
                      {emv.description && (
                        <div className="col-span-2">
                          <span className="text-[#F1F5F9]">Nội dung: </span>
                          <strong className="text-white">{emv.description}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Quishing Guard URL Safety Card */}
              {scanResult.category === 'url' && (() => {
                const report = inspectUrlSafety(scanResult.raw);
                return (
                  <div
                    className={`rounded-xl border p-3 space-y-1.5 ${
                      report.level === 'safe'
                        ? 'border-[#4F648E] bg-[#222C40]'
                        : 'border-rose-400/50 bg-rose-500/15'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {report.level === 'safe' ? (
                        <>
                          <ShieldCheck className="w-4 h-4 text-[#93C5FD]" />
                          <span className="text-[#93C5FD]">
                            Quishing Guard: Liên kết HTTPS an toàn cơ bản
                          </span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-4 h-4 shrink-0 text-rose-300" />
                          <span className="text-rose-200">
                            Cảnh báo liên kết — Kiểm tra kỹ trước khi mở!
                          </span>
                        </>
                      )}
                    </div>
                    {report.warnings.length > 0 && (
                      <ul className="list-disc pl-5 text-[11px] text-rose-200 space-y-0.5">
                        {report.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })()}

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
                  className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 rounded-xl border border-[#475A80] bg-[#222C40] py-2.5 text-xs font-semibold text-white hover:border-[#3B82F6]"
                >
                  <Copy className="w-3.5 h-3.5 text-[#60A5FA] duotone-icon" />
                  Sao chép
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onSaveToVault({
                      title: scanResult.suggestedTitle || scanResult.summary || scanResult.label,
                      subtitle: scanResult.suggestedSubtitle || scanResult.summary || scanResult.raw,
                      content: scanResult.raw,
                      kind: scanResult.category === 'barcode' ? 'barcode' : 'qr',
                      category: scanResult.category,
                      source: 'scanned',
                    })
                  }
                  className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#4F648E] bg-[#222C40] py-2.5 text-xs font-semibold text-white hover:border-[#3B82F6]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 shrink-0 text-sky-300 duotone-icon" />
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
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-sky-300">
                <Crop className="w-5 h-5 duotone-icon" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Cắt lõi QR tự động
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#F1F5F9]">
                  Tự động nhận diện khung mã QR, nắn thẳng và cắt sạch viền thừa.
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
                <Upload className="w-4 h-4 shrink-0 duotone-icon" />
                {extracting
                  ? 'Đang cắt lõi QR...'
                  : sourceImgUrl
                  ? 'Chọn ảnh QR khác'
                  : 'Chọn ảnh QR từ thiết bị'}
              </button>

              {sourceImgUrl && (
                <button
                  type="button"
                  onClick={() => setShowManualAdjust((v) => !v)}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-semibold transition-colors ${
                    showManualAdjust
                      ? 'border-[#2563EB] bg-[#222C40] text-[#93C5FD]'
                      : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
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
                <span className="text-xs font-bold text-white">
                  Chỉnh khung thủ công
                </span>
                <span
                  className={`whitespace-nowrap shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    autoDetected
                      ? 'bg-[#222C40] text-[#93C5FD] border border-[#4F648E]'
                      : 'bg-slate-800 text-slate-200 border border-slate-600'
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
                className="relative mx-auto w-full max-w-[340px] select-none touch-none overflow-hidden rounded-xl border border-[#475A80] bg-[#222C40]"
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
                  className="absolute border-2 border-[#3B82F6] bg-white/10 cursor-move"
                >
                  <div className="absolute -top-1 -left-1 h-3.5 w-3.5 border-t-4 border-l-4 border-[#60A5FA]" />
                  <div className="absolute -top-1 -right-1 h-3.5 w-3.5 border-t-4 border-r-4 border-[#60A5FA]" />
                  <div className="absolute -bottom-1 -left-1 h-3.5 w-3.5 border-b-4 border-l-4 border-[#60A5FA]" />
                  <div
                    onPointerDown={(e) => startDrag(e, 'resize')}
                    className="absolute -bottom-2 -right-2 h-6 w-6 rounded-full bg-[#1E3A8A] border-2 border-[#60A5FA] cursor-nwse-resize "
                    title="Kéo để đổi kích thước"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#F1F5F9]">
                  <span>Kích thước khung cắt</span>
                  <span className="font-semibold text-[#93C5FD]">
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

                <div className="flex items-center justify-between text-[11px] font-medium text-[#F1F5F9]">
                  <span>Vùng trắng an toàn (Quiet Zone)</span>
                  <span className="font-semibold text-[#93C5FD]">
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
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  2 Phiên bản Lõi QR
                </span>
                {decodedCoreText && (
                  <span className="rounded-full bg-[#222C40] border border-[#4F648E] px-2.5 py-0.5 text-[11px] font-semibold text-[#93C5FD]">
                    ✓ Đã giải mã & nắn thẳng
                  </span>
                )}
              </div>

              {decodedCoreText && (() => {
                const parsed = parseScannedContent(decodedCoreText);
                const line1 = parsed.suggestedTitle || parsed.label;
                const line2 = parsed.suggestedSubtitle || parsed.summary;
                return (
                  <div className="rounded-xl border border-[#475A80] bg-[#222C40] px-3.5 py-2.5 text-center space-y-0.5">
                    <p className="text-sm font-bold text-white truncate">
                      {line1}
                    </p>
                    <p
                      className={`text-xs ${
                        /^https?:\/\//i.test(line2)
                          ? 'text-slate-300 break-all line-clamp-2'
                          : 'font-mono font-semibold text-sky-300 whitespace-nowrap overflow-x-auto no-scrollbar'
                      }`}
                    >
                      {line2}
                    </p>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Cropped & Deskewed Core */}
                <div className="rounded-2xl border border-[#475A80] bg-[#222C40] p-3.5 flex flex-col items-center">
                  <span className="text-[11px] font-semibold text-[#F1F5F9] mb-2">
                    1. Lõi cắt trực tiếp
                  </span>
                  {croppedPng && (
                    <img
                      src={croppedPng}
                      alt="Cropped Core"
                      className="w-44 h-44 object-contain rounded-xl bg-[#222C40] border border-[#475A80] "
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
                      className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-[#475A80] bg-[#222C40] py-2 text-xs font-semibold text-white hover:border-[#3B82F6]"
                    >
                      <Download className="w-3.5 h-3.5 text-[#60A5FA]" />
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
                      className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-[#475A80] bg-[#222C40] py-2 text-xs font-semibold text-white hover:border-[#3B82F6]"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#93C5FD]" />
                      Chia sẻ
                    </button>
                  </div>
                </div>

                {/* 2. Vector Re-rendered Core */}
                <div className="rounded-2xl border border-[#475A80] bg-[#222C40] p-3.5 flex flex-col items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#F1F5F9] mb-2">
                    2. Lõi tái tạo siêu nét
                  </span>
                  {rerenderedPng ? (
                    <img
                      src={rerenderedPng}
                      alt="Vector Re-rendered QR"
                      className="w-44 h-44 object-contain rounded-xl bg-[#222C40] border border-[#475A80] "
                    />
                  ) : (
                    <div className="w-44 h-44 rounded-xl border border-dashed border-[#475A80] bg-[#222C40] flex flex-col items-center justify-center p-3 text-center">
                      <Sparkles className="w-6 h-6 text-sky-300 mb-1.5 duotone-icon" />
                      <span className="text-[11px] text-[#F1F5F9]">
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
                        className="flex items-center justify-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] py-2 text-[11px] font-semibold text-white"
                      >
                        <Download className="w-3 h-3 text-[#60A5FA]" />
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
                        className="flex items-center justify-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] py-2 text-[11px] font-semibold text-white"
                      >
                        <FileCode2 className="w-3 h-3 text-[#60A5FA]" />
                        SVG
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = parseScannedContent(decodedCoreText);
                          onSaveToVault({
                            title: parsed.suggestedTitle || parsed.summary || parsed.label,
                            subtitle: parsed.suggestedSubtitle || parsed.summary || decodedCoreText,
                            content: decodedCoreText,
                            kind: 'qr',
                            category: parsed.category,
                            source: 'cropped',
                          });
                        }}
                        className="flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-slate-600 bg-slate-800 py-2 text-[11px] font-semibold text-slate-200 hover:border-[#3B82F6]"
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
    </>
  );
};
