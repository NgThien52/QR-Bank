import React, { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import {
  Clock,
  Eye,
  EyeOff,
  FolderLock,
  QrCode,
  ScanLine,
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

const PRIVACY_STORAGE_KEY = 'qrbank_privacy_mode';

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
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(PRIVACY_STORAGE_KEY);
      if (stored === null) return true;
      return stored === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, String(privacyMode));
    } catch {
      // Ignore storage errors
    }
  }, [privacyMode]);

  useEffect(() => {
    const triggerReblur = () => {
      window.dispatchEvent(new Event('qrbank:reblur-privacy'));
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        triggerReblur();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          triggerReblur();
        }
      })
        .then((handle) => {
          appStateHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      appStateHandle?.remove().catch(() => {});
    };
  }, []);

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

  // Android hardware back button: close modal first, then return to main tab, else exit
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let backHandle: { remove: () => Promise<void> } | null = null;
    CapApp.addListener('backButton', () => {
      if (fullscreenItem) {
        setFullscreenItem(null);
        return;
      }
      if (vaultDraft) {
        setVaultDraft(null);
        return;
      }
      if (activeTab !== 'create') {
        setActiveTab('create');
        return;
      }
      CapApp.exitApp().catch(() => {});
    })
      .then((h) => {
        backHandle = h;
      })
      .catch(() => {});

    return () => {
      backHandle?.remove().catch(() => {});
    };
  }, [fullscreenItem, vaultDraft, activeTab]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(''), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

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
              title: parsed.suggestedTitle || parsed.summary || parsed.label,
              subtitle: parsed.suggestedSubtitle || parsed.summary || extracted.decodedText,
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
    <div className="min-h-screen fintech-canvas text-[#FFFFFF] flex flex-col">
      {/* Streamlined Slate Header */}
      <header className="scanner-hide-when-active sticky top-0 z-30 border-b border-[#475A80] bg-[#313F5B]/95 backdrop-blur-md safe-top">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 overflow-hidden rounded-xl bg-white p-0.5 shrink-0">
              <img
                src="./logo.png?v=3"
                alt="QR Bank"
                className="w-full h-full object-contain"
              />
            </div>
            <h1 className="text-base font-bold tracking-tight text-[#FFFFFF]">
              QR Bank
            </h1>
          </div>

          {/* Privacy Blur Quick Toggle */}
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
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
              privacyMode
                ? 'border-[#2563EB] bg-[#2563EB] text-white'
                : 'border-[#4F648E] bg-[#222C40] text-[#FFFFFF] hover:border-[#3B82F6]'
            }`}
          >
            {privacyMode ? (
              <EyeOff className="w-4 h-4 duotone-icon" />
            ) : (
              <Eye className="w-4 h-4 duotone-icon" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-28">
        {activeTab === 'create' && (
          <CreateTab
            privacyMode={privacyMode}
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
            onRenameItem={(id, newTitle) => {
              const trimmed = newTitle.trim();
              if (!trimmed) return;
              setVaultItems((prev) =>
                prev.map((i) => (i.id === id ? { ...i, title: trimmed } : i))
              );
              showToast(`Đã đổi tên thành "${trimmed}"`);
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
            privacyMode={privacyMode}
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

      {/* Slate 5-Tab Bottom Navigation */}
      <nav className="scanner-hide-when-active fixed bottom-3 inset-x-0 z-30 px-3 safe-bottom pointer-events-none">
        <div className="pointer-events-auto mx-auto grid max-w-lg grid-cols-5 gap-1 rounded-2xl border border-[#475A80] bg-[#313F5B] p-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition-colors duration-150 ${
                  active
                    ? 'text-white'
                    : 'text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#222C40]'
                }`}
              >
                <div
                  className={`flex items-center justify-center rounded-xl px-3.5 py-1.5 transition-colors duration-150 ${
                    active ? 'bg-[#2563EB] text-white' : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 duotone-icon" />
                </div>
                <span
                  className={`text-[11px] leading-none ${
                    active ? 'font-bold text-white' : 'font-medium text-[#CBD5E1]'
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
        defaultContent={vaultDraft?.content || ''}
        defaultFolderId={suggestFolderForCategory(vaultDraft?.category)}
        onClose={() => setVaultDraft(null)}
        onConfirm={({ title, folderId, pinned, expiryDate }) => {
          if (!vaultDraft) return;
          const saved: SavedCodeItem = {
            ...vaultDraft,
            id: `vault_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title,
            folderId,
            pinned,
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

      {/* Balanced Toast */}
      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 max-w-[90vw] flex items-center gap-2 rounded-full border border-[#3B82F6] bg-[#313F5B] px-4 py-2 text-xs font-medium text-[#FFFFFF]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#60A5FA] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};

export default App;
