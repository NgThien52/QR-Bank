import type { AppSettings, BaseRecord } from './types';

export const CURRENT_SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  FOLDERS: 'qrmaster_vault_folders_v1',
  VAULT_ITEMS: 'qrmaster_vault_items_v1',
  HISTORY_ITEMS: 'qrmaster_history_items_v1',
  LOYALTY_CARDS: 'qrbank_loyalty_cards_v1',
  QUICK_COPY: 'qrbank_quick_copy_v1',
  PRIVACY_MODE: 'qrbank_privacy_mode',
  APP_SETTINGS: 'qrbank_app_settings_v1',
  SYNC_CONFIG: 'qrbank_sync_config_v1',
} as const;

type LegacyRecord = Partial<BaseRecord> & {
  createdAt?: number;
  [key: string]: unknown;
};

function ensureRecordTimestamps(storageKey: string, now: number): void {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;

    let changed = false;
    const migrated = parsed.map((item: LegacyRecord, index: number) => {
      if (!item || typeof item !== 'object') return item;
      const next: LegacyRecord = { ...item };

      if (!next.id || typeof next.id !== 'string') {
        next.id = `rec_${now}_${index}_${Math.random().toString(36).slice(2, 6)}`;
        changed = true;
      }

      if (typeof next.updatedAt !== 'number' || Number.isNaN(next.updatedAt)) {
        next.updatedAt =
          typeof next.createdAt === 'number' && !Number.isNaN(next.createdAt)
            ? next.createdAt
            : now;
        changed = true;
      }

      return next;
    });

    if (changed) {
      localStorage.setItem(storageKey, JSON.stringify(migrated));
    }
  } catch {
    // Keep existing data untouched if JSON parse fails
  }
}

export function loadAppSettings(): AppSettings {
  const now = Date.now();
  let privacyBlurEnabled = true;
  try {
    const legacyPrivacy = localStorage.getItem(STORAGE_KEYS.PRIVACY_MODE);
    if (legacyPrivacy !== null) {
      privacyBlurEnabled = legacyPrivacy === 'true';
    }
  } catch {
    // Ignore
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.APP_SETTINGS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        privacyBlurEnabled:
          typeof parsed.privacyBlurEnabled === 'boolean'
            ? parsed.privacyBlurEnabled
            : privacyBlurEnabled,
        theme:
          parsed.theme === 'dark' || parsed.theme === 'light' || parsed.theme === 'system'
            ? parsed.theme
            : 'dark',
        schemaVersion:
          typeof parsed.schemaVersion === 'number'
            ? parsed.schemaVersion
            : CURRENT_SCHEMA_VERSION,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : now,
      };
    }
  } catch {
    // Fallback to defaults
  }

  return {
    privacyBlurEnabled,
    theme: 'dark',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: now,
  };
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify(settings));
    localStorage.setItem(STORAGE_KEYS.PRIVACY_MODE, String(settings.privacyBlurEnabled));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Tự động kiểm tra schemaVersion và nâng cấp dữ liệu cũ:
 * - Gán updatedAt cho mọi bản ghi cũ thiếu trường này (chống ghi đè sai khi sync).
 * - Bảo toàn tuyệt đối toàn bộ dữ liệu và khóa localStorage hiện có.
 */
export function migrateLocalData(): AppSettings {
  const now = Date.now();
  const settings = loadAppSettings();

  if (settings.schemaVersion < CURRENT_SCHEMA_VERSION || !localStorage.getItem(STORAGE_KEYS.APP_SETTINGS)) {
    ensureRecordTimestamps(STORAGE_KEYS.FOLDERS, now);
    ensureRecordTimestamps(STORAGE_KEYS.VAULT_ITEMS, now);
    ensureRecordTimestamps(STORAGE_KEYS.HISTORY_ITEMS, now);
    ensureRecordTimestamps(STORAGE_KEYS.LOYALTY_CARDS, now);
    ensureRecordTimestamps(STORAGE_KEYS.QUICK_COPY, now);

    const upgraded: AppSettings = {
      ...settings,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: now,
    };
    saveAppSettings(upgraded);
    return upgraded;
  }

  // Always ensure any newly-added legacy records without updatedAt get stamped
  ensureRecordTimestamps(STORAGE_KEYS.FOLDERS, now);
  ensureRecordTimestamps(STORAGE_KEYS.VAULT_ITEMS, now);
  ensureRecordTimestamps(STORAGE_KEYS.HISTORY_ITEMS, now);
  ensureRecordTimestamps(STORAGE_KEYS.LOYALTY_CARDS, now);
  ensureRecordTimestamps(STORAGE_KEYS.QUICK_COPY, now);

  return settings;
}
