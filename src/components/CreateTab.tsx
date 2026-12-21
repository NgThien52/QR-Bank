import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  BookmarkPlus,
  CloudUpload,
  Contact,
  Download,
  FileCode2,
  ImagePlus,
  Landmark,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  QrCode,
  Share2,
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
} from '../types';
import { VIETNAM_BANKS, generateVietQRPayload } from '../utils/vietqr';
import { buildVCardPayload, buildWifiPayload } from '../utils/parser';
import {
  DEFAULT_QR_STYLE,
  renderBarcodeOutputs,
  renderQRToPngDataUrl,
  renderQRToSvgString,
} from '../utils/qrRenderer';
import {
  saveDataUrlAsFile,
  saveTextAsFile,
  shareImageDataUrl,
} from '../utils/native';

interface CreateTabProps {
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
    hoverTint: 'hover:border-sky-300 hover:bg-sky-50/70',
    iconTint: 'bg-sky-500/15 text-sky-700',
  },
  {
    id: 'vietqr',
    label: 'VietQR',
    icon: Landmark,
    hoverTint: 'hover:border-emerald-300 hover:bg-emerald-50/70',
    iconTint: 'bg-emerald-500/15 text-[#064E3B]',
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    icon: Wifi,
    hoverTint: 'hover:border-indigo-300 hover:bg-indigo-50/70',
    iconTint: 'bg-indigo-500/15 text-indigo-700',
  },
  {
    id: 'vcard',
    label: 'Danh bạ',
    icon: Contact,
    hoverTint: 'hover:border-amber-300 hover:bg-amber-50/70',
    iconTint: 'bg-amber-500/15 text-amber-700',
  },
  {
    id: 'phone',
    label: 'Gọi điện',
    icon: Phone,
    hoverTint: 'hover:border-teal-300 hover:bg-teal-50/70',
    iconTint: 'bg-teal-500/15 text-teal-700',
  },
  {
    id: 'sms',
    label: 'SMS',
    icon: MessageSquare,
    hoverTint: 'hover:border-violet-300 hover:bg-violet-50/70',
    iconTint: 'bg-violet-500/15 text-violet-700',
  },
  {
    id: 'email',
    label: 'Email',
    icon: Mail,
    hoverTint: 'hover:border-rose-300 hover:bg-rose-50/70',
    iconTint: 'bg-rose-500/15 text-rose-700',
  },
  {
    id: 'geo',
    label: 'GPS',
    icon: MapPin,
    hoverTint: 'hover:border-orange-300 hover:bg-orange-50/70',
    iconTint: 'bg-orange-500/15 text-orange-700',
  },
  {
    id: 'file',
    label: 'Tệp / Ảnh',
    icon: CloudUpload,
    hoverTint: 'hover:border-cyan-300 hover:bg-cyan-50/70',
    iconTint: 'bg-cyan-500/15 text-cyan-700',
  },
  {
    id: 'barcode',
    label: 'Mã vạch 1D',
    icon: Barcode,
    hoverTint: 'hover:border-slate-400 hover:bg-slate-100/80',
    iconTint: 'bg-slate-500/15 text-slate-700',
  },
];

const COLOR_PRESETS = ['#064E3B', '#0F172A', '#1E3A8A', '#B45309', '#991B1B', '#4C1D95'];

