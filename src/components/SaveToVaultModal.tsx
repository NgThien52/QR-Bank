import React, { useState } from 'react';
import { Folder, Pin, X } from 'lucide-react';
import type { VaultFolder } from '../types';

interface SaveToVaultModalProps {
  open: boolean;
  folders: VaultFolder[];
  defaultTitle: string;
  defaultFolderId?: string;
  onClose: () => void;
  onConfirm: (data: { title: string; folderId: string; pinned: boolean }) => void;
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

  React.useEffect(() => {
    if (open) {
      setTitle(defaultTitle);
      setFolderId(defaultFolderId || folders[0]?.id || 'folder-links');
      setPinned(false);
    }
  }, [open, defaultTitle, defaultFolderId, folders]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/45 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-[#0F172A]">Lưu vào Thư mục cá nhân</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#475569] hover:bg-[#F8FAFC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">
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
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">
              Chọn thư mục
            </label>
            <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolderId(f.id)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all ${
                    folderId === f.id
                      ? 'border-[#064E3B] bg-gradient-to-r from-[#064E3B] to-[#059669] text-white font-semibold shadow-sm'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#10B981]'
                  }`}
                >
                  <Folder
                    className={`w-4 h-4 shrink-0 duotone-icon ${
                      folderId === f.id ? 'text-[#FDE68A]' : 'text-[#059669]'
                    }`}
                  />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#F59E0B]/30 bg-[#FFFBEB]/60 px-3.5 py-2.5 cursor-pointer">
            <span className="flex items-center gap-2 text-sm font-medium text-[#0F172A]">
              <Pin className="w-4 h-4 text-[#D97706] duotone-icon" />
              Ghim lên đầu thư mục
            </span>
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
          </label>
        </div>

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[#E2E8F0] bg-white py-2.5 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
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
