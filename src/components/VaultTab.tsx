import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Briefcase,
  Calendar,
  Clock,
  CreditCard,
  Download,
  Eye,
  Folder,
  FolderPlus,
  ImagePlus,
  KeyRound,
  Landmark,
  Link2,
  Lock,
  LockOpen,
  Maximize2,
  Pin,
  PinOff,
  Search,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import type {
  LoyaltyCardItem,
  QuickCopyItem,
  SavedCodeItem,
  VaultFolder,
} from '../types';
import { createBackupJson, parseBackupJson } from '../utils/storage';
import { saveTextAsFile } from '../utils/native';
import { formatRemainingTime, getExpiryStatus, hashPin } from '../utils/security';
import { DEFAULT_QR_STYLE, renderBarcodeOutputs, renderQRToPngDataUrl } from '../utils/qrRenderer';
import { ImportQRModal, type ImportedVaultDraft } from './ImportQRModal';
import { CardExporterModal } from './CardExporterModal';

interface VaultTabProps {
  folders: VaultFolder[];
  items: SavedCodeItem[];
  historyItems: SavedCodeItem[];
  loyaltyCards: LoyaltyCardItem[];
  quickCopyItems: QuickCopyItem[];
  privacyMode: boolean;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onSetFolderPin: (folderId: string, pinHash: string | undefined) => void;
  onImportItems: (drafts: ImportedVaultDraft[]) => void;
  onTogglePin: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onImportBackup: (data: {
    folders: VaultFolder[];
    vaultItems: SavedCodeItem[];
    historyItems?: SavedCodeItem[];
    loyaltyCards?: LoyaltyCardItem[];
    quickCopyItems?: QuickCopyItem[];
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
  loyaltyCards,
  quickCopyItems,
  privacyMode,
  onCreateFolder,
  onDeleteFolder,
  onSetFolderPin,
  onImportItems,
  onTogglePin,
  onDeleteItem,
  onImportBackup,
  onOpenFullscreen,
  onToast,
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  // Search & Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'pinned' | 'newest' | 'most_used'>('pinned');

  // Folder PIN Lock state
  const [unlockedFolderIds, setUnlockedFolderIds] = useState<Record<string, boolean>>({});
  const [pinEntry, setPinEntry] = useState('');
  const [pinSetupFolderId, setPinSetupFolderId] = useState<string | null>(null);
  const [newPinValue, setNewPinValue] = useState('');

  // Smart Card Exporter state
  const [cardTarget, setCardTarget] = useState<{
    item: SavedCodeItem;
    pngUrl: string;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);

  const selectedFolder = folders.find((f) => f.id === selectedFolderId);
  const isSelectedFolderLocked = Boolean(
    selectedFolder?.pinHash && !unlockedFolderIds[selectedFolder.id]
  );

  // Map of locked folder IDs for "all" view
  const lockedFolderSet = useMemo(() => {
    const s = new Set<string>();
    folders.forEach((f) => {
      if (f.pinHash && !unlockedFolderIds[f.id]) s.add(f.id);
    });
    return s;
  }, [folders, unlockedFolderIds]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (selectedFolderId === 'all') {
        if (item.folderId && lockedFolderSet.has(item.folderId)) return false;
      } else {
        if (item.folderId !== selectedFolderId) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'pinned') {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.createdAt - a.createdAt;
      }
      if (sortBy === 'most_used') {
        const diff = (b.useCount || 0) - (a.useCount || 0);
        return diff !== 0 ? diff : b.createdAt - a.createdAt;
      }
      return b.createdAt - a.createdAt;
    });
  }, [items, selectedFolderId, lockedFolderSet, searchQuery, sortBy]);

  const handleUnlockFolder = async () => {
    if (!selectedFolder?.pinHash) return;
    if (!/^\d{4}$/.test(pinEntry)) {
      onToast('Vui lòng nhập đủ 4 chữ số PIN');
      return;
    }
    const hashed = await hashPin(pinEntry);
    if (hashed === selectedFolder.pinHash) {
      setUnlockedFolderIds((prev) => ({ ...prev, [selectedFolder.id]: true }));
      setPinEntry('');
      onToast(`Đã mở khóa "${selectedFolder.name}"`);
    } else {
      onToast('Mã PIN không chính xác');
      setPinEntry('');
    }
  };

  const handleSavePinSetup = async () => {
    if (!pinSetupFolderId) return;
    if (!/^\d{4}$/.test(newPinValue)) {
      onToast('Mã PIN phải gồm đúng 4 chữ số');
      return;
    }
    const hashed = await hashPin(newPinValue);
    onSetFolderPin(pinSetupFolderId, hashed);
    setUnlockedFolderIds((prev) => ({ ...prev, [pinSetupFolderId]: true }));
    setPinSetupFolderId(null);
    setNewPinValue('');
    onToast('Đã cài mã PIN bảo vệ thư mục (SHA-256)');
  };

  const handleExportJson = async () => {
    const json = createBackupJson(
      folders,
      items,
      historyItems,
      loyaltyCards,
      quickCopyItems
    );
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
          loyaltyCards: parsed.loyaltyCards,
          quickCopyItems: parsed.quickCopyItems,
        });
        onToast(`Đã khôi phục ${parsed.vaultItems.length} mã từ bản sao lưu!`);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Tệp JSON không hợp lệ.');
      }
    };
    reader.readAsText(file);
  };

  const openCardExporterFor = async (item: SavedCodeItem) => {
    try {
      let pngUrl = item.croppedPreviewUrl || '';
      if (!pngUrl) {
        if (item.kind === 'barcode') {
          pngUrl = renderBarcodeOutputs(
            item.content,
            item.barcodeFormat || 'CODE128',
            item.style?.fgColor || '#0F172A',
            item.style?.bgColor || '#FFFFFF'
          ).pngDataUrl;
        } else {
          pngUrl = await renderQRToPngDataUrl(
            item.content,
            item.style || DEFAULT_QR_STYLE,
            1024
          );
        }
      }
      setCardTarget({ item, pngUrl });
    } catch {
      onToast('Không thể tạo thẻ cho mã này.');
    }
  };

  return (
    <div className="space-y-4 pb-4">
      {/* Top Toolbar: + Thêm QR có sẵn & + Thư mục mới & Backup */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="fintech-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
          >
            <ImagePlus className="w-4 h-4 duotone-icon" />
            + Thêm QR có sẵn
          </button>
          <button
            type="button"
            onClick={() => setCreatingFolder((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-3 py-2.5 text-xs font-semibold text-blue-700 dark:text-blue-300"
          >
            <FolderPlus className="w-4 h-4 duotone-icon" />
            + Thư mục mới
          </button>
        </div>

        <div className="flex items-center gap-1.5">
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
            className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100 shadow-sm hover:border-[#3B82F6]"
            title="Sao lưu JSON"
          >
            <Download className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400 duotone-icon" />
            Sao lưu
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100 shadow-sm hover:border-[#3B82F6]"
            title="Khôi phục JSON"
          >
            <Upload className="w-3.5 h-3.5 text-[#D97706] duotone-icon" />
            Khôi phục
          </button>
        </div>
      </div>

      {/* Quick Search & Sort Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#2563EB] dark:text-blue-400 duotone-icon absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên mã, nội dung, ngân hàng..."
            className="fintech-input pl-10 bg-white dark:bg-[#1E293B] shadow-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] px-3 py-2 shadow-sm">
          <ArrowUpDown className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400 shrink-0" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'pinned' | 'newest' | 'most_used')}
            className="bg-transparent text-xs font-semibold text-[#0F172A] dark:text-slate-100 focus:outline-none"
          >
            <option value="pinned" className="dark:bg-[#1E293B]">
              Ghim lên đầu
            </option>
            <option value="newest" className="dark:bg-[#1E293B]">
              Mới nhất
            </option>
            <option value="most_used" className="dark:bg-[#1E293B]">
              Dùng nhiều nhất
            </option>
          </select>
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

      {/* Folder Pills with Lock Indicator */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar py-1 px-0.5">
        <button
          type="button"
          onClick={() => {
            setSelectedFolderId('all');
            setPinEntry('');
          }}
          className={`flex shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition-all ${
            selectedFolderId === 'all'
              ? 'border-[#1E3A8A] bg-gradient-to-br from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
              : 'border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] text-[#475569] dark:text-slate-300 shadow-sm'
          }`}
        >
          Tất cả ({items.filter((i) => !i.folderId || !lockedFolderSet.has(i.folderId)).length})
        </button>

        {folders.map((folder) => {
          const count = items.filter((i) => i.folderId === folder.id).length;
          const active = selectedFolderId === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => {
                setSelectedFolderId(folder.id);
                setPinEntry('');
              }}
              className={`flex shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'border-[#1E3A8A] bg-gradient-to-br from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
                  : 'border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] text-[#475569] dark:text-slate-300 shadow-sm'
              }`}
            >
              <FolderIcon
                icon={folder.icon}
                className={`w-3.5 h-3.5 duotone-icon ${
                  active ? 'text-[#FDE68A]' : 'text-[#2563EB] dark:text-blue-400'
                }`}
              />
              <span>{folder.name}</span>
              {folder.pinHash && (
                <Lock
                  className={`w-3 h-3 ${
                    active ? 'text-[#FDE68A]' : 'text-[#D97706]'
                  }`}
                />
              )}
              <span className="opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Folder Security & Management Bar when a specific folder is selected */}
      {selectedFolder && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white/80 dark:bg-[#1E293B]/80 px-3 py-2">
          <span className="text-xs font-semibold text-[#475569] dark:text-slate-300">
            Thư mục: <strong className="text-[#0F172A] dark:text-white">{selectedFolder.name}</strong>
          </span>

          <div className="flex items-center gap-2">
            {selectedFolder.pinHash ? (
              <>
                {unlockedFolderIds[selectedFolder.id] && (
                  <button
                    type="button"
                    onClick={() =>
                      setUnlockedFolderIds((prev) => ({
                        ...prev,
                        [selectedFolder.id]: false,
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300"
                  >
                    <Lock className="w-3 h-3" />
                    Khóa lại
                  </button>
                )}
                {!isSelectedFolderLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetFolderPin(selectedFolder.id, undefined);
                      onToast('Đã tắt khóa PIN thư mục');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-[#475569] dark:text-slate-300 hover:text-red-600"
                  >
                    <LockOpen className="w-3 h-3" />
                    Gỡ PIN
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPinSetupFolderId(selectedFolder.id);
                  setNewPinValue('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 px-2.5 py-1 text-[11px] font-semibold text-[#B45309] dark:text-amber-300"
              >
                <KeyRound className="w-3 h-3" />
                Đặt mã PIN 4 số
              </button>
            )}

            {!['folder-bank', 'folder-links', 'folder-wifi', 'folder-work'].includes(
              selectedFolder.id
            ) && (
              <button
                type="button"
                onClick={() => {
                  onDeleteFolder(selectedFolder.id);
                  setSelectedFolderId('all');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
              >
                <Trash2 className="w-3 h-3" />
                Xóa
              </button>
            )}
          </div>
        </div>
      )}

      {/* Setup 4-digit PIN Box */}
      {pinSetupFolderId && (
        <div className="fintech-card p-4 space-y-3 border-[#F59E0B]/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-[#D97706]" />
              Cài đặt mã PIN 4 số (Mã hóa SHA-256)
            </span>
            <button
              type="button"
              onClick={() => setPinSetupFolderId(null)}
              className="text-xs text-[#475569] dark:text-slate-400"
            >
              Hủy
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPinValue}
              onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Nhập 4 chữ số..."
              className="fintech-input flex-1 tracking-[0.4em] text-center font-bold"
            />
            <button
              type="button"
              onClick={handleSavePinSetup}
              className="fintech-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Lưu PIN
            </button>
          </div>
        </div>
      )}

      {/* Locked Folder PIN Prompt OR Vault Items List */}
      {isSelectedFolderLocked ? (
        <div className="fintech-card p-7 text-center space-y-3.5">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
            <Lock className="w-6 h-6 duotone-icon" />
          </span>
          <div>
            <h4 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Thư mục &quot;{selectedFolder?.name}&quot; đang khóa
            </h4>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
              Nhập mã PIN 4 số để xem các mã QR bên trong
            </p>
          </div>
          <div className="mx-auto flex max-w-xs gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinEntry}
              onChange={(e) => setPinEntry(e.target.value.replace(/\D/g, '').slice(0, 4))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleUnlockFolder();
              }}
              placeholder="••••"
              className="fintech-input flex-1 text-center tracking-[0.5em] font-bold"
            />
            <button
              type="button"
              onClick={handleUnlockFolder}
              className="fintech-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Mở khóa
            </button>
          </div>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="fintech-card p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
            <Folder className="w-6 h-6 duotone-icon" />
          </span>
          <p className="text-sm font-bold text-[#0F172A] dark:text-white">
            Chưa có mã nào được lưu
          </p>
          <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
            Bấm &quot;+ Thêm QR có sẵn&quot; để nhập nhanh ảnh QR từ máy hoặc tạo mã ở Tab Tạo mã.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const folder = folders.find((f) => f.id === item.folderId);
            const remaining = formatRemainingTime(item.expiresAt);
            const expiryInfo = getExpiryStatus(item.expiryDate);
            const isBlurred = privacyMode && !revealedIds[item.id];
            return (
              <div
                key={item.id}
                className={`fintech-card p-3.5 flex items-center gap-3 transition-all ${
                  item.pinned ? 'border-[#F59E0B]/50 ring-1 ring-[#F59E0B]/15' : ''
                }`}
              >
                <div
                  onClick={() => {
                    if (isBlurred) {
                      setRevealedIds((p) => ({ ...p, [item.id]: true }));
                      return;
                    }
                    onOpenFullscreen(item);
                  }}
                  className="flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    {item.pinned && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#FEF3C7] dark:bg-amber-950/50 text-[#D97706] shrink-0">
                        <Pin className="w-3 h-3 duotone-icon" />
                      </span>
                    )}
                    <h4 className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                      {item.title}
                    </h4>
                  </div>
                  <p
                    className={`mt-0.5 text-xs text-[#475569] dark:text-slate-400 truncate ${
                      isBlurred ? 'blur-sm select-none' : ''
                    }`}
                  >
                    {item.subtitle || item.content}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 font-medium text-blue-700 dark:text-blue-300">
                      {folder?.name || 'Thư mục'}
                    </span>
                    <span className="rounded-md bg-[#F8FAFC] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 px-2 py-0.5 uppercase font-medium text-[#475569] dark:text-slate-300">
                      {item.kind === 'barcode' ? item.barcodeFormat : item.category}
                    </span>
                    {remaining && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/30 bg-[#FFFBEB] dark:bg-amber-950/40 px-2 py-0.5 font-semibold text-[#B45309] dark:text-amber-300">
                        <Clock className="w-3 h-3" />
                        {remaining}
                      </span>
                    )}
                    {expiryInfo && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                          expiryInfo.status === 'expired'
                            ? 'bg-red-100 text-red-700 border-red-200'
                            : expiryInfo.status === 'expiring'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        <Calendar className="w-3 h-3" />
                        {expiryInfo.label}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {privacyMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((p) => ({ ...p, [item.id]: !p[item.id] }))
                      }
                      title="Hiện/Ẩn nội dung"
                      className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 p-2 text-[#475569] dark:text-slate-300"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  )}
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
                    onClick={() => openCardExporterFor(item)}
                    title="Xuất dạng Thẻ (Card)"
                    className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 p-2 text-[#B45309] dark:text-amber-300"
                  >
                    <CreditCard className="w-4 h-4 duotone-icon" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                    className={`rounded-xl border p-2 transition-colors ${
                      item.pinned
                        ? 'border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 text-[#D97706]'
                        : 'border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#475569] dark:text-slate-300'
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
                    className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-[#475569] dark:text-slate-400 hover:text-red-600 hover:border-red-200"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Import Existing QR Modal */}
      <ImportQRModal
        open={importOpen}
        folders={folders}
        onClose={() => setImportOpen(false)}
        onSaveItems={onImportItems}
        onToast={onToast}
      />

      {/* Smart QR Card Exporter Modal */}
      <CardExporterModal
        open={Boolean(cardTarget)}
        qrPngDataUrl={cardTarget?.pngUrl || ''}
        defaultTitle={cardTarget?.item.title || ''}
        defaultSubtitle={cardTarget?.item.subtitle || ''}
        defaultBadge={cardTarget?.item.category.toUpperCase()}
        onClose={() => setCardTarget(null)}
        onToast={onToast}
      />
    </div>
  );
};
