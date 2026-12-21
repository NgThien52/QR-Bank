import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  Archive,
  Barcode,
  BookmarkPlus,
  CalendarDays,
  CheckCircle2,
  ClipboardPaste,
  CloudUpload,
  Contact,
  CreditCard,
  Download,
  FileCode2,
  ImagePlus,
  Landmark,
  Layers,
  Link2,
  LocateFixed,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  PackageCheck,
  Phone,
  QrCode,
  Share2,
  Share,
  SlidersHorizontal,
  Trash2,
  Wifi,
} from 'lucide-react';
import type {
  BarcodeFormat,
  DotStyle,
  ErrorCorrectionLevel,
  QRCategory,
  QRStyleOptions,
  SavedCodeItem,
  SocialPlatform,
} from '../types';
import { VIETNAM_BANKS, generateVietQRPayload } from '../utils/vietqr';
import { buildVCardPayload, buildWifiPayload } from '../utils/parser';
import {
  SOCIAL_PLATFORMS,
  buildEventPayload,
  buildGeoPayload,
  buildProductPayload,
  buildSocialPayload,
  getSocialLogoDataUrl,
  parseBatchLines,
  parseGoogleMapsCoords,
} from '../utils/qrGenerators';
import {
  DEFAULT_QR_STYLE,
  renderBarcodeOutputs,
  renderQRToPngDataUrl,
  renderQRToSvgString,
} from '../utils/qrRenderer';
import { checkQRScannability, type ScannabilityReport } from '../utils/scannability';
import { CardExporterModal } from './CardExporterModal';
import {
  pasteFromClipboard,
  saveDataUrlAsFile,
  saveTextAsFile,
  shareImageDataUrl,
} from '../utils/native';

interface CreateTabProps {
  privacyMode?: boolean;
  incomingSharedText?: string | null;
  onClearIncomingSharedText?: () => void;
  onSaveToVault: (draft: Omit<SavedCodeItem, 'id' | 'createdAt' | 'folderId' | 'pinned'>) => void;
  onAddHistory: (item: Omit<SavedCodeItem, 'id' | 'createdAt'>) => void;
  onToast: (msg: string) => void;
}

const CATEGORIES: {
  id: QRCategory;
  label: string;
  icon: React.FC<{ className?: string }>;
  hoverTint: string;
  iconTint: string;
}[] = [
  {
    id: 'url',
    label: 'URL / Text',
    icon: Link2,
    hoverTint: 'hover:border-sky-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-sky-400/20 text-sky-300 opacity-100',
  },
  {
    id: 'vietqr',
    label: 'VietQR',
    icon: Landmark,
    hoverTint: 'hover:border-emerald-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-emerald-400/20 text-emerald-300 opacity-100',
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    icon: Wifi,
    hoverTint: 'hover:border-indigo-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-indigo-400/20 text-indigo-300 opacity-100',
  },
  {
    id: 'vcard',
    label: 'Danh bạ',
    icon: Contact,
    hoverTint: 'hover:border-amber-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-amber-400/20 text-amber-300 opacity-100',
  },
  {
    id: 'event',
    label: 'Sự kiện',
    icon: CalendarDays,
    hoverTint: 'hover:border-fuchsia-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-fuchsia-400/20 text-fuchsia-300 opacity-100',
  },
  {
    id: 'geo',
    label: 'Vị trí',
    icon: MapPin,
    hoverTint: 'hover:border-orange-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-orange-400/20 text-orange-300 opacity-100',
  },
  {
    id: 'social',
    label: 'Mạng XH',
    icon: Share,
    hoverTint: 'hover:border-blue-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-blue-400/20 text-blue-300 opacity-100',
  },
  {
    id: 'product',
    label: 'Tem SP & BH',
    icon: PackageCheck,
    hoverTint: 'hover:border-lime-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-lime-400/20 text-lime-300 opacity-100',
  },
  {
    id: 'batch',
    label: 'Hàng loạt',
    icon: Layers,
    hoverTint: 'hover:border-purple-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-purple-400/20 text-purple-300 opacity-100',
  },
  {
    id: 'phone',
    label: 'Gọi điện',
    icon: Phone,
    hoverTint: 'hover:border-teal-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-teal-400/20 text-teal-300 opacity-100',
  },
  {
    id: 'sms',
    label: 'SMS',
    icon: MessageSquare,
    hoverTint: 'hover:border-violet-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-violet-400/20 text-violet-300 opacity-100',
  },
  {
    id: 'email',
    label: 'Email',
    icon: Mail,
    hoverTint: 'hover:border-rose-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-rose-400/20 text-rose-300 opacity-100',
  },
  {
    id: 'file',
    label: 'Tệp / Ảnh',
    icon: CloudUpload,
    hoverTint: 'hover:border-cyan-400/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-cyan-400/20 text-cyan-300 opacity-100',
  },
  {
    id: 'barcode',
    label: 'Mã vạch 1D',
    icon: Barcode,
    hoverTint: 'hover:border-slate-300/70 hover:bg-[#2C3A56]',
    iconTint: 'bg-white/10 text-slate-200 opacity-100',
  },
];

const COLOR_PRESETS = ['#1E3A8A', '#0F172A', '#1E3A8A', '#B45309', '#991B1B', '#4C1D95'];

