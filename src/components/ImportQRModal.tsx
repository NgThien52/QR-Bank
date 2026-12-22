import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Folder,
  ImagePlus,
  Pin,
  Type,
  X,
} from 'lucide-react';
import type { SavedCodeItem, VaultFolder } from '../types';
import { extractQRCoreFromDataUrl, fileToDataUrl } from '../utils/qrExtractor';
import { detectSocialPrefix, parseScannedContent } from '../utils/parser';

export interface ImportedVaultDraft {
  title: string;
  subtitle?: string;
  content: string;
  kind: 'qr' | 'barcode';
  category: SavedCodeItem['category'];
  folderId: string;
  pinned: boolean;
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
  baseTitle: string;
  socialAlias: string;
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

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPendingList([]);
      setRawText('');
      setTextTitle('');
      setPinned(false);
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
          const resolvedTitle = parsed.suggestedTitle || parsed.summary || parsed.label;
          results.push({
            id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title: resolvedTitle,
            baseTitle: resolvedTitle,
            socialAlias: '',
            subtitle: parsed.suggestedSubtitle || parsed.summary || res.decodedText,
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
          source: 'created',
        },
      ]);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1120]/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#313F5B] border border-[#475A80] p-5 ">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-white">
            Thêm mã QR có sẵn vào Thư mục
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#F1F5F9] hover:bg-[#222C40]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#475A80] bg-[#222C40] p-1 mb-4">
          <button
            type="button"
            onClick={() => setMode('image')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
              mode === 'image'
                ? 'bg-[#2563EB] text-white '
                : 'text-[#F1F5F9]'
            }`}
          >
            <ImagePlus className="w-3.5 h-3.5 shrink-0" />
            Từ ảnh
          </button>
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg py-2 text-xs font-semibold transition-all ${
              mode === 'text'
                ? 'bg-[#2563EB] text-white '
                : 'text-[#F1F5F9]'
            }`}
          >
            <Type className="w-3.5 h-3.5 shrink-0" />
            Từ văn bản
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
              className="w-full flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-blue-300 bg-[#222C40] py-5 text-center hover:bg-[#222C40] transition-colors"
            >
              <ImagePlus className="w-6 h-6 text-[#60A5FA] duotone-icon" />
              <span className="text-xs font-bold text-[#93C5FD]">
                {processing
                  ? 'Đang cắt lõi & giải mã...'
                  : 'Chọn ảnh QR từ thiết bị'}
              </span>
              <span className="text-[11px] text-[#F1F5F9]">
                Hỗ trợ ảnh VietQR, MoMo, ZaloPay — tự động cắt viền thừa
              </span>
            </button>

            {pendingList.length > 0 && (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {pendingList.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#475A80] bg-[#222C40] p-3 flex gap-3 items-start"
                  >
                    <img
                      src={item.previewPng}
                      alt={item.title}
                      className="w-16 h-16 rounded-lg bg-white p-1 border border-[#475A80] shrink-0 object-contain"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                        <span className="text-[11px] font-mono font-semibold text-[#93C5FD] truncate">
                          {item.subtitle}
                        </span>
                      </div>
                      {(() => {
                        const prefix = detectSocialPrefix(item.content);
                        if (!prefix) return null;
                        return (
                          <input
                            type="text"
                            value={item.socialAlias}
                            onChange={(e) => {
                              const alias = e.target.value;
                              const nextTitle = alias.trim()
                                ? `${prefix} • ${alias.trim()}`
                                : item.baseTitle;
                              setPendingList((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? { ...x, socialAlias: alias, title: nextTitle }
                                    : x
                                )
                              );
                            }}
                            className="fintech-input py-1.5 text-xs"
                            placeholder={`Tên người dùng ${prefix} (VD: Nguyễn Thiện)`}
                          />
                        );
                      })()}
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
                <label className="text-xs font-semibold text-[#F1F5F9]">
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
                  className="inline-flex items-center gap-1 rounded-lg border border-[#475A80] bg-[#222C40] px-2 py-1 text-[11px] font-semibold text-[#93C5FD]"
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
              <Folder className="w-4 h-4 text-[#60A5FA] shrink-0" />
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

        {/* Pin option */}
        <div className="mt-4 space-y-2.5 border-t border-[#475A80] pt-3.5">
          <label className="flex items-center justify-between rounded-xl border border-[#4F648E] bg-[#222C40] px-3.5 py-2 cursor-pointer">
            <span className="flex items-center gap-2 text-xs font-semibold text-white">
              <Pin className="w-3.5 h-3.5 text-sky-300" />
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
            className="flex-1 rounded-xl border border-[#475A80] bg-[#222C40] py-2.5 text-sm font-semibold text-[#F1F5F9]"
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
