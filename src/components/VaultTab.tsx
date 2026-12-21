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
  className = 'w-4 h-4 duotone-icon',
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
      `qrbank_backup_${dateTag}.json`,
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
    <div className="space-y-4 pb-4">
      {/* Backup & Create Folder Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCreatingFolder((v) => !v)}
          className="fintech-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
        >
          <FolderPlus className="w-4 h-4 duotone-icon" />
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
            className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] shadow-sm hover:border-[#10B981]"
          >
            <Download className="w-3.5 h-3.5 text-[#059669] duotone-icon" />
            Sao lưu
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] shadow-sm hover:border-[#10B981]"
          >
            <Upload className="w-3.5 h-3.5 text-[#D97706] duotone-icon" />
            Khôi phục
          </button>
        </div>
      </div>

      {/* New Folder Input */}
      {creatingFolder && (
        <div className="fintech-card p-3 flex gap-2">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Tên thư mục mới..."
            className="fintech-input flex-1"
          />
          <button
            type="button"
            onClick={() => {
              if (!newFolderName.trim()) return;
              onCreateFolder(newFolderName.trim());
              setNewFolderName('');
              setCreatingFolder(false);
            }}
            className="fintech-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Tạo
          </button>
        </div>
      )}

      {/* Folder Pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar py-1 px-0.5">
        <button
          type="button"
          onClick={() => setSelectedFolderId('all')}
          className={`flex shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition-all ${
            selectedFolderId === 'all'
              ? 'border-[#064E3B] bg-gradient-to-br from-[#064E3B] to-[#047857] text-white shadow-emerald-glow'
              : 'border-[#E2E8F0] bg-white text-[#475569] shadow-sm hover:text-[#0F172A]'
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
              className={`flex shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'border-[#064E3B] bg-gradient-to-br from-[#064E3B] to-[#047857] text-white shadow-emerald-glow'
                  : 'border-[#E2E8F0] bg-white text-[#475569] shadow-sm hover:text-[#0F172A]'
              }`}
            >
              <FolderIcon
                icon={folder.icon}
                className={`w-3.5 h-3.5 duotone-icon ${
                  active ? 'text-[#FDE68A]' : 'text-[#059669]'
                }`}
              />
              <span>{folder.name}</span>
              <span className="opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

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
              className="text-xs font-medium text-red-600 hover:underline flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa thư mục này
            </button>
          </div>
        )}

      {/* Vault Items List */}
      {visibleItems.length === 0 ? (
        <div className="fintech-card p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
            <Folder className="w-6 h-6 duotone-icon" />
          </span>
          <p className="text-sm font-bold text-[#0F172A]">Chưa có mã nào được lưu</p>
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
                className={`fintech-card p-3.5 flex items-center gap-3 transition-all ${
                  item.pinned ? 'border-[#F59E0B]/50 ring-1 ring-[#F59E0B]/15' : ''
                }`}
              >
                <div
                  onClick={() => onOpenFullscreen(item)}
                  className="flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    {item.pinned && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#FEF3C7] text-[#D97706] shrink-0">
                        <Pin className="w-3 h-3 duotone-icon" />
                      </span>
                    )}
                    <h4 className="text-sm font-bold text-[#0F172A] truncate">
                      {item.title}
                    </h4>
                  </div>
                  <p className="mt-0.5 text-xs text-[#475569] truncate">
                    {item.subtitle || item.content}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[11px]">
                    <span className="rounded-md border border-[#059669]/20 bg-[#ECFDF5] px-2 py-0.5 font-medium text-[#064E3B]">
                      {folder?.name || 'Thư mục'}
                    </span>
                    <span className="rounded-md bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 uppercase font-medium text-[#475569]">
                      {item.kind === 'barcode' ? item.barcodeFormat : item.category}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenFullscreen(item)}
                    title="Phóng to & tăng độ sáng để quét"
                    className="fintech-btn-primary rounded-xl p-2"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                    className={`rounded-xl border p-2 transition-colors ${
                      item.pinned
                        ? 'border-[#F59E0B]/40 bg-[#FFFBEB] text-[#D97706]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {item.pinned ? (
                      <PinOff className="w-4 h-4" />
                    ) : (
                      <Pin className="w-4 h-4 duotone-icon" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    title="Xóa mã"
                    className="rounded-xl border border-[#E2E8F0] bg-white p-2 text-[#475569] hover:text-red-600 hover:border-red-200"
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
