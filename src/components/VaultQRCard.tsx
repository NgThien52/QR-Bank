import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CreditCard,
  EyeOff,
  Lock,
  Maximize2,
  Pin,
  PinOff,
  Trash2,
} from 'lucide-react';
import type { SavedCodeItem, VaultFolder } from '../types';
import { DEFAULT_QR_STYLE, renderBarcodeOutputs, renderQRToPngDataUrl } from '../utils/qrRenderer';
import { getExpiryStatus, maskSensitiveText } from '../utils/security';

interface VaultQRCardProps {
  item: SavedCodeItem;
  folder?: VaultFolder;
  privacyMode: boolean;
  isRevealed: boolean;
  onRevealTemporary: (id: string) => void;
  onOpenFullscreen: (item: SavedCodeItem) => void;
  onOpenCardExporter: (item: SavedCodeItem) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
}

export const VaultQRCard: React.FC<VaultQRCardProps> = ({
  item,
  folder,
  privacyMode,
  isRevealed,
  onRevealTemporary,
  onOpenFullscreen,
  onOpenCardExporter,
  onTogglePin,
  onDelete,
}) => {
  const [thumbUrl, setThumbUrl] = useState<string>(item.croppedPreviewUrl || '');
  const isHidden = privacyMode && !isRevealed;
  const expiryInfo = getExpiryStatus(item.expiryDate);

  useEffect(() => {
    if (item.croppedPreviewUrl) {
      setThumbUrl(item.croppedPreviewUrl);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        if (item.kind === 'barcode') {
          const out = renderBarcodeOutputs(
            item.content,
            item.barcodeFormat || 'CODE128',
            '#0F172A',
            '#FFFFFF'
          );
          if (!cancelled) setThumbUrl(out.pngDataUrl);
        } else {
          const png = await renderQRToPngDataUrl(
            item.content,
            item.style || DEFAULT_QR_STYLE,
            400
          );
          if (!cancelled) setThumbUrl(png);
        }
      } catch {
        if (!cancelled) setThumbUrl('');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item]);

  const rawDetail = item.subtitle || item.content;
  const displayedDetail = isHidden ? maskSensitiveText(rawDetail) : rawDetail;

  return (
    <div
      className={`fintech-card p-3 flex flex-col justify-between transition-colors ${
        item.pinned ? 'border-[#F59E0B]/60' : ''
      }`}
    >
      {/* Top: Pure White Square QR Frame */}
      <div
        onClick={() => {
          if (isHidden) {
            onRevealTemporary(item.id);
          } else {
            onOpenFullscreen(item);
          }
        }}
        className="relative bg-white rounded-xl p-2.5 aspect-square flex items-center justify-center overflow-hidden cursor-pointer"
        title={isHidden ? 'Chạm để tạm hiện mã (10 giây)' : 'Chạm để phóng to toàn màn hình'}
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={item.title}
            className={`w-full h-full object-contain transition-all duration-200 ${
              isHidden ? 'blur-md scale-95 select-none' : ''
            }`}
          />
        ) : (
          <div className="w-full h-full rounded-lg bg-slate-100 animate-pulse" />
        )}

        {/* Privacy Lock/Eye Overlay */}
        {isHidden && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1B2436]/55 backdrop-blur-[2px]">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#222C40]/90 border border-[#4F648E] text-white">
              <Lock className="w-4 h-4" />
            </span>
            <span className="mt-1.5 rounded-full bg-[#222C40]/90 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
              Chạm để xem
            </span>
          </div>
        )}

        {/* Pin Indicator */}
        {item.pinned && (
          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-md bg-[#F59E0B] text-white">
            <Pin className="w-3 h-3" />
          </span>
        )}
      </div>

      {/* Middle: Centered Title, Detail & Category Badge */}
      <div
        onClick={() => {
          if (isHidden) onRevealTemporary(item.id);
        }}
        className="text-center mt-2.5 min-w-0 cursor-pointer"
      >
        <h4 className="font-semibold text-sm text-white truncate">{item.title}</h4>
        <p className="mt-0.5 text-xs text-slate-300 truncate">{displayedDetail}</p>

        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
          <span className="rounded-md border border-[#4F648E] bg-[#222C40] px-1.5 py-0.5 text-[10px] font-medium text-[#93C5FD] truncate max-w-full">
            {folder?.name || item.category}
          </span>
          {expiryInfo && (
            <span
              className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                expiryInfo.status === 'expired'
                  ? 'bg-red-500/20 text-red-200 border-red-400/40'
                  : expiryInfo.status === 'expiring'
                  ? 'bg-amber-400/15 text-amber-200 border-amber-400/40'
                  : 'bg-[#222C40] text-[#93C5FD] border-[#4F648E]'
              }`}
            >
              <Calendar className="w-2.5 h-2.5" />
              {expiryInfo.label}
            </span>
          )}
        </div>
      </div>

      {/* Bottom: Compact Icon Action Row */}
      <div className="flex items-center justify-center gap-1.5 mt-2.5 pt-2 border-t border-slate-700/60">
        <button
          type="button"
          onClick={() => {
            if (isHidden) onRevealTemporary(item.id);
            else onOpenFullscreen(item);
          }}
          title={isHidden ? 'Hiện tạm thời' : 'Phóng to'}
          className="flex-1 flex items-center justify-center rounded-lg bg-[#2563EB] py-1.5 text-white hover:bg-[#1D4ED8]"
        >
          {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => onOpenCardExporter(item)}
          title="Xuất dạng thẻ"
          className="flex-1 flex items-center justify-center rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/15 py-1.5 text-[#FBBF24]"
        >
          <CreditCard className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onTogglePin(item.id)}
          title={item.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
          className={`flex-1 flex items-center justify-center rounded-lg border py-1.5 ${
            item.pinned
              ? 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FBBF24]'
              : 'border-[#4F648E] bg-[#222C40] text-slate-200'
          }`}
        >
          {item.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => onDelete(item.id)}
          title="Xóa mã"
          className="flex-1 flex items-center justify-center rounded-lg border border-[#4F648E] bg-[#222C40] py-1.5 text-slate-300 hover:text-red-400"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
