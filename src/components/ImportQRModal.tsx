import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Folder,
  ImagePlus,
  Pin,
  Type,
  X,
} from 'lucide-react';
import type { RetentionDuration, SavedCodeItem, VaultFolder } from '../types';
import { extractQRCoreFromDataUrl, fileToDataUrl } from '../utils/qrExtractor';
import { parseScannedContent } from '../utils/parser';
import { computeExpiresAt } from '../utils/security';

export interface ImportedVaultDraft {
  title: string;
  subtitle?: string;
  content: string;
  kind: 'qr' | 'barcode';
  category: SavedCodeItem['category'];
  folderId: string;
  pinned: boolean;
  expiresAt?: number;
  croppedPreviewUrl?: string;
  source: 'created' | 'scanned' | 'cropped';
}

interface ImportQRModalProps {
  open: boolean;
  folders: VaultFolder[];
  onClose: () => void;
  onSaveItems: (items: ImportedVaultDraft[]) => void;
  onToast: (msg: string) => void;
}

interface PendingImportItem {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  category: SavedCodeItem['category'];
  folderId: string;
  previewPng: string;
}

function suggestFolder(category: SavedCodeItem['category'], folders: VaultFolder[]): string {
  const byId = (id: string) => folders.find((f) => f.id === id)?.id;
  if (category === 'vietqr') return byId('folder-bank') || folders[0]?.id || 'folder-bank';
  if (category === 'wifi') return byId('folder-wifi') || folders[0]?.id || 'folder-wifi';
  if (category === 'vcard' || category === 'barcode' || category === 'product')
    return byId('folder-work') || folders[0]?.id || 'folder-work';
  return byId('folder-links') || folders[0]?.id || 'folder-links';
}

