import type {
  LoyaltyCardItem,
  QuickCopyItem,
  SavedCodeItem,
  VaultBackupData,
  VaultFolder,
} from '../types';

const FOLDERS_KEY = 'qrmaster_vault_folders_v1';
const VAULT_ITEMS_KEY = 'qrmaster_vault_items_v1';
const HISTORY_ITEMS_KEY = 'qrmaster_history_items_v1';
const LOYALTY_CARDS_KEY = 'qrbank_loyalty_cards_v1';
const QUICK_COPY_KEY = 'qrbank_quick_copy_v1';

export const DEFAULT_FOLDERS: VaultFolder[] = [
  { id: 'folder-bank', name: 'Tài khoản ngân hàng', icon: 'bank', createdAt: 1 },
  { id: 'folder-links', name: 'Liên kết cá nhân', icon: 'link', createdAt: 2 },
  { id: 'folder-wifi', name: 'Wi-Fi & Mật khẩu', icon: 'wifi', createdAt: 3 },
  { id: 'folder-work', name: 'Công việc / Cửa hàng', icon: 'briefcase', createdAt: 4 },
];

export function loadFolders(): VaultFolder[] {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(DEFAULT_FOLDERS));
      return DEFAULT_FOLDERS;
    }
    const parsed = JSON.parse(raw) as VaultFolder[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_FOLDERS;
  } catch {
    return DEFAULT_FOLDERS;
  }
}

export function saveFolders(folders: VaultFolder[]): void {
  localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
}

export function loadVaultItems(): SavedCodeItem[] {
  try {
    const raw = localStorage.getItem(VAULT_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedCodeItem[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const active = parsed.filter((item) => !item.expiresAt || item.expiresAt > now);
    if (active.length !== parsed.length) {
      localStorage.setItem(VAULT_ITEMS_KEY, JSON.stringify(active));
    }
    return active;
  } catch {
    return [];
  }
}

export function saveVaultItems(items: SavedCodeItem[]): void {
  localStorage.setItem(VAULT_ITEMS_KEY, JSON.stringify(items));
}

export function loadHistoryItems(): SavedCodeItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedCodeItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistoryItems(items: SavedCodeItem[]): void {
  localStorage.setItem(HISTORY_ITEMS_KEY, JSON.stringify(items.slice(0, 200)));
}

export function loadLoyaltyCards(): LoyaltyCardItem[] {
  try {
    const raw = localStorage.getItem(LOYALTY_CARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LoyaltyCardItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLoyaltyCards(cards: LoyaltyCardItem[]): void {
  localStorage.setItem(LOYALTY_CARDS_KEY, JSON.stringify(cards));
}

export function loadQuickCopyItems(): QuickCopyItem[] {
  try {
    const raw = localStorage.getItem(QUICK_COPY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QuickCopyItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuickCopyItems(items: QuickCopyItem[]): void {
  localStorage.setItem(QUICK_COPY_KEY, JSON.stringify(items));
}

export function createBackupJson(
  folders: VaultFolder[],
  vaultItems: SavedCodeItem[],
  historyItems: SavedCodeItem[],
  loyaltyCards: LoyaltyCardItem[] = [],
  quickCopyItems: QuickCopyItem[] = []
): string {
  const payload: VaultBackupData = {
    version: 2,
    exportedAt: new Date().toISOString(),
    folders,
    vaultItems,
    historyItems,
    loyaltyCards,
    quickCopyItems,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(jsonText: string): VaultBackupData {
  const parsed = JSON.parse(jsonText) as Partial<VaultBackupData>;
  if (!parsed || !Array.isArray(parsed.folders) || !Array.isArray(parsed.vaultItems)) {
    throw new Error('Tệp sao lưu không hợp lệ.');
  }
  return {
    version: parsed.version || 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    folders: parsed.folders,
    vaultItems: parsed.vaultItems,
    historyItems: Array.isArray(parsed.historyItems) ? parsed.historyItems : [],
    loyaltyCards: Array.isArray(parsed.loyaltyCards) ? parsed.loyaltyCards : [],
    quickCopyItems: Array.isArray(parsed.quickCopyItems) ? parsed.quickCopyItems : [],
  };
}
