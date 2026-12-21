import React, { useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Download,
  Folder,
  FolderPlus,
  Landmark,
  Link2,
  Maximize2,
  Pin,
  PinOff,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import type { SavedCodeItem, VaultFolder } from '../types';
import { createBackupJson, parseBackupJson } from '../utils/storage';
import { saveTextAsFile } from '../utils/native';

interface VaultTabProps {
  folders: VaultFolder[];
  items: SavedCodeItem[];
  historyItems: SavedCodeItem[];
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onTogglePin: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onImportBackup: (data: {
    folders: VaultFolder[];
    vaultItems: SavedCodeItem[];
    historyItems?: SavedCodeItem[];
  }) => void;
  onOpenFullscreen: (item: SavedCodeItem) => void;
  onToast: (msg: string) => void;
}

const FolderIcon: React.FC<{ icon: VaultFolder['icon']; className?: string }> = ({
  icon,
  className = 'w-4 h-4',
}) => {
  switch (icon) {
    case 'bank':
      return <Landmark className={className} />;
    case 'link':
      return <Link2 className={className} />;
    case 'wifi':
      return <Wifi className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    default:
      return <Folder className={className} />;
  }
};

export const VaultTab: React.FC<VaultTabProps> = ({
  folders,
  items,
  historyItems,
  onCreateFolder,
  onDeleteFolder,
  onTogglePin,
  onDeleteItem,
  onImportBackup,
  onOpenFullscreen,
  onToast,
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const importInputRef = useRef<HTMLInputElement>(null);

  const visibleItems = useMemo(() => {
    const filtered =
      selectedFolderId === 'all'
        ? items
        : items.filter((i) => i.folderId === selectedFolderId);

    return [...filtered].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });
  }, [items, selectedFolderId]);

  const handleExportJson = async () => {
    const json = createBackupJson(folders, items, historyItems);
    const dateTag = new Date().toISOString().slice(0, 10);
    const res = await saveTextAsFile(
      json,
      `qrmaster_backup_${dateTag}.json`,
      'application/json;charset=utf-8'
    );
    onToast(res.message);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackupJson(String(reader.result || ''));
        onImportBackup({
          folders: parsed.folders,
          vaultItems: parsed.vaultItems,
          historyItems: parsed.historyItems,
        });
        onToast(`Đã khôi phục ${parsed.vaultItems.length} mã từ bản sao lưu!`);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Tệp JSON không hợp lệ.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Backup & Create Folder Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCreatingFolder((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl bg-[#0A0A0D] px-3.5 py-2 text-xs font-semibold text-white"
        >
          <FolderPlus className="w-4 h-4" />
          Thư mục mới
        </button>

        <div className="flex items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0A0A0D]"
          >
            <Download className="w-3.5 h-3.5" />
            Sao lưu
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0A0A0D]"
          >
            <Upload className="w-3.5 h-3.5" />
            Khôi phục
          </button>
        </div>
      </div>

      {/* New Folder Input */}
      {creatingFolder && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex gap-2">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Tên thư mục mới..."
            className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0A0A0D] focus:border-[#0A0A0D] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (!newFolderName.trim()) return;
              onCreateFolder(newFolderName.trim());
              setNewFolderName('');
              setCreatingFolder(false);
            }}
            className="rounded-xl bg-[#0A0A0D] px-4 py-2 text-xs font-semibold text-white"
          >
            Tạo
          </button>
        </div>
      )}

      {/* Folder Pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedFolderId('all')}
          className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
            selectedFolderId === 'all'
              ? 'border-[#0A0A0D] bg-[#0A0A0D] text-white'
              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
          }`}
        >
          Tất cả ({items.length})
        </button>

        {folders.map((folder) => {
          const count = items.filter((i) => i.folderId === folder.id).length;
          const active = selectedFolderId === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => setSelectedFolderId(folder.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
                active
                  ? 'border-[#0A0A0D] bg-[#0A0A0D] text-white'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
              }`}
            >
              <FolderIcon icon={folder.icon} className="w-3.5 h-3.5" />
              <span>{folder.name}</span>
              <span className="opacity-70">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Delete custom folder button when a non-default folder is selected */}
      {selectedFolderId !== 'all' &&
        !['folder-bank', 'folder-links', 'folder-wifi', 'folder-work'].includes(
          selectedFolderId
        ) && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onDeleteFolder(selectedFolderId);
                setSelectedFolderId('all');
              }}
              className="text-xs text-red-600 hover:underline flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa thư mục này
            </button>
          </div>
        )}

      {/* Vault Items List */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center">
          <Folder className="w-8 h-8 mx-auto text-[#475569] mb-2" />
          <p className="text-sm font-medium text-[#0A0A0D]">Chưa có mã nào được lưu</p>
          <p className="mt-1 text-xs text-[#475569]">
            Hãy tạo mã ở tab Tạo mã hoặc quét mã rồi bấm &quot;Lưu vào Thư mục&quot;.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const folder = folders.find((f) => f.id === item.folderId);
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 flex items-center gap-3"
              >
                <div
                  onClick={() => onOpenFullscreen(item)}
                  className="flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    {item.pinned && (
                      <Pin className="w-3.5 h-3.5 text-[#0A0A0D] shrink-0 fill-[#0A0A0D]" />
                    )}
                    <h4 className="text-sm font-semibold text-[#0A0A0D] truncate">
                      {item.title}
                    </h4>
                  </div>
                  <p className="mt-0.5 text-xs text-[#475569] truncate">
                    {item.subtitle || item.content}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#475569]">
                    <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5">
                      {folder?.name || 'Thư mục'}
                    </span>
                    <span className="uppercase">{item.kind === 'barcode' ? item.barcodeFormat : item.category}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenFullscreen(item)}
                    title="Phóng to & tăng độ sáng để quét"
                    className="rounded-xl bg-[#0A0A0D] p-2 text-white"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 text-[#475569] hover:text-[#0A0A0D]"
                  >
                    {item.pinned ? (
                      <PinOff className="w-4 h-4" />
                    ) : (
                      <Pin className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    title="Xóa mã"
                    className="rounded-xl border border-[#E2E8F0] bg-white p-2 text-[#475569] hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
