import React, { useState } from 'react';
import { CreditCard, ScanText, ShieldCheck } from 'lucide-react';
import type { LoyaltyCardItem, QuickCopyItem, SavedCodeItem } from '../types';
import { WalletCopySection } from './tools/WalletCopySection';
import { SecurityToolsSection } from './tools/SecurityToolsSection';
import { OcrNfcSection } from './tools/OcrNfcSection';

interface ToolsTabProps {
  loyaltyCards: LoyaltyCardItem[];
  quickCopyItems: QuickCopyItem[];
  vaultItems: SavedCodeItem[];
  privacyMode: boolean;
  onAddLoyaltyCard: (card: Omit<LoyaltyCardItem, 'id' | 'createdAt'>) => void;
  onDeleteLoyaltyCard: (id: string) => void;
  onUseLoyaltyCard: (id: string) => void;
  onAddQuickCopy: (item: Omit<QuickCopyItem, 'id' | 'createdAt' | 'useCount'>) => void;
  onDeleteQuickCopy: (id: string) => void;
  onUseQuickCopy: (id: string) => void;
  onSaveToVault: (draft: Omit<SavedCodeItem, 'id' | 'createdAt' | 'folderId' | 'pinned'>) => void;
  onToast: (msg: string) => void;
}

type ToolsSubTab = 'wallet' | 'security' | 'ocr_nfc';

export const ToolsTab: React.FC<ToolsTabProps> = ({
  loyaltyCards,
  quickCopyItems,
  vaultItems,
  privacyMode,
  onAddLoyaltyCard,
  onDeleteLoyaltyCard,
  onUseLoyaltyCard,
  onAddQuickCopy,
  onDeleteQuickCopy,
  onUseQuickCopy,
  onSaveToVault,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<ToolsSubTab>('wallet');

  return (
    <div className="space-y-4 pb-4">
      {/* Horizontal Sub-Tab Bar */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#1E293B] p-1.5 shadow-card">
        <button
          type="button"
          onClick={() => setSubTab('wallet')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-[11px] sm:text-xs font-semibold transition-all ${
            subTab === 'wallet'
              ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-800'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5 shrink-0 duotone-icon" />
          <span className="truncate">Thẻ &amp; Copy</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('security')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-[11px] sm:text-xs font-semibold transition-all ${
            subTab === 'security'
              ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 duotone-icon" />
          <span className="truncate">Ảnh &amp; Ký tên</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('ocr_nfc')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-[11px] sm:text-xs font-semibold transition-all ${
            subTab === 'ocr_nfc'
              ? 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white shadow-blue-glow'
              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-800'
          }`}
        >
          <ScanText className="w-3.5 h-3.5 shrink-0 duotone-icon" />
          <span className="truncate">OCR &amp; NFC</span>
        </button>
      </div>

      {subTab === 'wallet' && (
        <WalletCopySection
          loyaltyCards={loyaltyCards}
          quickCopyItems={quickCopyItems}
          privacyMode={privacyMode}
          onAddLoyaltyCard={onAddLoyaltyCard}
          onDeleteLoyaltyCard={onDeleteLoyaltyCard}
          onUseLoyaltyCard={onUseLoyaltyCard}
          onAddQuickCopy={onAddQuickCopy}
          onDeleteQuickCopy={onDeleteQuickCopy}
          onUseQuickCopy={onUseQuickCopy}
          onToast={onToast}
        />
      )}

      {subTab === 'security' && <SecurityToolsSection onToast={onToast} />}

      {subTab === 'ocr_nfc' && (
        <OcrNfcSection
          vaultItems={vaultItems}
          onSaveAsQuickCopy={onAddQuickCopy}
          onSaveToVault={onSaveToVault}
          onToast={onToast}
        />
      )}
    </div>
  );
};
