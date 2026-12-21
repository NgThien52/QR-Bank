import React, { useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';
import {
  BookmarkPlus,
  Copy,
  CreditCard,
  FileText,
  Nfc,
  Radio,
  ScanText,
  Upload,
} from 'lucide-react';
import type { QuickCopyItem, SavedCodeItem } from '../../types';
import { copyToClipboard } from '../../utils/native';
import { fileToDataUrl } from '../../utils/qrExtractor';
import { parseScannedContent } from '../../utils/parser';

interface OcrNfcSectionProps {
  vaultItems: SavedCodeItem[];
  onSaveAsQuickCopy: (item: Omit<QuickCopyItem, 'id' | 'createdAt' | 'useCount'>) => void;
  onSaveToVault: (draft: Omit<SavedCodeItem, 'id' | 'createdAt' | 'folderId' | 'pinned'>) => void;
  onToast: (msg: string) => void;
}

interface NDEFRecordLike {
  recordType: string;
  data?: DataView;
  encoding?: string;
}

interface NDEFMessageLike {
  records: NDEFRecordLike[];
}

interface NDEFReadingEventLike {
  serialNumber?: string;
  message: NDEFMessageLike;
}

interface NDEFReaderLike {
  scan: () => Promise<void>;
  write: (message: string | { records: { recordType: string; data: string }[] }) => Promise<void>;
  onreading: ((ev: NDEFReadingEventLike) => void) | null;
  onreadingerror: (() => void) | null;
}

export const OcrNfcSection: React.FC<OcrNfcSectionProps> = ({
  vaultItems,
  onSaveAsQuickCopy,
  onSaveToVault,
  onToast,
}) => {
  // OCR state
  const [ocrImageUrl, setOcrImageUrl] = useState('');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrText, setOcrText] = useState('');
  const ocrInputRef = useRef<HTMLInputElement>(null);

  // NFC state
  const nfcSupported =
    typeof window !== 'undefined' && 'NDEFReader' in (window as unknown as Record<string, unknown>);
  const [nfcMode, setNfcMode] = useState<'read' | 'write'>('read');
  const [nfcStatus, setNfcStatus] = useState<string>('');
  const [nfcReadResult, setNfcReadResult] = useState<string>('');
  const [nfcWriteText, setNfcWriteText] = useState<string>('');
  const [nfcBusy, setNfcBusy] = useState(false);

  const handleOcrFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const dataUrl = await fileToDataUrl(file);
    setOcrImageUrl(dataUrl);
    setOcrText('');
    setOcrProgress(0);
    setOcrRunning(true);

    try {
      const worker = await createWorker('vie+eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setOcrProgress(Math.round(m.progress * 100));
          }
        },
      });
      const {
        data: { text },
      } = await worker.recognize(dataUrl);
      await worker.terminate();
      setOcrText(text.trim());
      onToast(text.trim() ? 'Đã trích xuất văn bản hoàn tất!' : 'Không nhận diện được chữ trong ảnh.');
    } catch {
      onToast('Lỗi khởi chạy OCR. Hãy kiểm tra kết nối khi tải gói ngôn ngữ lần đầu.');
    } finally {
      setOcrRunning(false);
    }
  };

  const getNdefReader = (): NDEFReaderLike | null => {
    const w = window as unknown as { NDEFReader?: new () => NDEFReaderLike };
    if (!w.NDEFReader) return null;
    return new w.NDEFReader();
  };

  const handleNfcRead = async () => {
    const reader = getNdefReader();
    if (!reader) {
      setNfcStatus('Thiết bị hoặc trình duyệt hiện tại không hỗ trợ Web NFC.');
      return;
    }
    try {
      setNfcBusy(true);
      setNfcStatus('Hãy chạm lưng điện thoại vào thẻ NFC...');
      await reader.scan();
      reader.onreading = (event) => {
        const decoder = new TextDecoder();
        const lines: string[] = [];
        for (const rec of event.message.records) {
          if (rec.data) {
            lines.push(decoder.decode(rec.data));
          }
        }
        const combined = lines.join('\n').trim();
        setNfcReadResult(combined || '(Thẻ NFC trống)');
        setNfcStatus(`Đã đọc thẻ NFC (Serial: ${event.serialNumber || 'N/A'})`);
        setNfcBusy(false);
        onToast('Đã đọc dữ liệu thẻ NFC!');
      };
      reader.onreadingerror = () => {
        setNfcStatus('Không thể đọc thẻ NFC. Hãy thử chạm lại.');
        setNfcBusy(false);
      };
    } catch (err) {
      setNfcBusy(false);
      setNfcStatus(
        err instanceof Error
          ? `Không thể bật NFC: ${err.message}`
          : 'Vui lòng bật NFC trên thiết bị và cấp quyền.'
      );
    }
  };

  const handleNfcWrite = async () => {
    const content = nfcWriteText.trim();
    if (!content) {
      onToast('Vui lòng nhập hoặc chọn nội dung cần ghi lên thẻ NFC');
      return;
    }
    const writer = getNdefReader();
    if (!writer) {
      setNfcStatus('Thiết bị hoặc trình duyệt hiện tại không hỗ trợ Web NFC.');
      return;
    }
    try {
      setNfcBusy(true);
      setNfcStatus('Chạm điện thoại vào thẻ NFC trống để ghi dữ liệu...');
      const isUrl = /^https?:\/\//i.test(content);
      await writer.write(
        isUrl
          ? { records: [{ recordType: 'url', data: content }] }
          : { records: [{ recordType: 'text', data: content }] }
      );
      setNfcStatus('✓ Ghi dữ liệu lên thẻ NFC thành công!');
      onToast('Đã ghi dữ liệu lên thẻ NFC!');
    } catch (err) {
      setNfcStatus(
        err instanceof Error
          ? `Lỗi ghi NFC: ${err.message}`
          : 'Không thể ghi thẻ NFC. Kiểm tra thẻ có bị khóa ghi không.'
      );
    } finally {
      setNfcBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. OFFLINE OCR TEXT EXTRACTOR */}
      <div className="fintech-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
            <ScanText className="w-5 h-5 duotone-icon" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Trích xuất văn bản từ ảnh (OCR Tiếng Việt &amp; Anh)
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400">
              Tải ảnh hóa đơn, danh thiếp hoặc ảnh chụp màn hình để bóc tách toàn bộ chữ với Tesseract.js.
            </p>
          </div>
        </div>

        <input
          ref={ocrInputRef}
          type="file"
          accept="image/*"
          onChange={handleOcrFile}
          className="hidden"
        />
        <button
          type="button"
          disabled={ocrRunning}
          onClick={() => ocrInputRef.current?.click()}
          className="fintech-btn-primary w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
        >
          <Upload className="w-4 h-4" />
          {ocrRunning ? `Đang nhận diện chữ (${ocrProgress}%)...` : 'Chọn ảnh để trích xuất chữ'}
        </button>

        {ocrRunning && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100 dark:bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] transition-all"
              style={{ width: `${ocrProgress}%` }}
            />
          </div>
        )}

        {ocrImageUrl && (
          <img
            src={ocrImageUrl}
            alt="OCR Source"
            className="max-h-48 w-full object-contain rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC]"
          />
        )}

        {ocrText && (
          <div className="space-y-2.5">
            <textarea
              rows={5}
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              className="fintech-input text-xs leading-relaxed"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(ocrText);
                  onToast('Đã sao chép toàn bộ văn bản OCR');
                }}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100"
              >
                <Copy className="w-3.5 h-3.5 text-[#2563EB]" />
                Sao chép toàn bộ
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstLine = ocrText.split('\n')[0]?.slice(0, 32) || 'Văn bản OCR';
                  onSaveAsQuickCopy({
                    title: firstLine,
                    value: ocrText,
                    note: 'Trích xuất từ ảnh OCR',
                    category: 'identity',
                  });
                  onToast('Đã lưu vào Thẻ Copy 1 chạm!');
                }}
                className="fintech-btn-primary flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Lưu Thẻ Copy 1 chạm
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. NFC TAG READER & WRITER */}
      <div className="fintech-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] dark:bg-amber-950/50 text-[#B45309] dark:text-amber-300">
            <Nfc className="w-5 h-5 duotone-icon" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Đọc &amp; Ghi Thẻ NFC (NDEF)
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400">
              Chạm lưng điện thoại vào thẻ NFC để đọc/ghi liên kết, Wi-Fi hoặc danh bạ nhanh chóng.
            </p>
          </div>
        </div>

        {!nfcSupported && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            Thiết bị hoặc trình duyệt này chưa hỗ trợ Web NFC API (NFC khả dụng trên Chrome Android có phần cứng NFC và đã bật NFC trong Cài đặt).
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] p-1">
          <button
            type="button"
            onClick={() => setNfcMode('read')}
            className={`rounded-lg py-2 text-xs font-semibold ${
              nfcMode === 'read'
                ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            Đọc thẻ NFC
          </button>
          <button
            type="button"
            onClick={() => setNfcMode('write')}
            className={`rounded-lg py-2 text-xs font-semibold ${
              nfcMode === 'write'
                ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            Ghi thẻ NFC
          </button>
        </div>

        {nfcMode === 'read' ? (
          <div className="space-y-3">
            <button
              type="button"
              disabled={nfcBusy}
              onClick={handleNfcRead}
              className="fintech-btn-primary w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
            >
              <Radio className="w-4 h-4" />
              {nfcBusy ? 'Đang chờ chạm thẻ NFC...' : 'Bắt đầu quét thẻ NFC'}
            </button>

            {nfcReadResult && (
              <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] p-3 space-y-2">
                <p className="text-xs font-semibold text-[#0F172A] dark:text-white break-all">
                  {nfcReadResult}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(nfcReadResult);
                      onToast('Đã sao chép dữ liệu NFC');
                    }}
                    className="flex-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 py-1.5 text-xs font-semibold"
                  >
                    Sao chép
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = parseScannedContent(nfcReadResult);
                      onSaveToVault({
                        title: parsed.summary || parsed.label,
                        subtitle: `NFC • ${parsed.label}`,
                        content: nfcReadResult,
                        kind: 'qr',
                        category: parsed.category,
                        source: 'scanned',
                      });
                    }}
                    className="flex-1 flex items-center justify-center gap-1 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 py-1.5 text-xs font-semibold text-[#B45309] dark:text-amber-300"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Lưu vào QR Bank
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {vaultItems.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
                  Chọn nhanh từ Thư mục cá nhân
                </label>
                <select
                  onChange={(e) => {
                    if (e.target.value) setNfcWriteText(e.target.value);
                  }}
                  defaultValue=""
                  className="fintech-input"
                >
                  <option value="">-- Chọn mã đã lưu (tùy chọn) --</option>
                  {vaultItems.map((v) => (
                    <option key={v.id} value={v.content}>
                      {v.title} ({v.category})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <textarea
              rows={3}
              value={nfcWriteText}
              onChange={(e) => setNfcWriteText(e.target.value)}
              placeholder="Nhập URL (https://...), Wi-Fi hoặc văn bản cần ghi lên thẻ NFC..."
              className="fintech-input"
            />
            <button
              type="button"
              disabled={nfcBusy || !nfcWriteText.trim()}
              onClick={handleNfcWrite}
              className="fintech-btn-primary w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
            >
              <FileText className="w-4 h-4" />
              {nfcBusy ? 'Đang ghi lên thẻ NFC...' : 'Ghi dữ liệu lên thẻ NFC'}
            </button>
          </div>
        )}

        {nfcStatus && (
          <p className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-300">
            {nfcStatus}
          </p>
        )}
      </div>
    </div>
  );
};
