import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Clock,
  Copy,
  Maximize2,
  Search,
  Trash2,
} from 'lucide-react';
import type { SavedCodeItem } from '../types';
import { copyToClipboard } from '../utils/native';

interface HistoryTabProps {
  items: SavedCodeItem[];
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
  onSaveToVault: (draft: Omit<SavedCodeItem, 'id' | 'createdAt' | 'folderId' | 'pinned'>) => void;
  onOpenFullscreen: (item: SavedCodeItem) => void;
  onToast: (msg: string) => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  items,
  onDeleteItem,
  onClearAll,
  onSaveToVault,
  onOpenFullscreen,
  onToast,
}) => {
  const [filter, setFilter] = useState<'all' | 'scanned' | 'created'>('all');
  const [query, setQuery] = useState('');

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
          <Search className="w-4 h-4 text-[#2563EB] dark:text-blue-400 duotone-icon absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong lịch sử tạo & quét..."
            className="fintech-input pl-10 bg-white dark:bg-[#1E293B] shadow-sm"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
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
                    ? 'border-[#1E3A8A] bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-sm'
                    : 'border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] text-[#475569] dark:text-slate-300 hover:text-[#0F172A]'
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
              className="text-xs font-semibold text-[#475569] dark:text-slate-400 hover:text-red-600"
            >
              Xóa tất cả
            </button>
          )}
        </div>
      </div>

      {/* History List */}
      {filtered.length === 0 ? (
        <div className="fintech-card p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
            <Clock className="w-6 h-6 duotone-icon" />
          </span>
          <p className="text-sm font-bold text-[#0F172A] dark:text-white">Chưa có lịch sử</p>
          <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
            Các mã bạn tạo, quét hoặc cắt lõi sẽ tự động xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <div key={item.id} className="fintech-card p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        item.source === 'created'
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                          : item.source === 'cropped'
                          ? 'bg-[#FEF3C7] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-[#F59E0B]/30'
                          : 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                      }`}
                    >
                      {item.source === 'created'
                        ? 'Tạo'
                        : item.source === 'cropped'
                        ? 'Cắt lõi'
                        : 'Quét'}
                    </span>
                    <h4 className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                      {item.title}
                    </h4>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] dark:text-slate-400 break-all line-clamp-2">
                    {item.content}
                  </p>
                  <span className="mt-1 block text-[11px] text-[#94A3B8]">
                    {new Date(item.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-2 border-t border-[#E2E8F0] dark:border-slate-700">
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
                  className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100 hover:border-[#3B82F6]"
                >
                  <Copy className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400" />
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
                  className="flex-1 flex items-center justify-center gap-1 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] dark:bg-amber-950/30 py-1.5 text-xs font-semibold text-[#B45309] dark:text-amber-300"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Lưu
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-[#475569] dark:text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
