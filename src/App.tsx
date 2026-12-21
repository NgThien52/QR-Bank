import React, { useCallback, useEffect, useState } from 'react';
import { Clock, FolderLock, QrCode, ScanLine, Sparkles } from 'lucide-react';
import type { SavedCodeItem, SharedIntentPayload, TabId, VaultFolder } from './types';
import {
  loadFolders,
  loadHistoryItems,
  loadVaultItems,
  saveFolders,
  saveHistoryItems,
  saveVaultItems,
} from './utils/storage';
import { getInitialSharePayload, subscribeSharePayload } from './utils/native';
import { CreateTab } from './components/CreateTab';
import { ScanCropTab } from './components/ScanCropTab';
import { VaultTab } from './components/VaultTab';
import { HistoryTab } from './components/HistoryTab';
import { SaveToVaultModal } from './components/SaveToVaultModal';
import { FullscreenPreviewModal } from './components/FullscreenPreviewModal';

const TABS: {
  id: TabId;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'create', label: 'Tạo mã', icon: QrCode },
  { id: 'scan', label: 'Quét & Cắt', icon: ScanLine },
  { id: 'vault', label: 'Thư mục', icon: FolderLock },
  { id: 'history', label: 'Lịch sử', icon: Clock },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('create');
  const [folders, setFolders] = useState<VaultFolder[]>(() => loadFolders());
  const [vaultItems, setVaultItems] = useState<SavedCodeItem[]>(() => loadVaultItems());
  const [historyItems, setHistoryItems] = useState<SavedCodeItem[]>(() =>
    loadHistoryItems()
  );

  // Share Target incoming state
  const [sharedText, setSharedText] = useState<string | null>(null);
  const [sharedImage, setSharedImage] = useState<string | null>(null);

  // Modals & Toast
  const [vaultDraft, setVaultDraft] = useState<Omit<
    SavedCodeItem,
    'id' | 'createdAt' | 'folderId' | 'pinned'
  > | null>(null);
  const [fullscreenItem, setFullscreenItem] = useState<SavedCodeItem | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(''), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Persist changes
  useEffect(() => {
    saveFolders(folders);
  }, [folders]);

  useEffect(() => {
    saveVaultItems(vaultItems);
  }, [vaultItems]);

  useEffect(() => {
    saveHistoryItems(historyItems);
  }, [historyItems]);

  // Android Share Target integration (cold-start + warm-start)
  const handleSharePayload = useCallback(
    (payload: SharedIntentPayload) => {
      if (payload.type === 'text' && payload.text) {
        setSharedText(payload.text);
        setActiveTab('create');
        showToast('Đã nhận nội dung chia sẻ vào trình Tạo mã');
      } else if (payload.type === 'image' && payload.imageDataUrl) {
        setSharedImage(payload.imageDataUrl);
        setActiveTab('scan');
        showToast('Đã nhận ảnh chia sẻ vào trình Cắt lõi / Quét mã');
      }
    },
    [showToast]
  );

  useEffect(() => {
    let unsubscribe = () => {};
    getInitialSharePayload().then((initial) => {
      if (initial) handleSharePayload(initial);
    });
    subscribeSharePayload(handleSharePayload).then((unsub) => {
      unsubscribe = unsub;
    });
    return () => unsubscribe();
  }, [handleSharePayload]);

  const handleAddHistory = useCallback(
    (item: Omit<SavedCodeItem, 'id' | 'createdAt'>) => {
      const entry: SavedCodeItem = {
        ...item,
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      setHistoryItems((prev) => [entry, ...prev].slice(0, 200));
    },
    []
  );

  const suggestFolderForCategory = (cat?: string): string => {
    if (cat === 'vietqr') return 'folder-bank';
    if (cat === 'wifi') return 'folder-wifi';
    if (cat === 'vcard' || cat === 'barcode') return 'folder-work';
    return 'folder-links';
  };

  return (
    <div className="min-h-screen fintech-canvas text-[#0F172A] flex flex-col">
      {/* Top Neo-Fintech Frosted Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0]/80 bg-white/85 backdrop-blur-xl safe-top">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="relative rounded-xl p-0.5 bg-gradient-to-br from-[#F59E0B]/40 via-[#E2E8F0] to-[#059669]/30 shadow-sm">
              <img
                src="./logo.png"
                alt="QR Bank"
                className="h-8 w-8 rounded-[10px] object-cover bg-white"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-bold leading-tight tracking-tight text-[#0F172A]">
                  QR Bank
                </h1>
                <span className="inline-flex items-center gap-0.5 rounded-md border border-[#F59E0B]/30 bg-[#FEF3C7]/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                  <Sparkles className="w-2.5 h-2.5 duotone-icon" />
                  PRO
                </span>
              </div>
              <p className="text-[11px] leading-none text-[#475569] mt-0.5">
                Neo-Fintech QR Studio
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#059669]/20 bg-[#ECFDF5] px-3 py-1 text-[11px] font-semibold text-[#064E3B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
            {TABS.find((t) => t.id === activeTab)?.label}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-28">
        {activeTab === 'create' && (
          <CreateTab
            incomingSharedText={sharedText}
            onClearIncomingSharedText={() => setSharedText(null)}
            onSaveToVault={(draft) => setVaultDraft(draft)}
            onAddHistory={handleAddHistory}
            onToast={showToast}
          />
        )}

        {activeTab === 'scan' && (
          <ScanCropTab
            incomingSharedImage={sharedImage}
            onClearIncomingSharedImage={() => setSharedImage(null)}
            onAddHistory={handleAddHistory}
            onSaveToVault={(draft) => setVaultDraft(draft)}
            onToast={showToast}
          />
        )}

        {activeTab === 'vault' && (
          <VaultTab
            folders={folders}
            items={vaultItems}
            historyItems={historyItems}
            onCreateFolder={(name) => {
              const created: VaultFolder = {
                id: `folder_${Date.now()}`,
                name,
                icon: 'folder',
                createdAt: Date.now(),
              };
              setFolders((prev) => [...prev, created]);
              showToast(`Đã tạo thư mục "${name}"`);
            }}
            onDeleteFolder={(folderId) => {
              setFolders((prev) => prev.filter((f) => f.id !== folderId));
              setVaultItems((prev) =>
                prev.map((i) =>
                  i.folderId === folderId ? { ...i, folderId: 'folder-links' } : i
                )
              );
              showToast('Đã xóa thư mục');
            }}
            onTogglePin={(id) => {
              setVaultItems((prev) =>
                prev.map((i) => (i.id === id ? { ...i, pinned: !i.pinned } : i))
              );
            }}
            onDeleteItem={(id) => {
              setVaultItems((prev) => prev.filter((i) => i.id !== id));
              showToast('Đã xóa mã khỏi thư mục');
            }}
            onImportBackup={(data) => {
              setFolders(data.folders);
              setVaultItems(data.vaultItems);
              if (data.historyItems && data.historyItems.length > 0) {
                setHistoryItems(data.historyItems);
              }
            }}
            onOpenFullscreen={(item) => setFullscreenItem(item)}
            onToast={showToast}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            items={historyItems}
            onDeleteItem={(id) => {
              setHistoryItems((prev) => prev.filter((i) => i.id !== id));
            }}
            onClearAll={() => {
              setHistoryItems([]);
              showToast('Đã xóa toàn bộ lịch sử');
            }}
            onSaveToVault={(draft) => setVaultDraft(draft)}
            onOpenFullscreen={(item) => setFullscreenItem(item)}
            onToast={showToast}
          />
        )}
      </main>

      {/* Floating Glassmorphic 4-Tab Bottom Navigation */}
      <nav className="fixed bottom-3 inset-x-0 z-30 px-4 safe-bottom pointer-events-none">
        <div className="pointer-events-auto mx-auto grid max-w-lg grid-cols-4 gap-1 rounded-2xl border border-[#E2E8F0]/90 bg-white/90 p-1.5 backdrop-blur-xl shadow-floating-nav">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition-all duration-200 ${
                  active
                    ? 'text-[#064E3B]'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <div
                  className={`relative flex items-center justify-center rounded-xl px-3.5 py-1.5 transition-all duration-200 ${
                    active
                      ? 'bg-gradient-to-br from-[#064E3B] to-[#059669] text-white shadow-emerald-glow'
                      : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 duotone-icon" />
                  {active && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-[#F59E0B]" />
                  )}
                </div>
                <span
                  className={`text-[11px] leading-none ${
                    active ? 'font-bold text-[#064E3B]' : 'font-medium'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Save to Vault Modal */}
      <SaveToVaultModal
        open={Boolean(vaultDraft)}
        folders={folders}
        defaultTitle={vaultDraft?.title || ''}
        defaultFolderId={suggestFolderForCategory(vaultDraft?.category)}
        onClose={() => setVaultDraft(null)}
        onConfirm={({ title, folderId, pinned }) => {
          if (!vaultDraft) return;
          const saved: SavedCodeItem = {
            ...vaultDraft,
            id: `vault_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title,
            folderId,
            pinned,
            createdAt: Date.now(),
          };
          setVaultItems((prev) => [saved, ...prev]);
          setVaultDraft(null);
          showToast(`Đã lưu "${title}" vào Thư mục cá nhân`);
        }}
      />

      {/* Fullscreen High-Brightness Presentation Modal */}
      <FullscreenPreviewModal
        item={fullscreenItem}
        onClose={() => setFullscreenItem(null)}
        onToast={showToast}
      />

      {/* Neo-Fintech Toast */}
      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 max-w-[90vw] flex items-center gap-2 rounded-full border border-[#F59E0B]/40 bg-[#064E3B] px-4 py-2 text-xs font-medium text-white shadow-emerald-glow">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};

export default App;
