import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Calendar,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Maximize2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  LoyaltyCardColor,
  LoyaltyCardItem,
  QuickCopyCategory,
  QuickCopyItem,
} from '../../types';
import { renderBarcodeOutputs } from '../../utils/qrRenderer';
import { copyToClipboard, setScreenBrightness } from '../../utils/native';
import { getExpiryStatus, maskSensitiveText } from '../../utils/security';

interface WalletCopySectionProps {
  loyaltyCards: LoyaltyCardItem[];
  quickCopyItems: QuickCopyItem[];
  privacyMode: boolean;
  onAddLoyaltyCard: (card: Omit<LoyaltyCardItem, 'id' | 'createdAt'>) => void;
  onDeleteLoyaltyCard: (id: string) => void;
  onUseLoyaltyCard: (id: string) => void;
  onAddQuickCopy: (item: Omit<QuickCopyItem, 'id' | 'createdAt' | 'useCount'>) => void;
  onDeleteQuickCopy: (id: string) => void;
  onUseQuickCopy: (id: string) => void;
  onToast: (msg: string) => void;
}

const CARD_COLORS: { id: LoyaltyCardColor; label: string; bg: string }[] = [
  { id: 'sapphire', label: 'Xanh Sapphire', bg: 'from-[#1E3A8A] to-[#2563EB]' },
  { id: 'obsidian', label: 'Đen Obsidian', bg: 'from-[#0B1120] to-[#475A80]' },
  { id: 'gold', label: 'Vàng Gold', bg: 'from-[#B45309] to-[#F59E0B]' },
  { id: 'ruby', label: 'Đỏ Ruby', bg: 'from-[#991B1B] to-[#DC2626]' },
  { id: 'indigo', label: 'Tím Indigo', bg: 'from-[#3730A3] to-[#6366F1]' },
];

const QUICK_COPY_GROUPS: { id: QuickCopyCategory; label: string }[] = [
  { id: 'bank', label: 'Ngân hàng' },
  { id: 'identity', label: 'Định danh / Thuế' },
  { id: 'address', label: 'Địa chỉ nhận hàng' },
  { id: 'wifi', label: 'Wi-Fi / Khác' },
];

