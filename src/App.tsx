import React, { useCallback, useEffect, useState } from 'react';
import { Clock, FolderLock, QrCode, ScanLine } from 'lucide-react';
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
    <div className="min-h-screen bg-white text-[#0A0A0D] flex flex-col">
      {/* Top Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur safe-top">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img
              src="./logo.png"
              alt="QR Master"
              className="h-7 w-7 rounded-lg border border-[#E2E8F0] object-cover bg-white"
            />
            <div>
              <h1 className="text-base font-bold leading-tight tracking-tight text-[#0A0A0D]">
                QR Master
              </h1>
              <p className="text-[11px] leading-none text-[#475569]">QR Bank Studio</p>
            </div>
          </div>

          <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
            {TABS.find((t) => t.id === activeTab)?.label}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-24">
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

      {/* Bottom 4-Tab Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E8F0] bg-white/95 backdrop-blur safe-bottom">
        <div className="mx-auto grid max-w-2xl grid-cols-4 px-2 py-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition-colors ${
                  active ? 'text-[#0A0A0D]' : 'text-[#475569]'
                }`}
              >
                <div
                  className={`flex items-center justify-center rounded-xl px-3 py-1 ${
                    active ? 'bg-[#0A0A0D] text-white' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className={`text-[11px] ${active ? 'font-semibold' : 'font-medium'}`}>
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

      {/* Minimal Toast */}
      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 max-w-[90vw] rounded-full bg-[#0A0A0D] px-4 py-2 text-xs font-medium text-white shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
};

export default App;