export const CreateTab: React.FC<CreateTabProps> = ({
  incomingSharedText,
  onClearIncomingSharedText,
  onSaveToVault,
  onAddHistory,
  onToast,
}) => {
  const [category, setCategory] = useState<QRCategory>('vietqr');

  // Form states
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
  const [geoLat, setGeoLat] = useState('10.7769');
  const [geoLng, setGeoLng] = useState('106.7009');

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
      case 'geo':
        return geoLat.trim() && geoLng.trim() ? `geo:${geoLat.trim()},${geoLng.trim()}` : '';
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
    phoneNum,
    smsPhone,
    smsBody,
    emailTo,
    emailSubj,
    emailBody,
    geoLat,
    geoLng,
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
      case 'phone':
        return `Gọi ${phoneNum}`;
      case 'sms':
        return `SMS ${smsPhone}`;
      case 'email':
        return `Email ${emailTo}`;
      case 'geo':
        return `GPS ${geoLat}, ${geoLng}`;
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
    phoneNum,
    smsPhone,
    emailTo,
    geoLat,
    geoLng,
    fileDataUri,
    barcodeFormat,
    barcodeValue,
    urlText,
  ]);

  // Live render QR or Barcode
  useEffect(() => {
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
        if (category === 'barcode') {
          const out = renderBarcodeOutputs(
            payload,
            barcodeFormat,
            style.fgColor,
            style.bgColor
          );
          if (!cancelled) {
            setPreviewPng(out.pngDataUrl);
            setPreviewSvg(out.svgString);
          }
        } else {
          const png = await renderQRToPngDataUrl(payload, style, 1024);
          const svg = renderQRToSvgString(payload, style, 1024);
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
  }, [payload, category, barcodeFormat, style]);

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
      kind: category === 'barcode' ? 'barcode' : 'qr',
      category,
      barcodeFormat: category === 'barcode' ? barcodeFormat : undefined,
      style: category === 'barcode' ? undefined : style,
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

  return (
    <div className="space-y-4 pb-4">
      {/* Category Selector - Modern Duotone Rounded-2xl Cards */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar py-1 px-0.5">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`group flex shrink-0 items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold transition-all duration-200 ${
                active
                  ? 'border-[#064E3B] bg-gradient-to-br from-[#064E3B] to-[#047857] text-white shadow-emerald-glow'
                  : `border-[#E2E8F0] bg-white text-[#0F172A] shadow-sm ${cat.hoverTint}`
              }`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
                  active ? 'bg-white/15 text-[#FDE68A]' : cat.iconTint
                }`}
              >
                <Icon className="w-3.5 h-3.5 duotone-icon" />
              </span>
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Input Form Card */}
      <div className="fintech-card p-4 sm:p-5 space-y-3.5">
        {category === 'url' && (
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">
              Đường dẫn (URL) hoặc Văn bản tự do
            </label>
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
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#475569]">
                  Ngân hàng thụ hưởng (Napas VietQR)
                </label>
                <span className="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                  EMVCo Standard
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
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Số tài khoản *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="VD: 0123456789"
                className="fintech-input font-medium tracking-wide"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
                        ? 'border-[#064E3B] bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-sm'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#10B981]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {wifiSec !== 'nopass' && (
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                  Mật khẩu Wi-Fi
                </label>
                <input
                  type="text"
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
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

        {category === 'phone' && (
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">
              Số điện thoại gọi nhanh (tel:)
            </label>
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

        {category === 'geo' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#059669]/50 bg-[#ECFDF5]/60 py-3 text-sm font-semibold text-[#064E3B] hover:bg-[#ECFDF5] transition-colors"
            >
              <CloudUpload className="w-4 h-4 duotone-icon" />
              Chọn tệp từ thiết bị (≤ 2 KB nhúng Offline)
            </button>
            {fileModeInfo && (
              <p className="rounded-xl border border-[#F59E0B]/30 bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                {fileModeInfo}
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
                        ? 'border-[#064E3B] bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-sm'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                    }`}
                  >
                    {fmt === 'EAN13' ? 'EAN-13' : fmt === 'UPC' ? 'UPC-A' : 'CODE128'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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

      {/* Style Customization Accordion (QR only) */}
      {category !== 'barcode' && (
        <div className="fintech-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowStyle((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]/60 transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#059669]/15 text-[#064E3B]">
                <SlidersHorizontal className="w-4 h-4 duotone-icon" />
              </span>
              Tùy biến màu sắc & Logo giữa mã
            </span>
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
              {showStyle ? 'Thu gọn' : 'Mở rộng'}
            </span>
          </button>

          {showStyle && (
            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC]/70 p-4 space-y-4">
              {/* Colors */}
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-2">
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
                          : 'border-white shadow-sm'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={style.fgColor}
                    onChange={(e) => setStyle((s) => ({ ...s, fgColor: e.target.value }))}
                    className="h-7 w-9 cursor-pointer rounded-lg border border-[#E2E8F0] bg-white p-0.5"
                  />
                </div>
              </div>

              {/* Dot Style */}
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-2">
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
                          ? 'border-[#064E3B] bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-sm'
                          : 'border-[#E2E8F0] bg-white text-[#475569]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Error Correction */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-[#475569]">
                    Mức sửa lỗi (Error Correction)
                  </label>
                  {style.logoDataUrl && (
                    <span className="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                      Tự động H (có logo)
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['L', 'M', 'Q', 'H'] as ErrorCorrectionLevel[]).map((lvl) => {
                    const effective = style.logoDataUrl ? 'H' : style.errorCorrection;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={Boolean(style.logoDataUrl)}
                        onClick={() => setStyle((s) => ({ ...s, errorCorrection: lvl }))}
                        className={`rounded-xl border py-1.5 text-xs font-bold transition-all ${
                          effective === lvl
                            ? 'border-[#064E3B] bg-[#064E3B] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-50'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Center Logo */}
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-2">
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
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white py-2 text-xs font-semibold text-[#0F172A] hover:border-[#10B981]"
                  >
                    <ImagePlus className="w-4 h-4 text-[#059669] duotone-icon" />
                    Chọn ảnh logo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStyle((s) => ({
                        ...s,
                        logoDataUrl: './logo.png',
                        errorCorrection: 'H',
                      }));
                      onToast('Đã gắn logo QR Bank (Mức sửa lỗi H)');
                    }}
                    className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7]"
                  >
                    Logo app
                  </button>
                  {style.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, logoDataUrl: undefined }))}
                      className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-[#475569] hover:text-red-600"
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

      {/* Live Preview & Export Card with Stylized Viewfinder Corners */}
      <div className="fintech-card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F172A]">
            <QrCode className="w-4 h-4 text-[#059669] duotone-icon" />
            Xem trước trực tiếp
          </span>
          {previewPng && (
            <span className="rounded-full border border-[#F59E0B]/30 bg-[#FEF3C7]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
              {category === 'barcode' ? barcodeFormat : '1024 × 1024 px'}
            </span>
          )}
        </div>

        <div className="relative flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-gradient-to-b from-[#F8FAFC] to-[#F1F5F9]/70 p-6 min-h-[260px]">
          {/* Stylized Viewfinder Corners (Emerald + Champagne Gold) */}
          <div className="relative p-3.5">
            <span className="pointer-events-none absolute top-0 left-0 h-6 w-6 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#064E3B]" />
            <span className="pointer-events-none absolute top-0 right-0 h-6 w-6 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#D97706]" />
            <span className="pointer-events-none absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#D97706]" />
            <span className="pointer-events-none absolute bottom-0 right-0 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-[#064E3B]" />

            {renderError ? (
              <p className="w-52 py-12 text-xs font-medium text-red-600 text-center">
                {renderError}
              </p>
            ) : previewPng ? (
              <img
                src={previewPng}
                alt="QR Preview"
                className="w-52 max-w-full h-auto rounded-xl bg-white p-2.5 shadow-card border border-[#E2E8F0]"
              />
            ) : (
              <div className="w-52 h-52 rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 flex flex-col items-center justify-center p-4 text-center">
                <QrCode className="w-8 h-8 text-[#94A3B8] mb-2 duotone-icon" />
                <p className="text-xs text-[#475569]">
                  Nhập thông tin ở trên để sinh mã tự động
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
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
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#10B981] hover:bg-white transition-colors disabled:opacity-40"
          >
            <FileCode2 className="w-4 h-4 text-[#059669] duotone-icon" />
            Xuất Vector SVG
          </button>
          <button
            type="button"
            disabled={!previewPng}
            onClick={handleShare}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#10B981] transition-colors disabled:opacity-40"
          >
            <Share2 className="w-4 h-4 text-[#064E3B] duotone-icon" />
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
                kind: category === 'barcode' ? 'barcode' : 'qr',
                category,
                barcodeFormat: category === 'barcode' ? barcodeFormat : undefined,
                style: category === 'barcode' ? undefined : style,
                source: 'created',
              });
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] py-2.5 text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7] transition-colors disabled:opacity-40"
          >
            <BookmarkPlus className="w-4 h-4 duotone-icon" />
            Lưu vào Thư mục
          </button>
        </div>
      </div>
    </div>
  );
};