export const ImportQRModal: React.FC<ImportQRModalProps> = ({
  open,
  folders,
  onClose,
  onSaveItems,
  onToast,
}) => {
  const [mode, setMode] = useState<'image' | 'text'>('image');
  const [processing, setProcessing] = useState(false);
  const [pendingList, setPendingList] = useState<PendingImportItem[]>([]);
  const [rawText, setRawText] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [textFolderId, setTextFolderId] = useState(folders[0]?.id || 'folder-links');
  const [pinned, setPinned] = useState(false);
  const [retention, setRetention] = useState<RetentionDuration>('forever');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPendingList([]);
      setRawText('');
      setTextTitle('');
      setPinned(false);
      setRetention('forever');
    }
  }, [open]);

  const processDataUrls = async (urls: string[]) => {
    if (urls.length === 0) return;
    setProcessing(true);
    const results: PendingImportItem[] = [];

    for (const url of urls) {
      try {
        const res = await extractQRCoreFromDataUrl(url);
        if (res.found && res.decodedText) {
          const parsed = parseScannedContent(res.decodedText);
          results.push({
            id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title: parsed.summary || parsed.label,
            subtitle: parsed.label,
            content: res.decodedText,
            category: parsed.category,
            folderId: suggestFolder(parsed.category, folders),
            previewPng: res.croppedCorePng || res.vectorPng,
          });
        }
      } catch {
        // Skip unreadable image
      }
    }

    setProcessing(false);
    if (results.length === 0) {
      onToast('Không giải mã được mã QR từ ảnh đã chọn.');
      return;
    }
    setPendingList((prev) => [...prev, ...results]);
    onToast(`Đã tự động cắt lõi & nhận diện ${results.length} mã QR!`);
  };

  // Support Ctrl+V image paste while modal is open
  useEffect(() => {
    if (!open || mode !== 'image') return;
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageUrls: string[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            imageUrls.push(await fileToDataUrl(file));
          }
        }
      }
      if (imageUrls.length > 0) {
        processDataUrls(imageUrls);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  if (!open) return null;

  const handleFilesPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const urls = await Promise.all(Array.from(files).map((f) => fileToDataUrl(f)));
    e.target.value = '';
    await processDataUrls(urls);
  };

  const handleTextChange = (val: string) => {
    setRawText(val);
    if (val.trim()) {
      const parsed = parseScannedContent(val.trim());
      if (!textTitle) setTextTitle(parsed.summary || parsed.label);
      setTextFolderId(suggestFolder(parsed.category, folders));
    }
  };

  const handleSave = () => {
    const expiresAt = computeExpiresAt(retention);
    if (mode === 'image') {
      if (pendingList.length === 0) return;
      onSaveItems(
        pendingList.map((item) => ({
          title: item.title.trim() || 'Mã QR đã lưu',
          subtitle: item.subtitle,
          content: item.content,
          kind: 'qr',
          category: item.category,
          folderId: item.folderId,
          pinned,
          expiresAt,
          croppedPreviewUrl: item.previewPng,
          source: 'cropped',
        }))
      );
      onClose();
    } else {
      const clean = rawText.trim();
      if (!clean) return;
      const parsed = parseScannedContent(clean);
      onSaveItems([
        {
          title: textTitle.trim() || parsed.summary || parsed.label,
          subtitle: parsed.label,
          content: clean,
          kind: parsed.category === 'barcode' ? 'barcode' : 'qr',
          category: parsed.category,
          folderId: textFolderId,
          pinned,
          expiresAt,
          source: 'created',
        },
      ]);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1120]/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
            Thêm mã QR có sẵn vào Thư mục
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#475569] dark:text-slate-400 hover:bg-[#F8FAFC] dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0B1120] p-1 mb-4">
          <button
            type="button"
            onClick={() => setMode('image')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
              mode === 'image'
                ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <ImagePlus className="w-3.5 h-3.5" />
            Từ ảnh / Ctrl+V
          </button>
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
              mode === 'text'
                ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Từ văn bản / Chuỗi QR
          </button>
        </div>

        {mode === 'image' ? (
          <div className="space-y-3.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesPick}
              className="hidden"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-blue-300 dark:border-blue-700 bg-blue-50/60 dark:bg-blue-950/30 py-5 text-center hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
            >
              <ImagePlus className="w-6 h-6 text-[#2563EB] dark:text-blue-400 duotone-icon" />
              <span className="text-xs font-bold text-[#1D4ED8] dark:text-blue-300">
                {processing
                  ? 'Đang tự động cắt lõi & giải mã...'
                  : 'Chọn 1 hoặc nhiều ảnh QR (hoặc bấm Ctrl+V để dán ảnh)'}
              </span>
              <span className="text-[11px] text-[#475569] dark:text-slate-400">
                Hỗ trợ ảnh QR VietQR, MoMo, Zalo, Shopee — tự động cắt bỏ viền thừa
              </span>
            </button>

            {pendingList.length > 0 && (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {pendingList.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] p-3 flex gap-3 items-start"
                  >
                    <img
                      src={item.previewPng}
                      alt={item.title}
                      className="w-16 h-16 rounded-lg bg-white p-1 border border-[#E2E8F0] shrink-0 object-contain"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                        <span className="text-[11px] font-semibold text-[#1D4ED8] dark:text-blue-300 truncate">
                          {item.subtitle}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingList((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, title: val } : x))
                          );
                        }}
                        className="fintech-input py-1.5 text-xs"
                        placeholder="Tên gợi nhớ"
                      />
                      <select
                        value={item.folderId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingList((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, folderId: val } : x))
                          );
                        }}
                        className="fintech-input py-1.5 text-xs"
                      >
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#475569] dark:text-slate-300">
                  Nội dung / Chuỗi QR *
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const txt = await navigator.clipboard.readText();
                      if (txt) handleTextChange(txt);
                    } catch {
                      onToast('Không đọc được Clipboard');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-[#1D4ED8] dark:text-blue-300"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  Dán nhanh
                </button>
              </div>
              <textarea
                rows={3}
                value={rawText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="Dán URL, chuỗi VietQR, Wi-Fi hoặc văn bản bất kỳ..."
                className="fintech-input"
              />
            </div>

            <input
              type="text"
              value={textTitle}
              onChange={(e) => setTextTitle(e.target.value)}
              placeholder="Tên gợi nhớ"
              className="fintech-input"
            />

            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-[#2563EB] shrink-0" />
              <select
                value={textFolderId}
                onChange={(e) => setTextFolderId(e.target.value)}
                className="fintech-input"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Retention & Pin options */}
        <div className="mt-4 space-y-2.5 border-t border-[#E2E8F0] dark:border-slate-700 pt-3.5">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1.5">
              <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
              Thời hạn lưu trữ
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'forever', label: 'Vĩnh viễn' },
                  { id: '24h', label: '24 giờ' },
                  { id: '7d', label: '7 ngày' },
                  { id: '30d', label: '30 ngày' },
                ] as { id: RetentionDuration; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRetention(opt.id)}
                  className={`rounded-xl border py-1.5 text-[11px] font-semibold transition-all ${
                    retention === opt.id
                      ? 'border-[#1E3A8A] bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white'
                      : 'border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#475569] dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#F59E0B]/30 bg-[#FFFBEB]/60 dark:bg-amber-950/20 px-3.5 py-2 cursor-pointer">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-slate-200">
              <Pin className="w-3.5 h-3.5 text-[#D97706]" />
              Ghim lên đầu thư mục
            </span>
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </label>
        </div>

        <div className="mt-4 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 text-sm font-semibold text-[#475569] dark:text-slate-300"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={mode === 'image' ? pendingList.length === 0 : !rawText.trim()}
            onClick={handleSave}
            className="fintech-btn-primary flex-1 rounded-xl py-2.5 text-sm font-semibold"
          >
            Lưu ({mode === 'image' ? pendingList.length : 1})
          </button>
        </div>
      </div>
    </div>
  );
};
