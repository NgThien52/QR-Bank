import React, { useEffect, useState } from 'react';
import { CreditCard, Download, Share2, X } from 'lucide-react';
import { renderSmartQRCard, type CardTemplateId } from '../utils/cardRenderer';
import { saveDataUrlAsFile, shareImageDataUrl } from '../utils/native';

interface CardExporterModalProps {
  open: boolean;
  qrPngDataUrl: string;
  defaultTitle: string;
  defaultSubtitle?: string;
  defaultBadge?: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const TEMPLATES: { id: CardTemplateId; label: string; swatch: string }[] = [
  { id: 'fintech-blue', label: 'Fintech Xanh Dương', swatch: 'from-[#1E3A8A] to-[#2563EB]' },
  { id: 'obsidian-gold', label: 'Obsidian Vàng Gold', swatch: 'from-[#0B1120] to-[#1E293B]' },
  { id: 'minimal-white', label: 'Tối giản Trắng', swatch: 'from-white to-slate-100' },
];

export const CardExporterModal: React.FC<CardExporterModalProps> = ({
  open,
  qrPngDataUrl,
  defaultTitle,
  defaultSubtitle = '',
  defaultBadge = 'QR BANK VERIFIED',
  onClose,
  onToast,
}) => {
  const [template, setTemplate] = useState<CardTemplateId>('fintech-blue');
  const [title, setTitle] = useState(defaultTitle);
  const [subtitle, setSubtitle] = useState(defaultSubtitle);
  const [cardPng, setCardPng] = useState('');
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(defaultTitle);
      setSubtitle(defaultSubtitle);
    }
  }, [open, defaultTitle, defaultSubtitle]);

  useEffect(() => {
    if (!open || !qrPngDataUrl) return;
    let cancelled = false;
    setRendering(true);

    const timer = setTimeout(async () => {
      try {
        const png = await renderSmartQRCard({
          template,
          title,
          subtitle,
          badge: defaultBadge,
          qrPngDataUrl,
        });
        if (!cancelled) setCardPng(png);
      } catch {
        if (!cancelled) setCardPng('');
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, template, title, subtitle, defaultBadge, qrPngDataUrl]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1120]/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
              <CreditCard className="w-4 h-4 duotone-icon" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Xuất Thẻ QR Đẹp (1080×1350)
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-slate-400">
                Tối ưu chia sẻ Zalo, Facebook & in ấn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#475569] dark:text-slate-400 hover:bg-[#F8FAFC] dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5">
          {/* Template Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1.5">
              Chọn mẫu thẻ
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTemplate(t.id)}
                  className={`rounded-xl border p-2 text-center transition-all ${
                    template === t.id
                      ? 'border-[#2563EB] ring-2 ring-[#3B82F6]/30 bg-blue-50/50 dark:bg-blue-900/20'
                      : 'border-[#E2E8F0] dark:border-slate-700'
                  }`}
                >
                  <div
                    className={`h-6 w-full rounded-lg bg-gradient-to-r ${t.swatch} border border-slate-200/50 mb-1.5`}
                  />
                  <span className="block text-[11px] font-semibold text-[#0F172A] dark:text-slate-200 leading-tight">
                    {t.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Title & Subtitle */}
          <div className="grid grid-cols-1 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
                Tiêu đề lớn (Tên ngân hàng / Shop)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Vietcombank • Nguyễn Văn A"
                className="fintech-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
                Phụ đề (Số tài khoản / Wi-Fi / Mô tả)
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="VD: STK: 0123456789"
                className="fintech-input"
              />
            </div>
          </div>

          {/* Live Card Preview */}
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0B1120] p-3 flex items-center justify-center min-h-[260px]">
            {rendering || !cardPng ? (
              <div className="h-60 w-48 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            ) : (
              <img
                src={cardPng}
                alt="Smart QR Card"
                className="max-h-72 w-auto rounded-xl shadow-lg"
              />
            )}
          </div>
        </div>

        <div className="mt-4 flex gap-2.5">
          <button
            type="button"
            disabled={!cardPng}
            onClick={async () => {
              if (!cardPng) return;
              const res = await saveDataUrlAsFile(cardPng, `QRBank_Card_${Date.now()}.png`);
              onToast(res.message);
            }}
            className="fintech-btn-primary flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            Lưu Thẻ PNG
          </button>
          <button
            type="button"
            disabled={!cardPng}
            onClick={async () => {
              if (!cardPng) return;
              const msg = await shareImageDataUrl(
                cardPng,
                `QRBank_Card_${Date.now()}.png`,
                title || 'QR Bank Card'
              );
              onToast(msg);
            }}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100"
          >
            <Share2 className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
            Chia sẻ Thẻ
          </button>
        </div>
      </div>
    </div>
  );
};
