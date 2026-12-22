import React, { useState } from 'react';
import { Folder, Pin, User, X } from 'lucide-react';
import type { VaultFolder } from '../types';
import { detectSocialPrefix } from '../utils/parser';

interface SaveToVaultModalProps {
  open: boolean;
  folders: VaultFolder[];
  defaultTitle: string;
  defaultContent?: string;
  defaultFolderId?: string;
  onClose: () => void;
  onConfirm: (data: {
    title: string;
    folderId: string;
    pinned: boolean;
    expiryDate?: string;
  }) => void;
}

export const SaveToVaultModal: React.FC<SaveToVaultModalProps> = ({
  open,
  folders,
  defaultTitle,
  defaultContent = '',
  defaultFolderId,
  onClose,
  onConfirm,
}) => {
  const [title, setTitle] = useState(defaultTitle);
  const [socialAlias, setSocialAlias] = useState('');
  const [folderId, setFolderId] = useState(defaultFolderId || folders[0]?.id || 'folder-links');
  const [pinned, setPinned] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');

  const socialPrefix = detectSocialPrefix(defaultContent || defaultTitle);

  React.useEffect(() => {
    if (open) {
      setTitle(defaultTitle);
      setSocialAlias('');
      setFolderId(defaultFolderId || folders[0]?.id || 'folder-links');
      setPinned(false);
      setExpiryDate('');
    }
  }, [open, defaultTitle, defaultFolderId, folders]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1120]/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#313F5B] border border-[#475A80] p-5 ">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-white">
            Lưu vào Thư mục cá nhân
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#F1F5F9] hover:bg-[#222C40]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {socialPrefix && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-sky-300 mb-1.5">
                <User className="w-3.5 h-3.5" />
                Tên người dùng / Tên gợi nhớ ({socialPrefix})
              </label>
              <input
                type="text"
                value={socialAlias}
                onChange={(e) => {
                  const alias = e.target.value;
                  setSocialAlias(alias);
                  setTitle(alias.trim() ? `${socialPrefix} • ${alias.trim()}` : defaultTitle);
                }}
                placeholder={`VD: Nguyễn Thiện → ${socialPrefix} • Nguyễn Thiện`}
                className="fintech-input"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
              Tiêu đề hiển thị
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
            <label className="block text-xs font-semibold text-[#F1F5F9] mb-1.5">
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
                      ? 'border-[#2563EB] bg-[#2563EB] text-white font-semibold '
                      : 'border-[#475A80] bg-[#222C40] text-white hover:border-[#3B82F6]'
                  }`}
                >
                  <Folder
                    className={`w-4 h-4 shrink-0 duotone-icon ${
                      folderId === f.id ? 'text-white' : 'text-[#60A5FA]'
                    }`}
                  />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F1F5F9] mb-1">
              Ngày hết hạn / Hạn bảo hành (tùy chọn)
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="fintech-input"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#4F648E] bg-[#222C40] px-3.5 py-2.5 cursor-pointer">
            <span className="flex items-center gap-2 text-sm font-medium text-white">
              <Pin className="w-4 h-4 text-sky-300 duotone-icon" />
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
            className="flex-1 rounded-xl border border-[#475A80] bg-[#222C40] py-2.5 text-sm font-semibold text-[#F1F5F9] hover:bg-[#222C40]"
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
