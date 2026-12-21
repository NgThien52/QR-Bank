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
    <div className="space-y-4 pb-6">
      {/* Search + Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong lịch sử tạo & quét..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3.5 py-2.5 text-sm text-[#0A0A0D] focus:border-[#0A0A0D] focus:bg-white focus:outline-none"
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
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  filter === opt.id
                    ? 'border-[#0A0A0D] bg-[#0A0A0D] text-white'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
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
              className="text-xs font-medium text-[#475569] hover:text-red-600"
            >
              Xóa tất cả
            </button>
          )}
        </div>
      </div>

      {/* History List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center">
          <Clock className="w-8 h-8 mx-auto text-[#475569] mb-2" />
          <p className="text-sm font-medium text-[#0A0A0D]">Chưa có lịch sử</p>
          <p className="mt-1 text-xs text-[#475569]">
            Các mã bạn tạo, quét hoặc cắt lõi sẽ tự động xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#475569]">
                      {item.source === 'created'
                        ? 'Tạo'
                        : item.source === 'cropped'
                        ? 'Cắt lõi'
                        : 'Quét'}
                    </span>
                    <h4 className="text-sm font-semibold text-[#0A0A0D] truncate">
                      {item.title}
                    </h4>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] break-all line-clamp-2">
                    {item.content}
                  </p>
                  <span className="mt-1 block text-[11px] text-[#475569]">
                    {new Date(item.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-1 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => onOpenFullscreen(item)}
                  className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-[#0A0A0D] py-1.5 text-xs font-medium text-white"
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
                  className="flex-1 flex items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 text-xs font-medium text-[#0A0A0D]"
                >
                  <Copy className="w-3.5 h-3.5" />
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
                  className="flex-1 flex items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white py-1.5 text-xs font-medium text-[#0A0A0D]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Lưu
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#475569] hover:text-red-600"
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
