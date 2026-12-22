import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  EyeOff,
  Maximize2,
  Pencil,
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
  onTogglePin: (id: string) => void;
  onRename: (id: string, newTitle: string) => void;
  onDelete: (id: string) => void;
}

const LEGACY_GENERIC_SUBTITLES = new Set([
  'Chuyển khoản VietQR',
  'Liên kết (URL)',
  'Mạng Wi-Fi',
]);

export const VaultQRCard: React.FC<VaultQRCardProps> = ({
  item,
  folder,
  privacyMode,
  isRevealed,
  onRevealTemporary,
  onOpenFullscreen,
  onTogglePin,
  onRename,
  onDelete,
}) => {
  const [thumbUrl, setThumbUrl] = useState<string>(item.croppedPreviewUrl || '');
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(item.title);
  const isHidden = privacyMode && !isRevealed;
  const expiryInfo = getExpiryStatus(item.expiryDate);

  useEffect(() => {
    setDraftTitle(item.title);
  }, [item.title]);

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

  const rawDetail =
    item.subtitle && !LEGACY_GENERIC_SUBTITLES.has(item.subtitle)
      ? item.subtitle
      : item.content;
  const displayedDetail = isHidden ? maskSensitiveText(rawDetail) : rawDetail;

  const commitRename = () => {
    const trimmed = draftTitle.trim();
    setEditingTitle(false);
    if (trimmed && trimmed !== item.title) {
      onRename(item.id, trimmed);
    } else {
      setDraftTitle(item.title);
    }
  };

  return (
    <div
      className={`fintech-card p-3 flex flex-col justify-between transition-colors ${
        item.pinned ? 'border-[#3B82F6]' : ''
      }`}
    >
      {/* Top: Pure White Square QR Frame */}
      <div
        onClick={() => {
          if (privacyMode) {
            if (isHidden) {
              onRevealTemporary(item.id);
            } else {
              onRevealTemporary(item.id);
              onOpenFullscreen(item);
            }
          } else {
            onOpenFullscreen(item);
          }
        }}
        className="relative bg-white rounded-xl p-2.5 aspect-square flex items-center justify-center overflow-hidden cursor-pointer"
        title={isHidden ? 'Chạm để tạm hiện mã (3 giây)' : 'Chạm để phóng to toàn màn hình'}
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

        {/* Privacy EyeOff-Only Overlay */}
        {isHidden && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#1B2436]/55 backdrop-blur-[2px]">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#222C40]/90 border border-[#4F648E] text-white">
              <EyeOff className="w-5 h-5" />
            </span>
          </div>
        )}

        {/* Pin Indicator */}
        {item.pinned && (
          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-md bg-[#2563EB] text-white">
            <Pin className="w-3 h-3" />
          </span>
        )}
      </div>

      {/* Middle: Centered Title (tap to rename), Detail & Category Badge */}
      <div className="text-center mt-2.5 min-w-0">
        {editingTitle ? (
          <div className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setDraftTitle(item.title);
                  setEditingTitle(false);
                }
              }}
              onBlur={commitRename}
              className="w-full min-w-0 rounded-lg border border-[#3B82F6] bg-[#182030] px-2 py-1 text-xs font-semibold text-white focus:outline-none"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={commitRename}
              className="shrink-0 rounded-lg bg-[#2563EB] p-1 text-white"
              title="Lưu tên"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-1 min-w-0">
            <h4
              onClick={() => setEditingTitle(true)}
              title="Chạm để đổi tên gợi nhớ"
              className="font-semibold text-sm text-white truncate w-full cursor-pointer hover:text-sky-300 transition-colors"
            >
              {item.title}
            </h4>
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              title="Đổi tên"
              className="shrink-0 text-slate-400 hover:text-sky-300 p-0.5"
            >
              <Pencil className="w-3 h-3" />
            </button>
          </div>
        )}
        <p
          onClick={() => {
            if (privacyMode) onRevealTemporary(item.id);
          }}
          className="mt-0.5 font-mono text-xs text-slate-300 whitespace-nowrap overflow-hidden text-ellipsis w-full cursor-pointer"
        >
          {displayedDetail}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
          <span className="whitespace-nowrap shrink-0 rounded-md border border-[#4F648E] bg-[#222C40] px-1.5 py-0.5 text-[10px] font-medium text-[#93C5FD] truncate max-w-full">
            {folder?.name || item.category}
          </span>
          {expiryInfo && (
            <span
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                expiryInfo.status === 'expired'
                  ? 'bg-red-500/20 text-red-200 border-red-400/40'
                  : 'bg-[#222C40] text-sky-300 border-[#4F648E]'
              }`}
            >
              <Calendar className="w-2.5 h-2.5 shrink-0" />
              {expiryInfo.label}
            </span>
          )}
        </div>
      </div>

      {/* Bottom: 3 Clean Action Buttons (View/Zoom, Pin, Delete) */}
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
          onClick={() => onTogglePin(item.id)}
          title={item.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
          className={`flex-1 flex items-center justify-center rounded-lg border py-1.5 ${
            item.pinned
              ? 'border-[#3B82F6] bg-[#2563EB]/25 text-sky-300'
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
