import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  EyeOff,
  FolderLock,
  Moon,
  QrCode,
  ScanLine,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react';
import type {
  LoyaltyCardItem,
  QuickCopyItem,
  SavedCodeItem,
  SharedIntentPayload,
  TabId,
  VaultFolder,
} from './types';
import {
  loadFolders,
  loadHistoryItems,
  loadLoyaltyCards,
  loadQuickCopyItems,
  loadVaultItems,
  saveFolders,
  saveHistoryItems,
  saveLoyaltyCards,
  saveQuickCopyItems,
  saveVaultItems,
} from './utils/storage';
import { computeExpiresAt, loadDarkMode, saveDarkMode } from './utils/security';
import { getInitialSharePayload, subscribeSharePayload } from './utils/native';
import { extractQRCoreFromDataUrl } from './utils/qrExtractor';
import { parseScannedContent } from './utils/parser';
import { CreateTab } from './components/CreateTab';
import { ScanCropTab } from './components/ScanCropTab';
import { VaultTab } from './components/VaultTab';
import { HistoryTab } from './components/HistoryTab';
import { ToolsTab } from './components/ToolsTab';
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
  { id: 'tools', label: 'Tiện ích', icon: Wallet },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('create');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const initial = loadDarkMode();
    saveDarkMode(initial);
    return initial;
  });

  const [folders, setFolders] = useState<VaultFolder[]>(() => loadFolders());
  const [vaultItems, setVaultItems] = useState<SavedCodeItem[]>(() => loadVaultItems());
  const [historyItems, setHistoryItems] = useState<SavedCodeItem[]>(() =>
    loadHistoryItems()
  );
  const [loyaltyCards, setLoyaltyCards] = useState<LoyaltyCardItem[]>(() =>
    loadLoyaltyCards()
  );
  const [quickCopyItems, setQuickCopyItems] = useState<QuickCopyItem[]>(() =>
    loadQuickCopyItems()
  );
  const [privacyMode, setPrivacyMode] = useState(false);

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

  useEffect(() => {
    saveDarkMode(darkMode);
  }, [darkMode]);

  useEffect(() => {
    saveFolders(folders);
  }, [folders]);

  useEffect(() => {
    saveVaultItems(vaultItems);
  }, [vaultItems]);

  useEffect(() => {
    saveHistoryItems(historyItems);
  }, [historyItems]);

  useEffect(() => {
    saveLoyaltyCards(loyaltyCards);
  }, [loyaltyCards]);

  useEffect(() => {
    saveQuickCopyItems(quickCopyItems);
  }, [quickCopyItems]);

  // Android & Web PWA Share Target integration (cold-start + warm-start)
  const handleSharePayload = useCallback(
    async (payload: SharedIntentPayload) => {
      if (payload.type === 'text' && payload.text) {
        setSharedText(payload.text);
        setActiveTab('create');
        showToast('Đã nhận nội dung chia sẻ vào trình Tạo mã');
      } else if (payload.type === 'image' && payload.imageDataUrl) {
        setSharedImage(payload.imageDataUrl);
        setActiveTab('scan');
        showToast('Đang tự động cắt lõi QR từ ảnh chia sẻ...');
        try {
          const extracted = await extractQRCoreFromDataUrl(payload.imageDataUrl);
          if (extracted.found && extracted.decodedText) {
            const parsed = parseScannedContent(extracted.decodedText);
            setVaultDraft({
              title: parsed.summary || parsed.label,
              subtitle: parsed.label,
              content: extracted.decodedText,
              kind: parsed.category === 'barcode' ? 'barcode' : 'qr',
              category: parsed.category,
              croppedPreviewUrl: extracted.croppedCorePng,
              source: 'cropped',
            });
          }
        } catch {
          // ScanCropTab still handles manual fallback
        }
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

    // Check Web PWA Service Worker IndexedDB share cache
    if (typeof indexedDB !== 'undefined') {
      try {
        const req = indexedDB.open('qrbank-share-db', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('pending')) {
            req.result.createObjectStore('pending');
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('pending')) return;
          const tx = db.transaction('pending', 'readwrite');
          const store = tx.objectStore('pending');
          const getReq = store.get('latest');
          getReq.onsuccess = () => {
            const data = getReq.result as SharedIntentPayload | undefined;
            if (data) {
              store.delete('latest');
              handleSharePayload(data);
            }
          };
        };
      } catch {
        // Ignore IndexedDB errors
      }
    }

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

  const handleOpenFullscreen = useCallback((item: SavedCodeItem) => {
    setVaultItems((prev) =>
      prev.map((v) => (v.id === item.id ? { ...v, useCount: (v.useCount || 0) + 1 } : v))
    );
    setFullscreenItem(item);
  }, []);

  const suggestFolderForCategory = (cat?: string): string => {
    if (cat === 'vietqr') return 'folder-bank';
    if (cat === 'wifi') return 'folder-wifi';
    if (cat === 'vcard' || cat === 'barcode' || cat === 'product') return 'folder-work';
    return 'folder-links';
  };

  return (
    <div className="min-h-screen fintech-canvas text-[#0F172A] dark:text-slate-100 flex flex-col">
      {/* Top Neo-Fintech Frosted Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0]/80 dark:border-slate-800 bg-white/85 dark:bg-[#0B1120]/85 backdrop-blur-xl safe-top">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="relative rounded-xl p-0.5 bg-gradient-to-br from-[#F59E0B]/50 via-[#BFDBFE] to-[#2563EB]/40 shadow-sm">
              <img
                src="./logo.png"
                alt="QR Bank"
                className="h-8 w-8 rounded-[10px] object-cover bg-white"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-bold leading-tight tracking-tight text-[#0F172A] dark:text-white">
                  QR Bank
                </h1>
                <span className="inline-flex items-center gap-0.5 rounded-md border border-[#F59E0B]/30 bg-[#FEF3C7]/80 dark:bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309] dark:text-amber-300">
                  <Sparkles className="w-2.5 h-2.5 duotone-icon" />
                  PRO
                </span>
              </div>
              <p className="text-[11px] leading-none text-[#475569] dark:text-slate-400 mt-0.5">
                Neo-Fintech QR Studio
              </p>
            </div>

            {/* Dark / Light Mode & Privacy Blur Quick Toggles */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Chuyển sang Chế độ Sáng' : 'Chuyển sang Chế độ Tối Obsidian'}
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#1E3A8A] dark:text-amber-300 hover:border-[#3B82F6] transition-colors"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 duotone-icon" />
              ) : (
                <Moon className="w-4 h-4 duotone-icon" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setPrivacyMode((p) => {
                  const next = !p;
                  showToast(
                    next
                      ? 'Đã bật Chế độ chống nhìn trộm'
                      : 'Đã tắt Chế độ chống nhìn trộm'
                  );
                  return next;
                });
              }}
              title="Chế độ chống nhìn trộm (Làm mờ thông tin nhạy cảm)"
              className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                privacyMode
                  ? 'border-[#2563EB] bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                  : 'border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#475569] dark:text-slate-300 hover:border-[#3B82F6]'
              }`}
            >
              {privacyMode ? (
                <EyeOff className="w-4 h-4 duotone-icon" />
              ) : (
                <Eye className="w-4 h-4 duotone-icon" />
              )}
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-3 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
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
            onSaveMultipleToVault={(drafts) => {
              const created: SavedCodeItem[] = drafts.map((d, idx) => ({
                ...d,
                id: `vault_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                folderId: suggestFolderForCategory(d.category),
                pinned: false,
                useCount: 0,
                createdAt: Date.now() + idx,
              }));
              setVaultItems((prev) => [...created, ...prev]);
              showToast(`Đã lưu ${created.length} mã QR vào Thư mục cá nhân!`);
            }}
            onToast={showToast}
          />
        )}

        {activeTab === 'vault' && (
          <VaultTab
            folders={folders}
            items={vaultItems}
            historyItems={historyItems}
            loyaltyCards={loyaltyCards}
            quickCopyItems={quickCopyItems}
            privacyMode={privacyMode}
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
            onSetFolderPin={(folderId, pinHash) => {
              setFolders((prev) =>
                prev.map((f) => (f.id === folderId ? { ...f, pinHash } : f))
              );
            }}
            onImportItems={(drafts) => {
              const created: SavedCodeItem[] = drafts.map((d, idx) => ({
                ...d,
                id: `vault_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                createdAt: Date.now() + idx,
                useCount: 0,
              }));
              setVaultItems((prev) => [...created, ...prev]);
              showToast(`Đã lưu ${created.length} mã vào Thư mục cá nhân`);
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
              if (data.loyaltyCards) {
                setLoyaltyCards(data.loyaltyCards);
              }
              if (data.quickCopyItems) {
                setQuickCopyItems(data.quickCopyItems);
              }
            }}
            onOpenFullscreen={handleOpenFullscreen}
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
            onOpenFullscreen={handleOpenFullscreen}
            onToast={showToast}
          />
        )}

        {activeTab === 'tools' && (
          <ToolsTab
            loyaltyCards={loyaltyCards}
            quickCopyItems={quickCopyItems}
            vaultItems={vaultItems}
            privacyMode={privacyMode}
            onAddLoyaltyCard={(card) => {
              setLoyaltyCards((prev) => [
                {
                  ...card,
                  id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  useCount: 0,
                  createdAt: Date.now(),
                },
                ...prev,
              ]);
            }}
            onDeleteLoyaltyCard={(id) => {
              setLoyaltyCards((prev) => prev.filter((c) => c.id !== id));
              showToast('Đã xóa thẻ thành viên');
            }}
            onUseLoyaltyCard={(id) => {
              setLoyaltyCards((prev) =>
                prev.map((c) =>
                  c.id === id ? { ...c, useCount: (c.useCount || 0) + 1 } : c
                )
              );
            }}
            onAddQuickCopy={(item) => {
              setQuickCopyItems((prev) => [
                {
                  ...item,
                  id: `qc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  useCount: 0,
                  createdAt: Date.now(),
                },
                ...prev,
              ]);
            }}
            onDeleteQuickCopy={(id) => {
              setQuickCopyItems((prev) => prev.filter((q) => q.id !== id));
              showToast('Đã xóa Thẻ Copy');
            }}
            onUseQuickCopy={(id) => {
              setQuickCopyItems((prev) =>
                prev.map((q) => (q.id === id ? { ...q, useCount: q.useCount + 1 } : q))
              );
            }}
            onSaveToVault={(draft) => setVaultDraft(draft)}
            onToast={showToast}
          />
        )}
      </main>

      {/* Floating Glassmorphic 5-Tab Bottom Navigation */}
      <nav className="fixed bottom-3 inset-x-0 z-30 px-3 safe-bottom pointer-events-none">
        <div className="pointer-events-auto mx-auto grid max-w-lg grid-cols-5 gap-1 rounded-2xl border border-[#E2E8F0]/90 dark:border-slate-700/90 bg-white/90 dark:bg-[#1E293B]/90 p-1.5 backdrop-blur-xl shadow-floating-nav">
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
                    ? 'text-[#1E3A8A] dark:text-blue-300'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F8FAFC] dark:hover:bg-slate-800/60'
                }`}
              >
                <div
                  className={`relative flex items-center justify-center rounded-xl px-3.5 py-1.5 transition-all duration-200 ${
                    active
                      ? 'bg-gradient-to-br from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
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
                    active ? 'font-bold text-[#1E3A8A] dark:text-blue-300' : 'font-medium'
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
        onConfirm={({ title, folderId, pinned, retention, expiryDate }) => {
          if (!vaultDraft) return;
          const saved: SavedCodeItem = {
            ...vaultDraft,
            id: `vault_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title,
            folderId,
            pinned,
            expiresAt: computeExpiresAt(retention),
            expiryDate,
            useCount: 0,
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
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 max-w-[90vw] flex items-center gap-2 rounded-full border border-[#F59E0B]/40 bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white shadow-blue-glow">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};

export default App;
