import type { BaseRecord, SyncConfigLocal } from '../models/types';
import { STORAGE_KEYS } from '../models/migration';
import {
  DEFAULT_FOLDERS,
  createBackupJson,
  loadFolders,
  loadHistoryItems,
  loadLoyaltyCards,
  loadQuickCopyItems,
  loadVaultItems,
  parseBackupJson,
  saveFolders,
  saveHistoryItems,
  saveLoyaltyCards,
  saveQuickCopyItems,
  saveVaultItems,
} from '../utils/storage';

export {
  DEFAULT_FOLDERS,
  createBackupJson,
  loadFolders,
  loadHistoryItems,
  loadLoyaltyCards,
  loadQuickCopyItems,
  loadVaultItems,
  parseBackupJson,
  saveFolders,
  saveHistoryItems,
  saveLoyaltyCards,
  saveQuickCopyItems,
  saveVaultItems,
};

/**
 * Gắn dấu thời gian updatedAt = Date.now() cho bản ghi khi thêm hoặc sửa.
 */
export function stampUpdatedAt<T extends { updatedAt?: number }>(record: T): T & { updatedAt: number } {
  return {
    ...record,
    updatedAt: Date.now(),
  };
}

/**
 * Gộp hai danh sách bản ghi theo quy tắc Last-Write-Wins (bản ghi có updatedAt lớn hơn thắng).
 */
export function mergeRecordsLWW<T extends { id: string; updatedAt?: number; createdAt?: number }>(
  localList: T[],
  remoteList: T[]
): T[] {
  const map = new Map<string, T>();

  const getTs = (item: T): number =>
    typeof item.updatedAt === 'number'
      ? item.updatedAt
      : typeof item.createdAt === 'number'
        ? item.createdAt
        : 0;

  for (const item of localList) {
    if (item && item.id) {
      map.set(item.id, item);
    }
  }

  for (const remote of remoteList) {
    if (!remote || !remote.id) continue;
    const existing = map.get(remote.id);
    if (!existing || getTs(remote) > getTs(existing)) {
      map.set(remote.id, remote);
    }
  }

  return Array.from(map.values());
}

/**
 * Đọc cấu hình Firebase đồng bộ cục bộ (ưu tiên localStorage, fallback biến môi trường dev nếu có).
 */
export function loadSyncConfig(): SyncConfigLocal {
  const envApiKey = (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) || '';
  const envDatabaseUrl = (import.meta.env.VITE_FIREBASE_DATABASE_URL as string | undefined) || '';
  const envProjectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) || '';
  const envRoomKey = (import.meta.env.VITE_SYNC_ROOM_KEY as string | undefined) || '';

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SYNC_CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncConfigLocal>;
      return {
        apiKey: parsed.apiKey ?? envApiKey,
        databaseURL: parsed.databaseURL ?? envDatabaseUrl,
        projectId: parsed.projectId ?? envProjectId,
        syncRoomKey: parsed.syncRoomKey ?? envRoomKey,
      };
    }
  } catch {
    // Ignore parse error
  }

  return {
    apiKey: envApiKey,
    databaseURL: envDatabaseUrl,
    projectId: envProjectId,
    syncRoomKey: envRoomKey,
  };
}

export function saveSyncConfig(config: SyncConfigLocal): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SYNC_CONFIG, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function isSyncConfigValid(config: SyncConfigLocal): boolean {
  return Boolean(
    config.apiKey.trim() &&
      config.databaseURL.trim() &&
      config.projectId.trim() &&
      config.syncRoomKey.trim().length >= 16
  );
}

export function filterActiveRecords<T extends Partial<BaseRecord>>(items: T[]): T[] {
  return items.filter((item) => !item.deleted);
}
