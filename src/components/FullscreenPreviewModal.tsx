import React, { useEffect, useRef, useState } from 'react';
import { Copy, CreditCard, Download, Share2, X } from 'lucide-react';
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
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (!item) return;

    // 1. Native Android Max Brightness
    setScreenBrightness(true);

    // 2. Web Screen Wake Lock API
    let released = false;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (released) {
            sentinel.release().catch(() => {});
          } else {
            wakeLockRef.current = sentinel;
          }
        })
        .catch(() => {});
    }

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
      released = true;
      setScreenBrightness(false);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [item, onToast]);

  if (!item) return null;

  const safeFileName =
    (item.title || 'qrbank')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32) + '.png';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#263147] safe-top safe-bottom">
      <div className="flex items-center justify-between border-b border-[#475A80] bg-[#313F5B] px-4 py-3">
        <span className="text-sm font-bold text-white truncate pr-2">{item.title}</span>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-full border border-[#4F648E] bg-[#222C40] p-2 text-white hover:border-[#3B82F6]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* High-Contrast Dark Showcase with Pure White QR Card */}
      <div className="flex-1 flex flex-col items-center justify-center bg-[#263147] px-4 py-4 overflow-y-auto">
        <h2 className="max-w-full px-4 text-xl font-bold text-white text-center break-words line-clamp-2">
          {item.title}
        </h2>
        {item.subtitle && (
          <p
            className={`mt-1.5 max-w-full px-4 text-center text-sky-300 ${
              /^https?:\/\//i.test(item.subtitle)
                ? 'text-xs break-all line-clamp-2'
                : 'font-mono text-sm font-semibold whitespace-nowrap overflow-x-auto no-scrollbar'
            }`}
          >
            {item.subtitle}
          </p>
        )}

        <div className="relative mt-5 p-3.5">
          <span className="pointer-events-none absolute top-0 left-0 h-7 w-7 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#3B82F6]" />
          <span className="pointer-events-none absolute top-0 right-0 h-7 w-7 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#60A5FA]" />
          <span className="pointer-events-none absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#60A5FA]" />
          <span className="pointer-events-none absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-[3px] border-r-[3px] border-[#3B82F6]" />

          <div className="w-full max-w-[300px] rounded-2xl border border-[#475A80] bg-white p-4 flex items-center justify-center">
            {loading || !imageUrl ? (
              <div className="h-64 w-64 animate-pulse rounded-xl bg-[#222C40]" />
            ) : (
              <img
                src={imageUrl}
                alt={item.title}
                className="w-full h-auto object-contain rounded-lg"
              />
            )}
          </div>
        </div>

        <p className="mt-3 max-w-full px-4 text-center text-xs text-[#F1F5F9] break-all line-clamp-2">
          {item.content}
        </p>

        {/* Quick Copy Button directly below QR */}
        <button
          type="button"
          onClick={async () => {
            await copyToClipboard(item.content);
            onToast('Đã sao chép nhanh nội dung mã!');
          }}
          className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-[#4F648E] bg-[#222C40] px-4 py-2 text-xs font-semibold text-[#93C5FD] hover:border-[#3B82F6] transition-colors"
        >
          <Copy className="w-3.5 h-3.5 shrink-0" />
          Sao chép nhanh
        </button>
      </div>

      <div className="border-t border-[#475A80] px-4 py-3 grid grid-cols-3 gap-2 bg-[#313F5B]">
        <button
          type="button"
          disabled={!imageUrl}
          onClick={async () => {
            if (!imageUrl) return;
            const res = await saveDataUrlAsFile(imageUrl, safeFileName);
            onToast(res.message);
          }}
          className="flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#475A80] bg-[#222C40] py-2.5 text-xs font-semibold text-white hover:border-[#3B82F6]"
        >
          <Download className="w-4 h-4 shrink-0 text-[#60A5FA]" />
          Tải PNG
        </button>
        <button
          type="button"
          disabled={!imageUrl}
          onClick={() => setCardOpen(true)}
          className="flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#4F648E] bg-[#222C40] py-2.5 text-xs font-semibold text-slate-200 hover:border-[#3B82F6]"
        >
          <CreditCard className="w-4 h-4 shrink-0 text-sky-300" />
          Xuất thẻ
        </button>
        <button
          type="button"
          disabled={!imageUrl}
          onClick={async () => {
            if (!imageUrl) return;
            const msg = await shareImageDataUrl(imageUrl, safeFileName, item.title);
            onToast(msg);
          }}
          className="fintech-btn-primary flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl py-2.5 text-xs font-semibold"
        >
          <Share2 className="w-4 h-4 shrink-0" />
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
