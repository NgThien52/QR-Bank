import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getDatabase, onValue, ref, set, type Database, type Unsubscribe } from 'firebase/database';
import type { SyncConfigLocal } from '../models/types';
import type { LoyaltyCardItem, QuickCopyItem, SavedCodeItem, VaultFolder } from '../types';
import { isSyncConfigValid, mergeRecordsLWW } from './storage';

export interface SyncPayload {
  folders: VaultFolder[];
  vaultItems: SavedCodeItem[];
  historyItems: SavedCodeItem[];
  loyaltyCards: LoyaltyCardItem[];
  quickCopyItems: QuickCopyItem[];
  updatedAt: number;
}

export type SyncStatus = 'idle' | 'connecting' | 'synced' | 'error';

const FIREBASE_APP_NAME = 'qrbank-sync-app';

let activeApp: FirebaseApp | null = null;
let activeDb: Database | null = null;
let activeUnsubscribe: Unsubscribe | null = null;
let activeConfigSignature = '';

function getConfigSignature(config: SyncConfigLocal): string {
  return `${config.apiKey}|${config.databaseURL}|${config.projectId}|${config.syncRoomKey}`;
}

function toRecordMap<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) {
    if (item && item.id) {
      out[item.id] = item;
    }
  }
  return out;
}

function fromRecordMap<T>(raw: unknown): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean) as T[];
  if (typeof raw === 'object') {
    return Object.values(raw as Record<string, T>).filter(Boolean);
  }
  return [];
}

/**
 * Ngắt kết nối đồng bộ hiện tại (khi đổi cấu hình hoặc tắt đồng bộ).
 */
export async function stopFirebaseSync(): Promise<void> {
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  activeDb = null;
  activeConfigSignature = '';
  const existing = getApps().find((app) => app.name === FIREBASE_APP_NAME);
  if (existing) {
    await deleteApp(existing).catch(() => {});
  }
  activeApp = null;
}

/**
 * Khởi tạo kết nối Firebase Realtime Database và lắng nghe 2 chiều tại `users/{syncRoomKey}/qrbank`.
 */
export async function startFirebaseSync(
  config: SyncConfigLocal,
  getLocalSnapshot: () => SyncPayload,
  onRemoteMerged: (merged: SyncPayload) => void,
  onStatusChange?: (status: SyncStatus, errorMessage?: string) => void
): Promise<boolean> {
  if (!isSyncConfigValid(config)) {
    await stopFirebaseSync();
    onStatusChange?.('idle');
    return false;
  }

  const sig = getConfigSignature(config);
  if (activeApp && activeDb && activeConfigSignature === sig && activeUnsubscribe) {
    return true;
  }

  await stopFirebaseSync();
  onStatusChange?.('connecting');

  try {
    activeApp = initializeApp(
      {
        apiKey: config.apiKey.trim(),
        databaseURL: config.databaseURL.trim(),
        projectId: config.projectId.trim(),
      },
      FIREBASE_APP_NAME
    );
    activeDb = getDatabase(activeApp);
    activeConfigSignature = sig;

    const roomPath = `users/${config.syncRoomKey.trim()}/qrbank`;
    const dbRef = ref(activeDb, roomPath);

    activeUnsubscribe = onValue(
      dbRef,
      (snapshot) => {
        const val = snapshot.val() as Record<string, unknown> | null;
        const local = getLocalSnapshot();

        if (!val) {
          // Remote chưa có dữ liệu -> đẩy dữ liệu cục bộ lên
          void pushLocalToFirebase(config, local);
          onStatusChange?.('synced');
          return;
        }

        const remoteFolders = fromRecordMap<VaultFolder>(val.folders);
        const remoteVault = fromRecordMap<SavedCodeItem>(val.vaultItems);
        const remoteHistory = fromRecordMap<SavedCodeItem>(val.historyItems);
        const remoteLoyalty = fromRecordMap<LoyaltyCardItem>(val.loyaltyCards);
        const remoteQuickCopy = fromRecordMap<QuickCopyItem>(val.quickCopyItems);

        const merged: SyncPayload = {
          folders: mergeRecordsLWW(local.folders, remoteFolders),
          vaultItems: mergeRecordsLWW(local.vaultItems, remoteVault),
          historyItems: mergeRecordsLWW(local.historyItems, remoteHistory).slice(0, 200),
          loyaltyCards: mergeRecordsLWW(local.loyaltyCards, remoteLoyalty),
          quickCopyItems: mergeRecordsLWW(local.quickCopyItems, remoteQuickCopy),
          updatedAt: Date.now(),
        };

        onRemoteMerged(merged);
        onStatusChange?.('synced');
      },
      (error) => {
        onStatusChange?.('error', error.message || 'Lỗi kết nối Firebase');
      }
    );

    return true;
  } catch (err) {
    onStatusChange?.(
      'error',
      err instanceof Error ? err.message : 'Không thể khởi tạo Firebase'
    );
    return false;
  }
}

/**
 * Đẩy dữ liệu cục bộ lên Firebase Realtime Database.
 */
export async function pushLocalToFirebase(
  config: SyncConfigLocal,
  payload: SyncPayload
): Promise<boolean> {
  if (!isSyncConfigValid(config) || !activeDb) {
    return false;
  }

  try {
    const roomPath = `users/${config.syncRoomKey.trim()}/qrbank`;
    const dbRef = ref(activeDb, roomPath);

    await set(dbRef, {
      folders: toRecordMap(payload.folders),
      vaultItems: toRecordMap(payload.vaultItems),
      historyItems: toRecordMap(payload.historyItems),
      loyaltyCards: toRecordMap(payload.loyaltyCards),
      quickCopyItems: toRecordMap(payload.quickCopyItems),
      updatedAt: payload.updatedAt,
    });
    return true;
  } catch {
    return false;
  }
}
