import React, { useEffect, useState } from 'react';
import { Copy, CreditCard, Download, Share2, Sun, X } from 'lucide-react';
import type { SavedCodeItem } from '../types';
import {
  DEFAULT_QR_STYLE,
  renderBarcodeOutputs,
  renderQRToPngDataUrl,
} from '../utils/qrRenderer';
import {
  copyToClipboard,
  saveDataUrlAsFile,
  setScreenBrightness,
  shareImageDataUrl,
} from '../utils/native';
import { CardExporterModal } from './CardExporterModal';

interface FullscreenPreviewModalProps {
  item: SavedCodeItem | null;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const FullscreenPreviewModal: React.FC<FullscreenPreviewModalProps> = ({
  item,
  onClose,
  onToast,
}) => {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);

  useEffect(() => {
    if (!item) return;
    setScreenBrightness(true);
    let cancelled = false;

    const generate = async () => {
      setLoading(true);
      try {
        if (item.croppedPreviewUrl) {
          if (!cancelled) setImageUrl(item.croppedPreviewUrl);
          return;
        }
        if (item.kind === 'barcode') {
          const out = renderBarcodeOutputs(
            item.content,
            item.barcodeFormat || 'CODE128',
            item.style?.fgColor || '#0F172A',
            item.style?.bgColor || '#FFFFFF'
          );
          if (!cancelled) setImageUrl(out.pngDataUrl);
        } else {
          const png = await renderQRToPngDataUrl(
            item.content,
            item.style || DEFAULT_QR_STYLE,
            1024
          );
          if (!cancelled) setImageUrl(png);
        }
      } catch (err) {
        if (!cancelled) {
          onToast(err instanceof Error ? err.message : 'Không thể hiển thị mã.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    generate();
    return () => {
      cancelled = true;
      setScreenBrightness(false);
    };
  }, [item, onToast]);

  if (!item) return null;

  const safeFileName =
    (item.title || 'qrbank')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32) + '.png';

  return (
    <div className="fixed inset-0 z-50 flex flex-col fintech-canvas safe-top safe-bottom">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-slate-700 bg-white/90 dark:bg-[#1E293B]/90 backdrop-blur-xl px-4 py-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#F59E0B]/30 bg-[#FFFBEB] dark:bg-amber-950/40 px-3 py-1 text-xs font-semibold text-[#B45309] dark:text-amber-300">
          <Sun className="w-4 h-4 duotone-icon" />
          <span>Đã tăng độ sáng tối đa để quét</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-[#0F172A] dark:text-slate-100 shadow-sm hover:border-[#3B82F6]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 py-4 overflow-y-auto">
        <h2 className="text-lg font-bold text-[#0F172A] dark:text-white text-center">
          {item.title}
        </h2>
        {item.subtitle && (
          <p className="mt-1 text-sm text-[#475569] dark:text-slate-400 text-center max-w-xs break-words">
            {item.subtitle}
          </p>
        )}

        <div className="relative mt-6 p-3.5">
          <span className="pointer-events-none absolute top-0 left-0 h-7 w-7 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#1E3A8A] dark:border-blue-400" />
          <span className="pointer-events-none absolute top-0 right-0 h-7 w-7 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#D97706]" />
          <span className="pointer-events-none absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#D97706]" />
          <span className="pointer-events-none absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-[3px] border-r-[3px] border-[#1E3A8A] dark:border-blue-400" />

          <div className="w-full max-w-[300px] rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-card flex items-center justify-center">
            {loading || !imageUrl ? (
              <div className="h-64 w-64 animate-pulse rounded-xl bg-[#F8FAFC]" />
            ) : (
              <img
                src={imageUrl}
                alt={item.title}
                className="w-full h-auto object-contain rounded-lg"
              />
            )}
          </div>
        </div>

        <p className="mt-4 max-w-xs text-center text-xs text-[#475569] dark:text-slate-400 break-all line-clamp-3">
          {item.content}
        </p>
      </div>

      <div className="border-t border-[#E2E8F0] dark:border-slate-700 px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-2 bg-white/90 dark:bg-[#1E293B]/90 backdrop-blur-xl">
        <button
          type="button"
          onClick={async () => {
            await copyToClipboard(item.content);
            onToast('Đã sao chép nội dung mã');
          }}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#3B82F6]"
        >
          <Copy className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
          Sao chép
        </button>
        <button
          type="button"
          disabled={!imageUrl}
          onClick={async () => {
            if (!imageUrl) return;
            const res = await saveDataUrlAsFile(imageUrl, safeFileName);
            onToast(res.message);
          }}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#3B82F6]"
        >
          <Download className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
          Lưu PNG
        </button>
        <button
          type="button"
          disabled={!imageUrl}
          onClick={() => setCardOpen(true)}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 py-2.5 text-xs font-semibold text-[#B45309] dark:text-amber-300"
        >
          <CreditCard className="w-4 h-4" />
          Xuất Thẻ
        </button>
        <button
          type="button"
          disabled={!imageUrl}
          onClick={async () => {
            if (!imageUrl) return;
            const msg = await shareImageDataUrl(imageUrl, safeFileName, item.title);
            onToast(msg);
          }}
          className="fintech-btn-primary flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
        >
          <Share2 className="w-4 h-4" />
          Chia sẻ
        </button>
      </div>

      <CardExporterModal
        open={cardOpen}
        qrPngDataUrl={imageUrl}
        defaultTitle={item.title}
        defaultSubtitle={item.subtitle || ''}
        defaultBadge={item.category.toUpperCase()}
        onClose={() => setCardOpen(false)}
        onToast={onToast}
      />
    </div>
  );
};
