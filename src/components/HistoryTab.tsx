import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Clock,
  Copy,
  Eye,
  Maximize2,
  Search,
  Trash2,
} from 'lucide-react';
import type { SavedCodeItem } from '../types';
import { copyToClipboard } from '../utils/native';
import { maskSensitiveText } from '../utils/security';

interface HistoryTabProps {
  items: SavedCodeItem[];
  privacyMode?: boolean;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
  onSaveToVault: (draft: Omit<SavedCodeItem, 'id' | 'createdAt' | 'folderId' | 'pinned'>) => void;
  onOpenFullscreen: (item: SavedCodeItem) => void;
  onToast: (msg: string) => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  items,
  privacyMode = false,
  onDeleteItem,
  onClearAll,
  onSaveToVault,
  onOpenFullscreen,
  onToast,
}) => {
  const [filter, setFilter] = useState<'all' | 'scanned' | 'created'>('all');
  const [query, setQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const revealTemporary = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: true }));
    if (timersRef.current[id]) clearTimeout(timersRef.current[id]);
    timersRef.current[id] = setTimeout(() => {
      setRevealedIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 3000);
  };

  useEffect(() => {
    const clearReveals = () => {
      setRevealedIds({});
      Object.values(timersRef.current).forEach(clearTimeout);
      timersRef.current = {};
    };
    clearReveals();
    window.addEventListener('qrbank:reblur-privacy', clearReveals);
    return () => {
      window.removeEventListener('qrbank:reblur-privacy', clearReveals);
      Object.values(timersRef.current).forEach(clearTimeout);
    };
  }, [privacyMode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'scanned' && item.source === 'created') return false;
      if (filter === 'created' && item.source !== 'created') return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  return (
    <div className="space-y-4 pb-4">
      {/* Search + Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#CBD5E1] duotone-icon absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong lịch sử tạo & quét..."
            className="fintech-input pl-11"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'scanned', label: 'Đã quét / Cắt' },
                { id: 'created', label: 'Đã tạo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                  filter === opt.id
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[#475A80] bg-[#222C40] text-[#F1F5F9] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-semibold text-[#F1F5F9] hover:text-red-400 whitespace-nowrap"
            >
              Xóa tất cả
            </button>
          )}
        </div>
      </div>

      {/* History List */}
      {filtered.length === 0 ? (
        <div className="fintech-card p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#222C40] text-[#93C5FD]">
            <Clock className="w-6 h-6 duotone-icon" />
          </span>
          <p className="text-sm font-bold text-white">Chưa có lịch sử</p>
          <p className="mt-1 text-xs text-[#F1F5F9]">
            Các mã bạn tạo, quét hoặc cắt lõi sẽ tự động xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const isHidden = privacyMode && !revealedIds[item.id];
            return (
              <div key={item.id} className="fintech-card p-3.5 space-y-2.5">
                <div
                  onClick={() => isHidden && revealTemporary(item.id)}
                  className={`flex items-start justify-between gap-2 ${
                    isHidden ? 'cursor-pointer' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="whitespace-nowrap shrink-0 rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                        {item.source === 'created'
                          ? 'Đã tạo'
                          : item.source === 'cropped'
                          ? 'Cắt lõi'
                          : 'Đã quét'}
                      </span>
                      <h4 className="text-sm font-bold text-white truncate">
                        {item.title}
                      </h4>
                    </div>
                    {(() => {
                      const sub = item.subtitle || item.content;
                      const shown = isHidden ? maskSensitiveText(sub) : sub;
                      const isAccountLike =
                        item.category === 'vietqr' && !/^https?:\/\//i.test(sub);
                      return (
                        <p
                          className={`mt-1 text-xs ${
                            isAccountLike
                              ? 'font-mono font-semibold text-sky-300 whitespace-nowrap overflow-x-auto no-scrollbar'
                              : 'text-[#F1F5F9] break-all line-clamp-2'
                          }`}
                        >
                          {shown}
                        </p>
                      );
                    })()}
                    <span className="mt-1 block text-[11px] text-[#CBD5E1]">
                      {new Date(item.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>

                  {isHidden && (
                    <span className="rounded-lg border border-[#4F648E] bg-[#222C40] p-1.5 text-slate-300 shrink-0">
                      <Eye className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-[#475A80]">
                  <button
                    type="button"
                    onClick={() => onOpenFullscreen(item)}
                    className="fintech-btn-primary flex-1 flex items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-semibold"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Hiển thị
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(item.content);
                      onToast('Đã sao chép');
                    }}
                    className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-[#475A80] bg-[#222C40] py-1.5 text-xs font-semibold text-white hover:border-[#3B82F6]"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#60A5FA]" />
                    Chép
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveToVault({
                        title: item.title,
                        subtitle: item.subtitle,
                        content: item.content,
                        kind: item.kind,
                        category: item.category,
                        barcodeFormat: item.barcodeFormat,
                        style: item.style,
                        source: item.source,
                      })
                    }
                    className="flex-1 flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-xl border border-slate-600 bg-slate-800 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#3B82F6]"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    className="rounded-xl border border-[#475A80] bg-[#222C40] p-1.5 text-[#F1F5F9] hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