const ExpiryBadge: React.FC<{ expiryDate?: string }> = ({ expiryDate }) => {
  const info = getExpiryStatus(expiryDate);
  if (!info) return null;
  const cls =
    info.status === 'expired'
      ? 'bg-red-100 text-red-700 border-red-200'
      : info.status === 'expiring'
      ? 'bg-orange-500/15 text-orange-200 border-orange-400/40'
      : 'bg-[#222C40] text-[#93C5FD] border-[#4F648E]';
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${cls}`}>
      <Calendar className="w-3 h-3" />
      {info.label}
    </span>
  );
};

export const WalletCopySection: React.FC<WalletCopySectionProps> = ({
  loyaltyCards,
  quickCopyItems,
  privacyMode,
  onAddLoyaltyCard,
  onDeleteLoyaltyCard,
  onUseLoyaltyCard,
  onAddQuickCopy,
  onDeleteQuickCopy,
  onUseQuickCopy,
  onToast,
}) => {
  // Loyalty Card Form
  const [showAddCard, setShowAddCard] = useState(false);
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardFormat, setCardFormat] = useState<'CODE128' | 'EAN13' | 'CODE39'>('CODE128');
  const [cardColor, setCardColor] = useState<LoyaltyCardColor>('sapphire');
  const [cardExpiry, setCardExpiry] = useState('');

  // Loyalty Card Showcase
  const [showcaseCard, setShowcaseCard] = useState<LoyaltyCardItem | null>(null);
  const [showcaseBarcodePng, setShowcaseBarcodePng] = useState('');
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Quick-Copy Form & Filter
  const [showAddCopy, setShowAddCopy] = useState(false);
  const [copyTitle, setCopyTitle] = useState('');
  const [copyValue, setCopyValue] = useState('');
  const [copyNote, setCopyNote] = useState('');
  const [copyGroup, setCopyGroup] = useState<QuickCopyCategory>('bank');
  const [copyExpiry, setCopyExpiry] = useState('');
  const [activeGroupFilter, setActiveGroupFilter] = useState<'all' | QuickCopyCategory>('all');

  // Privacy reveal per card (auto-rehides after 10s)
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const revealTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const nextVal = !prev[id];
      if (revealTimersRef.current[id]) clearTimeout(revealTimersRef.current[id]);
      if (nextVal) {
        revealTimersRef.current[id] = setTimeout(() => {
          setRevealedIds((p) => {
            const copy = { ...p };
            delete copy[id];
            return copy;
          });
        }, 3000);
      }
      return { ...prev, [id]: nextVal };
    });
  };

  useEffect(() => {
    const clearReveals = () => {
      setRevealedIds({});
      Object.values(revealTimersRef.current).forEach(clearTimeout);
      revealTimersRef.current = {};
    };
    clearReveals();
    window.addEventListener('qrbank:reblur-privacy', clearReveals);
    return () => {
      window.removeEventListener('qrbank:reblur-privacy', clearReveals);
      Object.values(revealTimersRef.current).forEach(clearTimeout);
    };
  }, [privacyMode]);

  useEffect(() => {
    if (!showcaseCard) return;
    setScreenBrightness(true);
    let released = false;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((s) => {
          if (released) s.release().catch(() => {});
          else wakeLockRef.current = s;
        })
        .catch(() => {});
    }

    try {
      const out = renderBarcodeOutputs(
        showcaseCard.cardNumber,
        showcaseCard.format,
        '#0F172A',
        '#FFFFFF'
      );
      setShowcaseBarcodePng(out.pngDataUrl);
    } catch {
      setShowcaseBarcodePng('');
      onToast('Mã số không hợp lệ với chuẩn mã vạch đã chọn');
    }

    return () => {
      released = true;
      setScreenBrightness(false);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [showcaseCard, onToast]);

  const sortedQuickCopy = useMemo(() => {
    const filtered =
      activeGroupFilter === 'all'
        ? quickCopyItems
        : quickCopyItems.filter((i) => i.category === activeGroupFilter);
    return [...filtered].sort((a, b) => {
      if (b.useCount !== a.useCount) return b.useCount - a.useCount;
      return b.createdAt - a.createdAt;
    });
  }, [quickCopyItems, activeGroupFilter]);

  const handleSaveCard = () => {
    if (!cardName.trim() || !cardNumber.trim()) {
      onToast('Vui lòng nhập Tên thẻ và Mã số thẻ');
      return;
    }
    try {
      renderBarcodeOutputs(cardNumber.trim(), cardFormat, '#0F172A', '#FFFFFF');
    } catch {
      onToast(`Mã số không đúng định dạng ${cardFormat}`);
      return;
    }
    onAddLoyaltyCard({
      name: cardName.trim(),
      cardNumber: cardNumber.trim(),
      format: cardFormat,
      color: cardColor,
      expiryDate: cardExpiry || undefined,
    });
    setCardName('');
    setCardNumber('');
    setCardExpiry('');
    setShowAddCard(false);
    onToast('Đã thêm thẻ thành viên');
  };

  const handleSaveQuickCopy = () => {
    if (!copyTitle.trim() || !copyValue.trim()) {
      onToast('Vui lòng nhập Tiêu đề và Nội dung chính');
      return;
    }
    onAddQuickCopy({
      title: copyTitle.trim(),
      value: copyValue.trim(),
      note: copyNote.trim() || undefined,
      category: copyGroup,
      expiryDate: copyExpiry || undefined,
    });
    setCopyTitle('');
    setCopyValue('');
    setCopyNote('');
    setCopyExpiry('');
    setShowAddCopy(false);
    onToast('Đã lưu Thẻ Copy 1 chạm');
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1: LOYALTY & BARCODE WALLET */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#222C40] text-[#93C5FD]">
              <Barcode className="w-4 h-4 duotone-icon" />
            </span>
            <h3 className="text-sm font-bold text-white truncate">
              Ví Thẻ &amp; Mã Vạch 1D
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAddCard((v) => !v)}
            className="fintech-btn-primary inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Thêm thẻ
          </button>
        </div>

        {showAddCard && (
          <div className="fintech-card p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
                placeholder="Tên thẻ (VD: WinMart, Lotte, CGV) *"
                className="fintech-input"
              />
              <input
                type="text"
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="Mã số thẻ / Vận đơn *"
                className="fintech-input"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['CODE128', 'EAN13', 'CODE39'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setCardFormat(fmt)}
                  className={`rounded-xl border py-1.5 text-xs font-semibold ${
                    cardFormat === fmt
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {CARD_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCardColor(c.id)}
                  className={`whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r ${c.bg} px-2.5 py-1.5 text-[11px] font-semibold text-white ${
                    cardColor === c.id ? 'ring-2 ring-[#60A5FA] ring-offset-1 ring-offset-[#313F5B]' : 'opacity-75'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
                Ngày hết hạn / Hạn bảo hành (tùy chọn)
              </label>
              <input
                type="date"
                value={cardExpiry}
                onChange={(e) => setCardExpiry(e.target.value)}
                className="fintech-input"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddCard(false)}
                className="flex-1 rounded-xl border border-[#475A80] py-2 text-xs font-semibold text-[#F1F5F9]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveCard}
                className="fintech-btn-primary flex-1 rounded-xl py-2 text-xs font-semibold"
              >
                Lưu thẻ
              </button>
            </div>
          </div>
        )}

        {loyaltyCards.length === 0 ? (
          <div className="fintech-card p-6 text-center text-xs text-[#F1F5F9]">
            Chưa có thẻ thành viên nào. Bấm &quot;+ Thêm thẻ&quot; để lưu thẻ siêu thị, tích điểm, vé xe hoặc mã vận đơn.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {loyaltyCards.map((card) => {
              const colorMeta = CARD_COLORS.find((c) => c.id === card.color) || CARD_COLORS[0];
              const isBlurred = privacyMode && !revealedIds[card.id];
              let previewPng = '';
              try {
                previewPng = renderBarcodeOutputs(card.cardNumber, card.format, '#0F172A', '#FFFFFF')
                  .pngDataUrl;
              } catch {
                previewPng = '';
              }

              return (
                <div
                  key={card.id}
                  className="fintech-card overflow-hidden flex flex-col"
                >
                  <div className={`bg-gradient-to-r ${colorMeta.bg} p-3.5 text-white flex items-center justify-between`}>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold truncate">{card.name}</h4>
                      <p
                        onClick={() => privacyMode && toggleReveal(card.id)}
                        className={`text-xs opacity-90 font-mono truncate ${
                          isBlurred ? 'cursor-pointer select-none' : ''
                        }`}
                      >
                        {isBlurred ? maskSensitiveText(card.cardNumber) : card.cardNumber}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {privacyMode && (
                        <button
                          type="button"
                          onClick={() => toggleReveal(card.id)}
                          className="rounded-lg bg-white/15 p-1.5 hover:bg-[#263248]/25"
                          title="Hiện/Ẩn mã"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onUseLoyaltyCard(card.id);
                          setShowcaseCard(card);
                        }}
                        className="rounded-lg bg-white/20 p-1.5 hover:bg-[#263248]/30"
                        title="Trình chiếu quầy thu ngân"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLoyaltyCard(card.id)}
                        className="rounded-lg bg-white/15 p-1.5 hover:bg-red-500/80"
                        title="Xóa thẻ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    onClick={() => {
                      if (isBlurred) {
                        toggleReveal(card.id);
                        return;
                      }
                      onUseLoyaltyCard(card.id);
                      setShowcaseCard(card);
                    }}
                    className="relative bg-white p-3 flex flex-col items-center cursor-pointer overflow-hidden"
                  >
                    {previewPng && (
                      <img
                        src={previewPng}
                        alt={card.name}
                        className={`h-20 w-auto object-contain transition-all ${
                          isBlurred ? 'blur-md select-none' : ''
                        }`}
                      />
                    )}
                    {isBlurred && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#1B2436]/55 backdrop-blur-[2px]">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#222C40]/90 border border-[#4F648E] text-white">
                          <EyeOff className="w-4 h-4" />
                        </span>
                      </div>
                    )}
                    <div className="mt-2 flex w-full items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase text-slate-600">
                        {card.format}
                      </span>
                      <ExpiryBadge expiryDate={card.expiryDate} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: QUICK-COPY VAULT */}
      <div className="space-y-3 pt-2 border-t border-[#475A80]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-sky-300">
              <CreditCard className="w-4 h-4 duotone-icon" />
            </span>
            <h3 className="text-sm font-bold text-white truncate">
              Thẻ Copy 1 Chạm
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAddCopy((v) => !v)}
            className="fintech-btn-primary inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Thêm thẻ copy
          </button>
        </div>

        {showAddCopy && (
          <div className="fintech-card p-4 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {QUICK_COPY_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setCopyGroup(g.id)}
                  className={`rounded-xl border py-1.5 text-[11px] font-semibold ${
                    copyGroup === g.id
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={copyTitle}
              onChange={(e) => setCopyTitle(e.target.value)}
              placeholder="Tiêu đề (VD: STK Vietcombank, Mã số thuế, Địa chỉ nhà) *"
              className="fintech-input"
            />
            <input
              type="text"
              value={copyValue}
              onChange={(e) => setCopyValue(e.target.value)}
              placeholder="Nội dung chính để sao chép *"
              className="fintech-input"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={copyNote}
                onChange={(e) => setCopyNote(e.target.value)}
                placeholder="Ghi chú phụ (tùy chọn)"
                className="fintech-input"
              />
              <input
                type="date"
                value={copyExpiry}
                onChange={(e) => setCopyExpiry(e.target.value)}
                className="fintech-input"
                title="Ngày hết hạn (tùy chọn)"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddCopy(false)}
                className="flex-1 rounded-xl border border-[#475A80] py-2 text-xs font-semibold text-[#F1F5F9]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveQuickCopy}
                className="fintech-btn-primary flex-1 rounded-xl py-2 text-xs font-semibold"
              >
                Lưu thẻ Copy
              </button>
            </div>
          </div>
        )}

        {/* Group Filter - Full Wrap */}
        <div className="flex flex-wrap gap-2 py-0.5">
          <button
            type="button"
            onClick={() => setActiveGroupFilter('all')}
            className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              activeGroupFilter === 'all'
                ? 'border-[#2563EB] bg-[#1E3A8A] text-white'
                : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
            }`}
          >
            Tất cả
          </button>
          {QUICK_COPY_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGroupFilter(g.id)}
              className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                activeGroupFilter === g.id
                  ? 'border-[#2563EB] bg-[#1E3A8A] text-white'
                  : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9]'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        {sortedQuickCopy.length === 0 ? (
          <div className="fintech-card p-6 text-center text-xs text-[#F1F5F9]">
            Chạm 1 lần vào thẻ để sao chép tức thì STK, CCCD, Mã số thuế, Địa chỉ giao hàng...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {sortedQuickCopy.map((item) => {
              const isBlurred = privacyMode && !revealedIds[item.id];
              const groupLabel = QUICK_COPY_GROUPS.find((g) => g.id === item.category)?.label;
              return (
                <div
                  key={item.id}
                  onClick={async () => {
                    if (isBlurred) {
                      toggleReveal(item.id);
                      return;
                    }
                    await copyToClipboard(item.value);
                    onUseQuickCopy(item.id);
                    onToast(`Đã sao chép: ${item.title}`);
                  }}
                  className="fintech-card p-3.5 cursor-pointer hover:border-[#3B82F6] active:scale-[0.99] transition-all flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#222C40] px-1.5 py-0.5 text-[10px] font-bold text-[#93C5FD]">
                        {groupLabel}
                      </span>
                      <h4 className="text-xs font-bold text-white truncate">
                        {item.title}
                      </h4>
                    </div>
                    <p
                      className={`mt-1.5 text-sm font-semibold text-[#93C5FD] break-all ${
                        isBlurred ? 'select-none' : ''
                      }`}
                    >
                      {isBlurred ? maskSensitiveText(item.value) : item.value}
                    </p>
                    {item.note && (
                      <p className="mt-0.5 text-[11px] text-[#F1F5F9] truncate">
                        {item.note}
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-[10px] text-[#CBD5E1]">
                        Dùng {item.useCount} lần
                      </span>
                      <ExpiryBadge expiryDate={item.expiryDate} />
                    </div>
                  </div>

                  <div
                    className="flex flex-col items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        await copyToClipboard(item.value);
                        onUseQuickCopy(item.id);
                        onToast(`Đã sao chép: ${item.title}`);
                      }}
                      className="rounded-xl bg-[#222C40] p-2 text-[#93C5FD]"
                      title="Sao chép"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {privacyMode && (
                      <button
                        type="button"
                        onClick={() => toggleReveal(item.id)}
                        className="rounded-xl border border-[#475A80] p-1.5 text-[#F1F5F9]"
                        title="Hiện/Ẩn"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteQuickCopy(item.id)}
                      className="rounded-xl p-1.5 text-[#CBD5E1] hover:text-red-600"
                      title="Xóa"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Horizontal Barcode Showcase */}
      {showcaseCard && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#263147] safe-top safe-bottom">
          <div className="flex items-center justify-between border-b border-[#475A80] bg-[#313F5B] px-4 py-3">
            <span className="text-sm font-bold text-white truncate pr-2">
              {showcaseCard.name}
            </span>
            <button
              type="button"
              onClick={() => setShowcaseCard(null)}
              className="shrink-0 rounded-full border border-[#4F648E] bg-[#222C40] p-2 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center bg-[#263147] px-6">
            <h2 className="text-xl font-bold text-white">{showcaseCard.name}</h2>
            <p className="mt-1 text-sm font-mono text-[#F1F5F9]">{showcaseCard.cardNumber}</p>
            <div className="mt-6 w-full max-w-md rounded-2xl border border-[#475A80] bg-[#222C40] p-6  flex items-center justify-center">
              {showcaseBarcodePng && (
                <img
                  src={showcaseBarcodePng}
                  alt={showcaseCard.name}
                  className="w-full h-auto object-contain"
                />
              )}
            </div>
            <button
              type="button"
              onClick={async () => {
                await copyToClipboard(showcaseCard.cardNumber);
                onToast('Đã sao chép mã số thẻ');
              }}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#4F648E] bg-[#222C40] px-4 py-2 text-xs font-semibold text-[#93C5FD]"
            >
              <Copy className="w-3.5 h-3.5" />
              Sao chép mã thẻ
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
