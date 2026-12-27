import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  KeyRound,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import type { SyncConfigLocal, ThemeMode } from '../models/types';
import type { SyncStatus } from '../services/firebaseSync';
import { isSyncConfigValid } from '../services/storage';

interface SyncSettingsModalProps {
  open: boolean;
  config: SyncConfigLocal;
  theme: ThemeMode;
  syncStatus: SyncStatus;
  syncError?: string;
  onClose: () => void;
  onSaveConfig: (next: SyncConfigLocal) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onManualSync: () => void;
}

export const SyncSettingsModal: React.FC<SyncSettingsModalProps> = ({
  open,
  config,
  theme,
  syncStatus,
  syncError,
  onClose,
  onSaveConfig,
  onChangeTheme,
  onManualSync,
}) => {
  const [form, setForm] = useState<SyncConfigLocal>(config);

  useEffect(() => {
    if (open) {
      setForm(config);
    }
  }, [open, config]);

  if (!open) return null;

  const valid = isSyncConfigValid(form);

  const handleGenerateRoomKey = () => {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setForm((prev) => ({ ...prev, syncRoomKey: `qrb_${hex}` }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="fintech-card w-full max-w-md max-h-[90vh] overflow-y-auto p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB]/20 text-[#60A5FA]">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-textPrimary">
                Cài đặt giao diện & Đồng bộ
              </h2>
              <p className="text-[11px] text-textSecondary">
                Lưu cục bộ trên thiết bị, không gắn cứng khóa bảo mật
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-inputBg text-textSecondary hover:text-textPrimary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Theme Selector */}
        <div className="mb-5">
          <label className="block text-xs font-semibold text-textPrimary mb-2">
            Giao diện hiển thị (Industrial Tech UI)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'dark', label: 'Tối', icon: Moon },
                { id: 'light', label: 'Sáng', icon: Sun },
                { id: 'system', label: 'Hệ thống', icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTheme(opt.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-[#F1F5F9]'
                      : 'border-border bg-inputBg text-textPrimary hover:border-[#2563EB]/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sync Status */}
        <div className="mb-4 rounded-xl border border-border bg-inputBg p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            {syncStatus === 'synced' ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-emerald-400 font-medium">
                  Đã đồng bộ thời gian thực
                </span>
              </>
            ) : syncStatus === 'connecting' ? (
              <>
                <RefreshCw className="w-4 h-4 text-[#60A5FA] animate-spin shrink-0" />
                <span className="text-[#60A5FA] font-medium">Đang kết nối...</span>
              </>
            ) : syncStatus === 'error' ? (
              <>
                <CloudOff className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="text-rose-400 font-medium truncate">
                  {syncError || 'Lỗi đồng bộ'}
                </span>
              </>
            ) : (
              <>
                <CloudOff className="w-4 h-4 text-textSecondary shrink-0" />
                <span className="text-textSecondary">
                  Chế độ ngoại tuyến (Offline-First)
                </span>
              </>
            )}
          </div>

          {valid && (
            <button
              type="button"
              onClick={onManualSync}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-textPrimary hover:border-[#2563EB]"
            >
              <RefreshCw className="w-3 h-3" />
              Đồng bộ
            </button>
          )}
        </div>

        {/* Firebase Config Form */}
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveConfig(form);
            onClose();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold text-textPrimary mb-1">
              Firebase Database URL
            </label>
            <input
              type="text"
              name="fb_db_url"
              autoComplete="off"
              spellCheck={false}
              value={form.databaseURL}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, databaseURL: e.target.value }))
              }
              placeholder="https://your-project-default-rtdb.firebaseio.com"
              className="fintech-input text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-textPrimary mb-1">
                Firebase API Key
              </label>
              <input
                type="text"
                name="fb_api_key"
                autoComplete="off"
                spellCheck={false}
                value={form.apiKey}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, apiKey: e.target.value }))
                }
                placeholder="AIzaSy..."
                className="fintech-input text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-textPrimary mb-1">
                Project ID
              </label>
              <input
                type="text"
                name="fb_project_id"
                autoComplete="off"
                spellCheck={false}
                value={form.projectId}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, projectId: e.target.value }))
                }
                placeholder="your-project-id"
                className="fintech-input text-xs"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-textPrimary">
                Mã phòng đồng bộ (tối thiểu 16 ký tự)
              </label>
              <button
                type="button"
                onClick={handleGenerateRoomKey}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#60A5FA] hover:underline"
              >
                <KeyRound className="w-3 h-3" />
                Tạo mã ngẫu nhiên
              </button>
            </div>
            <input
              type="text"
              name="fb_sync_room_key"
              autoComplete="off"
              spellCheck={false}
              value={form.syncRoomKey}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, syncRoomKey: e.target.value }))
              }
              placeholder="Nhập mã định danh riêng >= 16 ký tự"
              className="fintech-input text-xs font-mono"
            />
            {form.syncRoomKey.trim().length > 0 &&
              form.syncRoomKey.trim().length < 16 && (
                <p className="mt-1 text-[11px] text-amber-400">
                  Mã phòng cần ít nhất 16 ký tự để đảm bảo quy tắc bảo mật Firebase.
                </p>
              )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="fintech-btn-secondary px-4 py-2 text-xs font-semibold"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="fintech-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Lưu cấu hình
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
