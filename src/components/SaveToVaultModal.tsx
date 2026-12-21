import React, { useState } from 'react';
import { Clock, Folder, Pin, X } from 'lucide-react';
import type { RetentionDuration, VaultFolder } from '../types';

interface SaveToVaultModalProps {
  open: boolean;
  folders: VaultFolder[];
  defaultTitle: string;
  defaultFolderId?: string;
  onClose: () => void;
  onConfirm: (data: {
    title: string;
    folderId: string;
    pinned: boolean;
    retention: RetentionDuration;
    expiryDate?: string;
  }) => void;
}

export const SaveToVaultModal: React.FC<SaveToVaultModalProps> = ({
  open,
  folders,
  defaultTitle,
  defaultFolderId,
  onClose,
  onConfirm,
}) => {
  const [title, setTitle] = useState(defaultTitle);
  const [folderId, setFolderId] = useState(defaultFolderId || folders[0]?.id || 'folder-links');
  const [pinned, setPinned] = useState(false);
  const [retention, setRetention] = useState<RetentionDuration>('forever');
  const [expiryDate, setExpiryDate] = useState('');

  React.useEffect(() => {
    if (open) {
      setTitle(defaultTitle);
      setFolderId(defaultFolderId || folders[0]?.id || 'folder-links');
      setPinned(false);
      setRetention('forever');
      setExpiryDate('');
    }
  }, [open, defaultTitle, defaultFolderId, folders]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1120]/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
            Lưu vào Thư mục cá nhân
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#475569] dark:text-slate-400 hover:bg-[#F8FAFC] dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1.5">
              Tên gợi nhớ
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Vietcombank cá nhân, Wi-Fi nhà..."
              className="fintech-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1.5">
              Chọn thư mục
            </label>
            <div className="grid grid-cols-1 gap-2 max-h-40 overflow-y-auto">
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolderId(f.id)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all ${
                    folderId === f.id
                      ? 'border-[#1E3A8A] bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white font-semibold shadow-sm'
                      : 'border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-slate-200 hover:border-[#3B82F6]'
                  }`}
                >
                  <Folder
                    className={`w-4 h-4 shrink-0 duotone-icon ${
                      folderId === f.id ? 'text-[#FDE68A]' : 'text-[#2563EB] dark:text-blue-400'
                    }`}
                  />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          </div>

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
                      : 'border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] text-[#475569] dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] dark:text-slate-300 mb-1">
              Ngày hết hạn / Hạn bảo hành (tùy chọn)
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="fintech-input"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#F59E0B]/30 bg-[#FFFBEB]/60 dark:bg-amber-950/20 px-3.5 py-2.5 cursor-pointer">
            <span className="flex items-center gap-2 text-sm font-medium text-[#0F172A] dark:text-slate-200">
              <Pin className="w-4 h-4 text-[#D97706] duotone-icon" />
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

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 text-sm font-semibold text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC]"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm({
                title: title.trim() || defaultTitle || 'Mã QR đã lưu',
                folderId,
                pinned,
                retention,
                expiryDate: expiryDate || undefined,
              })
            }
            className="fintech-btn-primary flex-1 rounded-xl py-2.5 text-sm font-semibold"
          >
            Lưu mã
          </button>
        </div>
      </div>
    </div>
  );
};