export const CreateTab: React.FC<CreateTabProps> = ({
  privacyMode = false,
  incomingSharedText,
  onClearIncomingSharedText,
  onSaveToVault,
  onAddHistory,
  onToast,
}) => {
  const [category, setCategory] = useState<QRCategory>('vietqr');
  const [previewRevealed, setPreviewRevealed] = useState(false);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revealPreviewTemporarily = () => {
    setPreviewRevealed(true);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      setPreviewRevealed(false);
    }, 10000);
  };

  useEffect(() => {
    setPreviewRevealed(false);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, [privacyMode]);

  // Existing form states
  const [urlText, setUrlText] = useState('');
  const [bankBin, setBankBin] = useState(VIETNAM_BANKS[0].bin);
  const [bankSearch, setBankSearch] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [transferMemo, setTransferMemo] = useState('');

  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiSec, setWifiSec] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');

  const [vcName, setVcName] = useState('');
  const [vcPhone, setVcPhone] = useState('');
  const [vcEmail, setVcEmail] = useState('');
  const [vcWeb, setVcWeb] = useState('');
  const [vcAddr, setVcAddr] = useState('');

  const [phoneNum, setPhoneNum] = useState('');
  const [smsPhone, setSmsPhone] = useState('');
  const [smsBody, setSmsBody] = useState('');
  const [emailTo, setEmailTo] = useState('');
  const [emailSubj, setEmailSubj] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Upgraded Geo state
  const [geoLat, setGeoLat] = useState('10.7769');
  const [geoLng, setGeoLng] = useState('106.7009');
  const [geoLabel, setGeoLabel] = useState('');
  const [geoQuickPaste, setGeoQuickPaste] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);

  // Event (iCalendar VEVENT) state
  const [evTitle, setEvTitle] = useState('');
  const [evStart, setEvStart] = useState('2026-12-22T09:00');
  const [evEnd, setEvEnd] = useState('2026-12-22T11:00');
  const [evLocation, setEvLocation] = useState('');
  const [evNotes, setEvNotes] = useState('');

  // Social & Chat Deep Links state
  const [socialPlatform, setSocialPlatform] = useState<SocialPlatform>('zalo');
  const [socialHandle, setSocialHandle] = useState('');
  const [socialMsg, setSocialMsg] = useState('');
  const [socialAutoLogo, setSocialAutoLogo] = useState(true);

  // Product & Warranty Sticker state
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodWarrantyDate, setProdWarrantyDate] = useState('');
  const [prodNotes, setProdNotes] = useState('');
  const [prodAsBarcode, setProdAsBarcode] = useState(false);
  const [prodShowCaption, setProdShowCaption] = useState(true);

  // Batch QR state
  const [batchRaw, setBatchRaw] = useState('');
  const [batchPreviews, setBatchPreviews] = useState<
    { index: number; label: string; content: string; png: string }[]
  >([]);
  const [batchZipping, setBatchZipping] = useState(false);

  // File / Cloud state
  const [fileModeInfo, setFileModeInfo] = useState<string>('');
  const [fileDataUri, setFileDataUri] = useState<string>('');
  const [cloudUrl, setCloudUrl] = useState<string>('');

  // Barcode state
  const [barcodeFormat, setBarcodeFormat] = useState<BarcodeFormat>('CODE128');
  const [barcodeValue, setBarcodeValue] = useState('QRBANK-2026');

  // Style customization
  const [showStyle, setShowStyle] = useState(false);
  const [style, setStyle] = useState<QRStyleOptions>(DEFAULT_QR_STYLE);

  // Rendered outputs
  const [previewPng, setPreviewPng] = useState<string>('');
  const [previewSvg, setPreviewSvg] = useState<string>('');
  const [renderError, setRenderError] = useState<string>('');
  const [scannability, setScannability] = useState<ScannabilityReport | null>(null);
  const [cardExporterOpen, setCardExporterOpen] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle incoming Android Share Target text/link
  useEffect(() => {
    if (incomingSharedText) {
      setCategory('url');
      setUrlText(incomingSharedText);
      onClearIncomingSharedText?.();
    }
  }, [incomingSharedText, onClearIncomingSharedText]);

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return VIETNAM_BANKS;
    return VIETNAM_BANKS.filter(
      (b) =>
        b.shortName.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.bin.includes(q) ||
        b.name.toLowerCase().includes(q)
    );
  }, [bankSearch]);

  const handlePasteTo = async (setter: (val: string) => void, transform?: (v: string) => string) => {
    const text = await pasteFromClipboard();
    if (!text) {
      onToast('Clipboard trống hoặc trình duyệt chưa cấp quyền dán');
      return;
    }
    setter(transform ? transform(text) : text);
    onToast('Đã dán từ Clipboard');
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      onToast('Thiết bị không hỗ trợ định vị GPS');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLat(pos.coords.latitude.toFixed(6));
        setGeoLng(pos.coords.longitude.toFixed(6));
        setLocatingGps(false);
        onToast('Đã lấy tọa độ GPS hiện tại!');
      },
      () => {
        setLocatingGps(false);
        onToast('Không thể lấy vị trí. Vui lòng cấp quyền vị trí.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Effective QR style (injects social platform vector logo if enabled)
  const effectiveStyle = useMemo<QRStyleOptions>(() => {
    if (category === 'social' && socialAutoLogo) {
      return {
        ...style,
        logoDataUrl: getSocialLogoDataUrl(socialPlatform),
        errorCorrection: 'H',
      };
    }
    return style;
  }, [category, socialAutoLogo, socialPlatform, style]);

  // Is current mode rendering a 1D barcode?
  const isBarcodeOutput =
    category === 'barcode' || (category === 'product' && prodAsBarcode);

  // Caption for product sticker
  const activeCaption = useMemo(() => {
    if (category !== 'product' || !prodShowCaption) return undefined;
    const parts = [prodName.trim(), prodSku.trim()].filter(Boolean);
    return parts.join(' • ') || undefined;
  }, [category, prodShowCaption, prodName, prodSku]);

  // Compute payload string
  const payload = useMemo(() => {
    switch (category) {
      case 'url':
      case 'text':
        return urlText.trim();
      case 'vietqr':
        return generateVietQRPayload({
          bankBin,
          accountNumber,
          amount,
          description: transferMemo,
        });
      case 'wifi':
        return wifiSsid.trim() ? buildWifiPayload(wifiSsid.trim(), wifiPass, wifiSec) : '';
      case 'vcard':
        return vcName.trim() || vcPhone.trim()
          ? buildVCardPayload({
              fullName: vcName,
              phone: vcPhone,
              email: vcEmail,
              website: vcWeb,
              address: vcAddr,
            })
          : '';
      case 'event':
        return buildEventPayload({
          title: evTitle,
          start: evStart,
          end: evEnd,
          location: evLocation,
          description: evNotes,
        });
      case 'geo':
        return buildGeoPayload(geoLat, geoLng, geoLabel);
      case 'social':
        return buildSocialPayload(socialPlatform, socialHandle, socialMsg);
      case 'product':
        if (prodAsBarcode) {
          return prodSku.trim();
        }
        return buildProductPayload({
          productName: prodName,
          sku: prodSku,
          warrantyDate: prodWarrantyDate,
          notes: prodNotes,
        });
      case 'phone':
        return phoneNum.trim() ? `tel:${phoneNum.trim()}` : '';
      case 'sms':
        return smsPhone.trim() ? `smsto:${smsPhone.trim()}:${smsBody.trim()}` : '';
      case 'email': {
        if (!emailTo.trim()) return '';
        const q = new URLSearchParams();
        if (emailSubj.trim()) q.set('subject', emailSubj.trim());
        if (emailBody.trim()) q.set('body', emailBody.trim());
        const qs = q.toString();
        return `mailto:${emailTo.trim()}${qs ? `?${qs}` : ''}`;
      }
      case 'file':
        return fileDataUri || cloudUrl.trim();
      case 'barcode':
        return barcodeValue.trim();
      default:
        return '';
    }
  }, [
    category,
    urlText,
    bankBin,
    accountNumber,
    amount,
    transferMemo,
    wifiSsid,
    wifiPass,
    wifiSec,
    vcName,
    vcPhone,
    vcEmail,
    vcWeb,
    vcAddr,
    evTitle,
    evStart,
    evEnd,
    evLocation,
    evNotes,
    geoLat,
    geoLng,
    geoLabel,
    socialPlatform,
    socialHandle,
    socialMsg,
    prodName,
    prodSku,
    prodWarrantyDate,
    prodNotes,
    prodAsBarcode,
    phoneNum,
    smsPhone,
    smsBody,
    emailTo,
    emailSubj,
    emailBody,
    fileDataUri,
    cloudUrl,
    barcodeValue,
  ]);

  const suggestedTitle = useMemo(() => {
    switch (category) {
      case 'vietqr': {
        const b = VIETNAM_BANKS.find((x) => x.bin === bankBin);
        return `${b?.shortName || 'VietQR'} - ${accountNumber || 'STK'}`;
      }
      case 'wifi':
        return `Wi-Fi: ${wifiSsid || 'Không tên'}`;
      case 'vcard':
        return vcName || vcPhone || 'Danh bạ mới';
      case 'event':
        return evTitle || 'Sự kiện lịch';
      case 'geo':
        return geoLabel || `GPS ${geoLat}, ${geoLng}`;
      case 'social': {
        const meta = SOCIAL_PLATFORMS.find((p) => p.id === socialPlatform);
        return `${meta?.name || 'MXH'}: ${socialHandle || 'Link'}`;
      }
      case 'product':
        return prodName || prodSku || 'Tem sản phẩm';
      case 'phone':
        return `Gọi ${phoneNum}`;
      case 'sms':
        return `SMS ${smsPhone}`;
      case 'email':
        return `Email ${emailTo}`;
      case 'file':
        return fileDataUri ? 'Tệp Offline (Data URI)' : 'Liên kết tệp đám mây';
      case 'barcode':
        return `${barcodeFormat}: ${barcodeValue}`;
      default:
        return urlText.slice(0, 40) || 'Mã QR mới';
    }
  }, [
    category,
    bankBin,
    accountNumber,
    wifiSsid,
    vcName,
    vcPhone,
    evTitle,
    geoLabel,
    geoLat,
    geoLng,
    socialPlatform,
    socialHandle,
    prodName,
    prodSku,
    phoneNum,
    smsPhone,
    emailTo,
    fileDataUri,
    barcodeFormat,
    barcodeValue,
    urlText,
  ]);

  // Live render single QR or Barcode
  useEffect(() => {
    if (category === 'batch') return;
    let cancelled = false;
    if (!payload) {
      setPreviewPng('');
      setPreviewSvg('');
      setRenderError('');
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setRenderError('');
        if (isBarcodeOutput) {
          const fmt = category === 'product' ? 'CODE128' : barcodeFormat;
          const out = renderBarcodeOutputs(
            payload,
            fmt,
            effectiveStyle.fgColor,
            effectiveStyle.bgColor,
            activeCaption
          );
          if (!cancelled) {
            setPreviewPng(out.pngDataUrl);
            setPreviewSvg(out.svgString);
          }
        } else {
          const png = await renderQRToPngDataUrl(
            payload,
            effectiveStyle,
            1024,
            activeCaption
          );
          const svg = renderQRToSvgString(
            payload,
            effectiveStyle,
            1024,
            activeCaption
          );
          if (!cancelled) {
            setPreviewPng(png);
            setPreviewSvg(svg);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewPng('');
          setPreviewSvg('');
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Dữ liệu không hợp lệ cho định dạng đã chọn.'
          );
        }
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [payload, category, isBarcodeOutput, barcodeFormat, effectiveStyle, activeCaption]);

  // Live Scannability Checker (Contrast Ratio + jsQR verification)
  useEffect(() => {
    if (!previewPng || isBarcodeOutput || category === 'batch') {
      setScannability(null);
      return;
    }
    let cancelled = false;
    checkQRScannability(
      previewPng,
      effectiveStyle.fgColor || '#0A0A0D',
      effectiveStyle.bgColor || '#FFFFFF'
    ).then((report) => {
      if (!cancelled) setScannability(report);
    });
    return () => {
      cancelled = true;
    };
  }, [previewPng, isBarcodeOutput, category, effectiveStyle.fgColor, effectiveStyle.bgColor]);

  // Live render Batch QR previews
  const batchEntries = useMemo(() => parseBatchLines(batchRaw), [batchRaw]);

  useEffect(() => {
    if (category !== 'batch') return;
    let cancelled = false;
    if (batchEntries.length === 0) {
      setBatchPreviews([]);
      return;
    }

    const timer = setTimeout(async () => {
      const results: { index: number; label: string; content: string; png: string }[] = [];
      for (const item of batchEntries.slice(0, 100)) {
        try {
          const png = await renderQRToPngDataUrl(item.content, style, 512);
          if (cancelled) return;
          results.push({ ...item, png });
        } catch {
          // Skip invalid lines
        }
      }
      if (!cancelled) setBatchPreviews(results);
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [category, batchEntries, style]);

  const handleDownloadBatchZip = async () => {
    if (batchEntries.length === 0) return;
    setBatchZipping(true);
    try {
      const zip = new JSZip();
      const usedNames = new Map<string, number>();

      for (const entry of batchEntries) {
        const png = await renderQRToPngDataUrl(entry.content, style, 1024);
        const base64 = png.split(',')[1];
        const safeBase =
          entry.label.replace(/[^a-zA-Z0-9_\-\u00C0-\u1EF9]+/g, '_').slice(0, 40) ||
          `QR_${entry.index}`;
        const count = usedNames.get(safeBase) || 0;
        usedNames.set(safeBase, count + 1);
        const fileName = count === 0 ? `${safeBase}.png` : `${safeBase}_${count + 1}.png`;
        zip.file(fileName, base64, { base64: true });
      }

      const zipBase64 = await zip.generateAsync({ type: 'base64' });
      const dataUrl = `data:application/zip;base64,${zipBase64}`;
      const res = await saveDataUrlAsFile(dataUrl, `QRBank_Batch_${Date.now()}.zip`);
      onToast(res.message);
    } catch {
      onToast('Không thể tạo file ZIP hàng loạt.');
    } finally {
      setBatchZipping(false);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size <= 2048) {
      const reader = new FileReader();
      reader.onload = () => {
        const uri = typeof reader.result === 'string' ? reader.result : '';
        setFileDataUri(uri);
        setCloudUrl('');
        setFileModeInfo(
          `Đã mã hóa trực tiếp tệp "${file.name}" (${file.size} bytes) dạng Data URI offline.`
        );
      };
      reader.readAsDataURL(file);
    } else {
      setFileDataUri('');
      setFileModeInfo(
        `Tệp "${file.name}" nặng ${(file.size / 1024).toFixed(1)} KB (> 2 KB). Hãy tải tệp lên Google Drive / Firebase Storage rồi dán đường dẫn chia sẻ vào ô bên dưới.`
      );
    }
    e.target.value = '';
  };

  const handleLogoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const uri = typeof reader.result === 'string' ? reader.result : '';
      setStyle((prev) => ({
        ...prev,
        logoDataUrl: uri,
        errorCorrection: 'H',
      }));
      onToast('Đã chèn logo và tự động bật sửa lỗi mức H');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const recordCreationHistory = () => {
    if (!payload) return;
    onAddHistory({
      title: suggestedTitle,
      subtitle: payload.slice(0, 60),
      content: payload,
      kind: isBarcodeOutput ? 'barcode' : 'qr',
      category,
      barcodeFormat: isBarcodeOutput
        ? category === 'product'
          ? 'CODE128'
          : barcodeFormat
        : undefined,
      style: isBarcodeOutput ? undefined : effectiveStyle,
      source: 'created',
    });
  };

  const handleExportPng = async () => {
    if (!previewPng) return;
    recordCreationHistory();
    const res = await saveDataUrlAsFile(previewPng, `qrbank_${Date.now()}.png`);
    onToast(res.message);
  };

  const handleExportSvg = async () => {
    if (!previewSvg) return;
    recordCreationHistory();
    const res = await saveTextAsFile(
      previewSvg,
      `qrbank_${Date.now()}.svg`,
      'image/svg+xml;charset=utf-8'
    );
    onToast(res.message);
  };

  const handleShare = async () => {
    if (!previewPng) return;
    recordCreationHistory();
    const msg = await shareImageDataUrl(previewPng, `qrbank_${Date.now()}.png`, suggestedTitle);
    onToast(msg);
  };

  const selectedSocialMeta = SOCIAL_PLATFORMS.find((p) => p.id === socialPlatform)!;

  return (
    <div className="space-y-4 pb-4">
      {/* Category Selector - Crisp 3-Column Grid */}
      <div className="grid grid-cols-3 gap-2 py-1">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`group flex items-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium whitespace-nowrap overflow-hidden transition-colors duration-150 ${
                active
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : `border-[#475A80] bg-[#222C40] text-white ${cat.hoverTint}`
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors opacity-100 ${
                  active ? 'bg-white/20 text-white' : cat.iconTint
                }`}
              >
                <Icon className="w-3.5 h-3.5 duotone-icon opacity-100" />
              </span>
              <span className="truncate">{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Input Form Card */}
      <div className="fintech-card p-4 sm:p-5 space-y-3.5">
        {category === 'url' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#F1F5F9]">
                Đường dẫn (URL) hoặc Văn bản tự do
              </label>
              <button
                type="button"
                onClick={() => handlePasteTo(setUrlText)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[11px] font-semibold text-[#93C5FD] hover:border-[#3B82F6]"
              >
                <ClipboardPaste className="w-3 h-3" />
                Dán nhanh
              </button>
            </div>
            <textarea
              rows={3}
              value={urlText}
              onChange={(e) => setUrlText(e.target.value)}
              placeholder="https://... hoặc nhập văn bản bất kỳ"
              className="fintech-input"
            />
          </div>
        )}

        {category === 'vietqr' && (
          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-semibold text-[#F1F5F9] whitespace-nowrap truncate">
                  Ngân hàng thụ hưởng
                </label>
                <span className="whitespace-nowrap shrink-0 rounded-md bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FBBF24]">
                  EMVCo
                </span>
              </div>
              <input
                type="text"
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Tìm nhanh tên ngân hàng hoặc mã BIN..."
                className="fintech-input mb-2"
              />
              <select
                value={bankBin}
                onChange={(e) => setBankBin(e.target.value)}
                className="fintech-input"
              >
                {filteredBanks.map((bank) => (
                  <option key={bank.bin} value={bank.bin}>
                    {bank.shortName} ({bank.code}) — BIN {bank.bin}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#F1F5F9]">
                  Số tài khoản *
                </label>
                <button
                  type="button"
                  onClick={() =>
                    handlePasteTo(setAccountNumber, (v) => v.replace(/\s+/g, ''))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[11px] font-semibold text-[#93C5FD] hover:border-[#3B82F6]"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  Dán STK
                </button>
              </div>
              <input
                type={privacyMode && !previewRevealed ? 'password' : 'text'}
                inputMode="numeric"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                onFocus={() => privacyMode && !previewRevealed && revealPreviewTemporarily()}
                placeholder="VD: 0123456789"
                className="fintech-input font-medium tracking-wide"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
                  Số tiền (VNĐ — tùy chọn)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="VD: 150000"
                  className="fintech-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
                  Nội dung chuyển khoản
                </label>
                <input
                  type="text"
                  value={transferMemo}
                  onChange={(e) => setTransferMemo(e.target.value)}
                  placeholder="VD: Thanh toan don hang"
                  className="fintech-input"
                />
              </div>
            </div>
          </div>
        )}

        {category === 'wifi' && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
                Tên mạng Wi-Fi (SSID) *
              </label>
              <input
                type="text"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                placeholder="VD: QRBank_5G"
                className="fintech-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
                Chuẩn bảo mật
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'WPA', label: 'WPA/WPA2' },
                    { id: 'WEP', label: 'WEP' },
                    { id: 'nopass', label: 'Không MK' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWifiSec(opt.id)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                      wifiSec === opt.id
                        ? 'border-[#2563EB] bg-[#2563EB] text-white '
                        : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9] hover:border-[#3B82F6]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {wifiSec !== 'nopass' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#F1F5F9]">
                    Mật khẩu Wi-Fi
                  </label>
                  <button
                    type="button"
                    onClick={() => handlePasteTo(setWifiPass)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[11px] font-semibold text-[#93C5FD] hover:border-[#3B82F6]"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    Dán MK
                  </button>
                </div>
                <input
                  type={privacyMode && !previewRevealed ? 'password' : 'text'}
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
                  onFocus={() => privacyMode && !previewRevealed && revealPreviewTemporarily()}
                  placeholder="Nhập mật khẩu mạng"
                  className="fintech-input"
                />
              </div>
            )}
          </div>
        )}

        {category === 'vcard' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={vcName}
              onChange={(e) => setVcName(e.target.value)}
              placeholder="Họ và tên *"
              className="fintech-input"
            />
            <input
              type="tel"
              value={vcPhone}
              onChange={(e) => setVcPhone(e.target.value)}
              placeholder="Số điện thoại"
              className="fintech-input"
            />
            <input
              type="email"
              value={vcEmail}
              onChange={(e) => setVcEmail(e.target.value)}
              placeholder="Email"
              className="fintech-input"
            />
            <input
              type="url"
              value={vcWeb}
              onChange={(e) => setVcWeb(e.target.value)}
              placeholder="Zalo / Website (https://...)"
              className="fintech-input"
            />
            <input
              type="text"
              value={vcAddr}
              onChange={(e) => setVcAddr(e.target.value)}
              placeholder="Địa chỉ"
              className="fintech-input sm:col-span-2"
            />
          </div>
        )}

        {/* 1. EVENT (iCalendar VEVENT) */}
        {category === 'event' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F1F5F9]">
                Sự kiện Lịch (Chuẩn iCalendar VEVENT)
              </span>
              <span className="rounded-md bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FBBF24]">
                Lưu thẳng vào Lịch
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                Tên sự kiện *
              </label>
              <input
                type="text"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="VD: Họp ra mắt sản phẩm QR Bank"
                className="fintech-input"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                  Thời gian bắt đầu *
                </label>
                <input
                  type="datetime-local"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="fintech-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                  Thời gian kết thúc *
                </label>
                <input
                  type="datetime-local"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="fintech-input"
                />
              </div>
            </div>
            <input
              type="text"
              value={evLocation}
              onChange={(e) => setEvLocation(e.target.value)}
              placeholder="Địa điểm (VD: Tòa nhà Bitexco, Q.1, TP.HCM)"
              className="fintech-input"
            />
            <textarea
              rows={2}
              value={evNotes}
              onChange={(e) => setEvNotes(e.target.value)}
              placeholder="Ghi chú sự kiện..."
              className="fintech-input"
            />
          </div>
        )}

        {/* 2. LOCATION & MAPS (Upgraded geo: URI) */}
        {category === 'geo' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={locatingGps}
                onClick={handleGetCurrentLocation}
                className="fintech-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {locatingGps ? 'Đang định vị...' : 'Lấy vị trí hiện tại'}
              </button>

              <button
                type="button"
                onClick={() =>
                  handlePasteTo((txt) => {
                    setGeoQuickPaste(txt);
                    const parsed = parseGoogleMapsCoords(txt);
                    if (parsed) {
                      setGeoLat(parsed.lat);
                      setGeoLng(parsed.lng);
                    }
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl border border-[#475A80] bg-[#222C40] px-3 py-2 text-xs font-semibold text-[#93C5FD] hover:border-[#3B82F6]"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Dán tọa độ / Maps
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                Dán nhanh tọa độ hoặc link Google Maps
              </label>
              <input
                type="text"
                value={geoQuickPaste}
                onChange={(e) => {
                  const val = e.target.value;
                  setGeoQuickPaste(val);
                  const parsed = parseGoogleMapsCoords(val);
                  if (parsed) {
                    setGeoLat(parsed.lat);
                    setGeoLng(parsed.lng);
                    onToast(`Đã tách tọa độ: ${parsed.lat}, ${parsed.lng}`);
                  }
                }}
                placeholder="VD: 10.7769, 106.7009 hoặc link https://maps.google.com/..."
                className="fintech-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                  Vĩ độ (Latitude)
                </label>
                <input
                  type="text"
                  value={geoLat}
                  onChange={(e) => setGeoLat(e.target.value)}
                  placeholder="10.7769"
                  className="fintech-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                  Kinh độ (Longitude)
                </label>
                <input
                  type="text"
                  value={geoLng}
                  onChange={(e) => setGeoLng(e.target.value)}
                  placeholder="106.7009"
                  className="fintech-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                Tên nhãn địa điểm (tùy chọn)
              </label>
              <input
                type="text"
                value={geoLabel}
                onChange={(e) => setGeoLabel(e.target.value)}
                placeholder="VD: Cửa hàng QR Bank Quận 1"
                className="fintech-input"
              />
            </div>
          </div>
        )}

        {/* 3. SOCIAL & CHAT DEEP LINKS */}
        {category === 'social' && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-2">
                Chọn nền tảng Mạng xã hội / Nhắn tin
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SOCIAL_PLATFORMS.map((p) => {
                  const active = socialPlatform === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSocialPlatform(p.id)}
                      className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? 'border-[#2563EB] bg-[#2563EB] text-white '
                          : 'border-[#475A80] bg-[#222C40] text-white hover:border-[#3B82F6]'
                      }`}
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#F1F5F9]">
                  {selectedSocialMeta.name} ID / Số điện thoại *
                </label>
                <button
                  type="button"
                  onClick={() => handlePasteTo(setSocialHandle)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[11px] font-semibold text-[#93C5FD] hover:border-[#3B82F6]"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  Dán nhanh
                </button>
              </div>
              <input
                type="text"
                value={socialHandle}
                onChange={(e) => setSocialHandle(e.target.value)}
                placeholder={selectedSocialMeta.placeholder}
                className="fintech-input"
              />
            </div>

            {selectedSocialMeta.supportsMessage && (
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                  Nội dung tin nhắn soạn sẵn (tùy chọn)
                </label>
                <input
                  type="text"
                  value={socialMsg}
                  onChange={(e) => setSocialMsg(e.target.value)}
                  placeholder="VD: Xin chào, tôi muốn tư vấn sản phẩm..."
                  className="fintech-input"
                />
              </div>
            )}

            <label className="flex items-center justify-between gap-3 rounded-xl border border-blue-400/50 bg-[#182030] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-sky-300">
                Tự động gắn icon vector {selectedSocialMeta.name} vào giữa mã QR
              </span>
              <input
                type="checkbox"
                checked={socialAutoLogo}
                onChange={(e) => setSocialAutoLogo(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#2563EB]"
              />
            </label>
          </div>
        )}

        {/* 4. PRODUCT & WARRANTY STICKER */}
        {category === 'product' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setProdAsBarcode(false)}
                className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                  !prodAsBarcode
                    ? 'border-[#2563EB] bg-[#2563EB] text-white '
                    : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
                }`}
              >
                Mã QR 2D (Đầy đủ thông tin)
              </button>
              <button
                type="button"
                onClick={() => setProdAsBarcode(true)}
                className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                  prodAsBarcode
                    ? 'border-[#2563EB] bg-[#2563EB] text-white '
                    : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
                }`}
              >
                Barcode 1D Code 128 (SKU)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Tên sản phẩm *"
                className="fintech-input"
              />
              <div className="relative">
                <input
                  type="text"
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="Mã SKU / Serial *"
                  className="fintech-input pr-16"
                />
                <button
                  type="button"
                  onClick={() => handlePasteTo(setProdSku)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[10px] font-semibold text-[#93C5FD]"
                >
                  Dán
                </button>
              </div>
            </div>

            {!prodAsBarcode && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                    Ngày kích hoạt / Hạn bảo hành
                  </label>
                  <input
                    type="date"
                    value={prodWarrantyDate}
                    onChange={(e) => setProdWarrantyDate(e.target.value)}
                    className="fintech-input"
                  />
                </div>
                <textarea
                  rows={2}
                  value={prodNotes}
                  onChange={(e) => setProdNotes(e.target.value)}
                  placeholder="Thông số kỹ thuật / Ghi chú bảo hành..."
                  className="fintech-input"
                />
              </>
            )}

            <label className="flex items-center justify-between rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-semibold text-[#FBBF24]">
                Hiển thị dòng chữ chú thích (caption) dưới mã để in tem
              </span>
              <input
                type="checkbox"
                checked={prodShowCaption}
                onChange={(e) => setProdShowCaption(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>
          </div>
        )}

        {/* 5. BATCH QR */}
        {category === 'batch' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#F1F5F9]">
                Danh sách mã (mỗi dòng 1 mã hoặc &quot;Tên nhãn | Nội dung&quot;)
              </label>
              <button
                type="button"
                onClick={() => handlePasteTo(setBatchRaw)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[11px] font-semibold text-[#93C5FD] hover:border-[#3B82F6]"
              >
                <ClipboardPaste className="w-3 h-3" />
                Dán danh sách
              </button>
            </div>
            <textarea
              rows={5}
              value={batchRaw}
              onChange={(e) => setBatchRaw(e.target.value)}
              placeholder={`Bàn 01 | https://qrbank.vn/menu/1\nBàn 02 | https://qrbank.vn/menu/2\nhttps://example.com`}
              className="fintech-input font-mono text-xs"
            />
            <div className="flex items-center justify-between text-xs text-[#F1F5F9]">
              <span>
                Đã nhận diện: <strong className="text-[#93C5FD]">{batchEntries.length}</strong> mã
              </span>
              <button
                type="button"
                disabled={batchEntries.length === 0 || batchZipping}
                onClick={handleDownloadBatchZip}
                className="fintech-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Archive className="w-3.5 h-3.5" />
                {batchZipping ? 'Đang nén ZIP...' : 'Tải tất cả (.ZIP)'}
              </button>
            </div>
          </div>
        )}

        {category === 'phone' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#F1F5F9]">
                Số điện thoại gọi nhanh (tel:)
              </label>
              <button
                type="button"
                onClick={() => handlePasteTo(setPhoneNum)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[11px] font-semibold text-[#93C5FD]"
              >
                <ClipboardPaste className="w-3 h-3" />
                Dán SĐT
              </button>
            </div>
            <input
              type="tel"
              value={phoneNum}
              onChange={(e) => setPhoneNum(e.target.value)}
              placeholder="VD: 0912345678"
              className="fintech-input"
            />
          </div>
        )}

        {category === 'sms' && (
          <div className="space-y-3">
            <input
              type="tel"
              value={smsPhone}
              onChange={(e) => setSmsPhone(e.target.value)}
              placeholder="Số điện thoại nhận SMS"
              className="fintech-input"
            />
            <textarea
              rows={2}
              value={smsBody}
              onChange={(e) => setSmsBody(e.target.value)}
              placeholder="Nội dung tin nhắn soạn sẵn..."
              className="fintech-input"
            />
          </div>
        )}

        {category === 'email' && (
          <div className="space-y-3">
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="Địa chỉ Email người nhận"
              className="fintech-input"
            />
            <input
              type="text"
              value={emailSubj}
              onChange={(e) => setEmailSubj(e.target.value)}
              placeholder="Tiêu đề Email"
              className="fintech-input"
            />
            <textarea
              rows={2}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              placeholder="Nội dung Email..."
              className="fintech-input"
            />
          </div>
        )}

        {category === 'file' && (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFilePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-blue-400/50 bg-[#182030] py-3 px-3 text-sm font-medium text-[#F8FAFC] hover:bg-blue-500/15 transition-colors"
            >
              <CloudUpload className="w-4 h-4 shrink-0 text-sky-300 duotone-icon" />
              <span>Chọn tệp từ thiết bị (≤ 2 KB nhúng Offline)</span>
            </button>
            {fileModeInfo && (
              <p className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/15 px-3 py-2 text-xs text-[#FDE68A]">
                {fileModeInfo}
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
                Hoặc dán liên kết Đám mây (Google Drive / Firebase Storage)
              </label>
              <input
                type="url"
                value={cloudUrl}
                onChange={(e) => {
                  setCloudUrl(e.target.value);
                  if (e.target.value) setFileDataUri('');
                }}
                placeholder="https://drive.google.com/file/d/..."
                className="fintech-input"
              />
            </div>
          </div>
        )}

        {category === 'barcode' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
                Chuẩn mã vạch 1D
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['CODE128', 'EAN13', 'UPC'] as BarcodeFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setBarcodeFormat(fmt);
                      if (fmt === 'EAN13' && !/^\d{12,13}$/.test(barcodeValue)) {
                        setBarcodeValue('8934563138165');
                      } else if (fmt === 'UPC' && !/^\d{11,12}$/.test(barcodeValue)) {
                        setBarcodeValue('012345678905');
                      }
                    }}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                      barcodeFormat === fmt
                        ? 'border-[#2563EB] bg-[#2563EB] text-white '
                        : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
                    }`}
                  >
                    {fmt === 'EAN13' ? 'EAN-13' : fmt === 'UPC' ? 'UPC-A' : 'CODE128'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
                Giá trị mã vạch
              </label>
              <input
                type="text"
                value={barcodeValue}
                onChange={(e) => setBarcodeValue(e.target.value)}
                placeholder={
                  barcodeFormat === 'EAN13'
                    ? '12 hoặc 13 chữ số'
                    : barcodeFormat === 'UPC'
                    ? '11 hoặc 12 chữ số'
                    : 'Nhập chữ hoặc số'
                }
                className="fintech-input"
              />
            </div>
          </div>
        )}
      </div>

      {/* Style Customization Accordion (QR & Batch modes) */}
      {!isBarcodeOutput && (
        <div className="fintech-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowStyle((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-3.5 text-sm font-semibold text-white hover:bg-[#222C40]/60 transition-colors"
          >
            <span className="flex items-center gap-2.5 text-left flex-1 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-sky-300">
                <SlidersHorizontal className="w-4 h-4 duotone-icon" />
              </span>
              <span className="truncate">Tùy biến màu sắc &amp; Logo</span>
            </span>
            <span className="whitespace-nowrap shrink-0 rounded-full border border-[#475A80] bg-[#222C40] px-2.5 py-0.5 text-[11px] font-medium text-[#F1F5F9]">
              {showStyle ? 'Thu gọn' : 'Mở rộng'}
            </span>
          </button>

          {showStyle && (
            <div className="border-t border-[#475A80] bg-[#222C40] p-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-2">
                  Màu điểm ảnh
                </label>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, fgColor: hex }))}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        style.fgColor === hex
                          ? 'border-[#F59E0B] ring-2 ring-[#F59E0B]/30 scale-110'
                          : 'border-white '
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={style.fgColor}
                    onChange={(e) => setStyle((s) => ({ ...s, fgColor: e.target.value }))}
                    className="h-7 w-9 cursor-pointer rounded-lg border border-[#475A80] bg-[#222C40] p-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-2">
                  Kiểu điểm ảnh
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'square', label: 'Vuông chuẩn' },
                      { id: 'rounded', label: 'Bo góc' },
                      { id: 'dots', label: 'Chấm tròn' },
                    ] as { id: DotStyle; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, dotStyle: opt.id }))}
                      className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                        style.dotStyle === opt.id
                          ? 'border-[#2563EB] bg-[#2563EB] text-white '
                          : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-[#F1F5F9]">
                    Mức sửa lỗi (Error Correction)
                  </label>
                  {effectiveStyle.logoDataUrl && (
                    <span className="rounded-md bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FBBF24]">
                      Tự động H (có logo)
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['L', 'M', 'Q', 'H'] as ErrorCorrectionLevel[]).map((lvl) => {
                    const effective = effectiveStyle.logoDataUrl
                      ? 'H'
                      : style.errorCorrection;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={Boolean(effectiveStyle.logoDataUrl)}
                        onClick={() => setStyle((s) => ({ ...s, errorCorrection: lvl }))}
                        className={`rounded-xl border py-1.5 text-xs font-bold transition-all ${
                          effective === lvl
                            ? 'border-[#2563EB] bg-[#1E3A8A] text-white'
                            : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9] disabled:opacity-50'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#F1F5F9] mb-2">
                  Logo ở giữa mã QR
                </label>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoPick}
                  className="hidden"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#475A80] bg-[#222C40] py-2 text-xs font-semibold text-white hover:border-[#3B82F6]"
                  >
                    <ImagePlus className="w-4 h-4 text-[#60A5FA] duotone-icon" />
                    Chọn ảnh logo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStyle((s) => ({
                        ...s,
                        logoDataUrl: './logo.png?v=2',
                        errorCorrection: 'H',
                      }));
                      onToast('Đã gắn logo QR Bank (Mức sửa lỗi H)');
                    }}
                    className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-2 text-xs font-semibold text-[#FBBF24] hover:bg-[#F59E0B]/15"
                  >
                    Logo app
                  </button>
                  {style.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, logoDataUrl: undefined }))}
                      className="rounded-xl border border-[#475A80] bg-[#222C40] px-2.5 py-2 text-[#F1F5F9] hover:text-red-600"
                      title="Xóa logo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Batch QR Grid Preview */}
      {category === 'batch' ? (
        <div className="fintech-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
              <Layers className="w-4 h-4 text-[#60A5FA] duotone-icon" />
              Xem trước hàng loạt ({batchPreviews.length})
            </span>
            {batchEntries.length > 100 && (
              <span className="text-[11px] text-[#FBBF24]">
                Hiển thị 100 mã đầu (ZIP tải đủ {batchEntries.length} mã)
              </span>
            )}
          </div>

          {batchPreviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#F1F5F9] bg-[#222C40] p-8 text-center">
              <Layers className="w-8 h-8 mx-auto text-[#CBD5E1] mb-2 duotone-icon" />
              <p className="text-xs text-[#F1F5F9]">
                Nhập hoặc dán danh sách nhiều dòng ở trên để tạo đồng loạt mã QR.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {batchPreviews.map((item) => (
                <div
                  key={`${item.index}_${item.label}`}
                  className="rounded-xl border border-[#475A80] bg-[#222C40] p-2.5 flex flex-col items-center text-center"
                >
                  <img
                    src={item.png}
                    alt={item.label}
                    className="w-28 h-28 object-contain rounded-lg bg-white p-1 border border-[#475A80]"
                  />
                  <span className="mt-1.5 text-xs font-bold text-white truncate w-full">
                    {item.label}
                  </span>
                  <span className="text-[10px] text-[#F1F5F9] truncate w-full">
                    {item.content}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Single Live Preview & Export Card with Stylized Viewfinder Corners */
        <div className="fintech-card p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
              <QrCode className="w-4 h-4 text-[#60A5FA] duotone-icon" />
              Xem trước trực tiếp
            </span>
            {previewPng && (
              <span className="rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FBBF24]">
                {isBarcodeOutput
                  ? category === 'product'
                    ? 'CODE128'
                    : barcodeFormat
                  : '1024 × 1024 px'}
              </span>
            )}
          </div>

          <div className="relative flex flex-col items-center justify-center rounded-2xl border border-[#475A80] bg-[#222C40] p-6 min-h-[260px]">
            <div className="relative p-3.5">
              <span className="pointer-events-none absolute top-0 left-0 h-6 w-6 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#2563EB]" />
              <span className="pointer-events-none absolute top-0 right-0 h-6 w-6 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#D97706]" />
              <span className="pointer-events-none absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#D97706]" />
              <span className="pointer-events-none absolute bottom-0 right-0 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-[#2563EB]" />

              {renderError ? (
                <p className="w-52 py-12 text-xs font-medium text-red-600 text-center">
                  {renderError}
                </p>
              ) : previewPng ? (
                <div
                  onClick={() => {
                    if (privacyMode && !previewRevealed) revealPreviewTemporarily();
                  }}
                  className={`relative overflow-hidden rounded-xl bg-white p-2.5 border border-[#475A80] ${
                    privacyMode && !previewRevealed ? 'cursor-pointer' : ''
                  }`}
                >
                  <img
                    src={previewPng}
                    alt="QR Preview"
                    className={`w-52 max-w-full h-auto transition-all duration-200 ${
                      privacyMode && !previewRevealed ? 'blur-md scale-95 select-none' : ''
                    }`}
                  />
                  {privacyMode && !previewRevealed && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1B2436]/55 backdrop-blur-[2px]">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#222C40]/90 border border-[#4F648E] text-white">
                        <Lock className="w-5 h-5" />
                      </span>
                      <span className="mt-2 rounded-full bg-[#222C40]/90 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                        Chạm để xem mã
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-52 h-52 rounded-xl border border-dashed border-[#F1F5F9] bg-[#222C40] flex flex-col items-center justify-center p-4 text-center">
                  <QrCode className="w-8 h-8 text-[#CBD5E1] mb-2 duotone-icon" />
                  <p className="text-xs text-[#F1F5F9]">
                    Nhập thông tin ở trên để sinh mã tự động
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Live Scannability Checker Badge */}
          {scannability && (
            <div
              className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                scannability.status === 'good'
                  ? 'border-[#4F648E] bg-[#222C40] text-[#93C5FD]'
                  : 'border-amber-400/40 bg-amber-400/15 text-amber-200'
              }`}
            >
              {scannability.status === 'good' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{scannability.message}</span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!previewPng}
              onClick={handleExportPng}
              className="fintech-btn-primary flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
            >
              <Download className="w-4 h-4 duotone-icon" />
              Xuất PNG (1024px)
            </button>
            <button
              type="button"
              disabled={!previewSvg}
              onClick={handleExportSvg}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#475A80] bg-[#222C40] py-2.5 text-xs font-semibold text-white hover:border-[#3B82F6] transition-colors disabled:opacity-40"
            >
              <FileCode2 className="w-4 h-4 text-[#60A5FA] duotone-icon" />
              Xuất Vector SVG
            </button>
            <button
              type="button"
              disabled={!previewPng}
              onClick={() => setCardExporterOpen(true)}
              className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#4F648E] bg-[#222C40] py-2.5 px-2 text-xs font-semibold text-[#93C5FD] transition-colors disabled:opacity-40"
            >
              <CreditCard className="w-4 h-4 shrink-0 duotone-icon" />
              Xuất dạng thẻ
            </button>
            <button
              type="button"
              disabled={!previewPng}
              onClick={handleShare}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#475A80] bg-[#222C40] py-2.5 text-xs font-semibold text-white hover:border-[#3B82F6] transition-colors disabled:opacity-40"
            >
              <Share2 className="w-4 h-4 text-[#93C5FD] duotone-icon" />
              Chia sẻ / Lưu máy
            </button>
            <button
              type="button"
              disabled={!payload || Boolean(renderError)}
              onClick={() => {
                recordCreationHistory();
                onSaveToVault({
                  title: suggestedTitle,
                  subtitle: payload.slice(0, 60),
                  content: payload,
                  kind: isBarcodeOutput ? 'barcode' : 'qr',
                  category,
                  barcodeFormat: isBarcodeOutput
                    ? category === 'product'
                      ? 'CODE128'
                      : barcodeFormat
                    : undefined,
                  style: isBarcodeOutput ? undefined : effectiveStyle,
                  source: 'created',
                });
              }}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 py-2.5 text-xs font-semibold text-[#FBBF24] hover:bg-[#F59E0B]/15 transition-colors disabled:opacity-40"
            >
              <BookmarkPlus className="w-4 h-4 duotone-icon" />
              Lưu vào Thư mục cá nhân
            </button>
          </div>
        </div>
      )}

      <CardExporterModal
        open={cardExporterOpen}
        qrPngDataUrl={previewPng}
        defaultTitle={suggestedTitle}
        defaultSubtitle={
          category === 'vietqr'
            ? `STK: ${accountNumber}`
            : category === 'wifi'
            ? `Wi-Fi: ${wifiSsid}`
            : payload.slice(0, 38)
        }
        defaultBadge={category.toUpperCase()}
        onClose={() => setCardExporterOpen(false)}
        onToast={onToast}
      />
    </div>
  );
};
