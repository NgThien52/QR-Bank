import React, { useState } from 'react';
import { ChevronDown, ClipboardPaste } from 'lucide-react';
import type { VietnamBank } from '../utils/vietqr';
import { PrivacyBlurInput } from './PrivacyBlurInput';

interface VietQRFormProps {
  bankBin: string;
  bankSearch: string;
  filteredBanks: VietnamBank[];
  accountNumber: string;
  amount: string;
  transferMemo: string;
  masked: boolean;
  onBankSearchChange: (val: string) => void;
  onBankBinChange: (val: string) => void;
  onAccountNumberChange: (val: string) => void;
  onAmountChange: (val: string) => void;
  onTransferMemoChange: (val: string) => void;
  onPasteAccount: () => void;
  onRevealPrivacy?: () => void;
}

/**
 * Biểu mẫu tạo mã VietQR đã chặn Autofill đa lớp:
 * - Form bọc autoComplete="off"
 * - Không dùng type="password"
 * - Tên trường riêng biệt + readOnly tạm thời + PrivacyBlurInput
 */
export const VietQRForm: React.FC<VietQRFormProps> = ({
  bankBin,
  bankSearch,
  filteredBanks,
  accountNumber,
  amount,
  transferMemo,
  masked,
  onBankSearchChange,
  onBankBinChange,
  onAccountNumberChange,
  onAmountChange,
  onTransferMemoChange,
  onPasteAccount,
  onRevealPrivacy,
}) => {
  const [bankSearchUnlocked, setBankSearchUnlocked] = useState(false);

  return (
    <form
      autoComplete="off"
      onSubmit={(e) => e.preventDefault()}
      className="space-y-3.5"
    >
      <div>
        <label className="block text-xs font-semibold text-textPrimary mb-1.5">
          Ngân hàng thụ hưởng
        </label>
        <input
          type="text"
          name="qr_bank_search_field"
          readOnly={!bankSearchUnlocked}
          autoComplete="new-password"
          data-lpignore="true"
          data-1p-ignore="true"
          data-bwignore="true"
          data-form-type="other"
          spellCheck={false}
          value={bankSearch}
          onPointerDown={() => setBankSearchUnlocked(true)}
          onFocus={() => setBankSearchUnlocked(true)}
          onChange={(e) => onBankSearchChange(e.target.value)}
          placeholder="Tìm nhanh tên ngân hàng..."
          className="fintech-input mb-2"
        />
        <div className="relative">
          <select
            name="qr_bank_bin_select"
            autoComplete="off"
            value={bankBin}
            onChange={(e) => onBankBinChange(e.target.value)}
            className="fintech-input appearance-none pr-10"
          >
            {filteredBanks.map((bank) => (
              <option key={bank.bin} value={bank.bin}>
                {bank.shortName} ({bank.code})
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-textSecondary" />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-semibold text-textPrimary">
            Số tài khoản *
          </label>
          <button
            type="button"
            onClick={onPasteAccount}
            className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-border bg-inputBg px-2.5 py-1 text-[11px] font-semibold text-[#93C5FD] hover:border-[#2563EB]"
          >
            <ClipboardPaste className="w-3 h-3" />
            Dán STK
          </button>
        </div>
        <PrivacyBlurInput
          name="qr_account_num_field"
          inputMode="numeric"
          pattern="[0-9]*"
          masked={masked}
          value={accountNumber}
          onChange={(e) => onAccountNumberChange(e.target.value)}
          onFocus={() => onRevealPrivacy?.()}
          placeholder="VD: 0123456789"
          className="font-medium tracking-wide"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-textPrimary mb-1.5">
            Số tiền (VNĐ — tùy chọn)
          </label>
          <input
            type="text"
            name="qr_amount_field"
            inputMode="numeric"
            autoComplete="off"
            data-lpignore="true"
            data-form-type="other"
            spellCheck={false}
            value={amount}
            onChange={(e) => onAmountChange(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="VD: 150000"
            className="fintech-input"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-textPrimary mb-1.5">
            Nội dung chuyển khoản
          </label>
          <input
            type="text"
            name="qr_transfer_memo_field"
            autoComplete="off"
            data-lpignore="true"
            data-form-type="other"
            spellCheck={false}
            value={transferMemo}
            onChange={(e) => onTransferMemoChange(e.target.value)}
            placeholder="VD: Thanh toan don hang"
            className="fintech-input"
          />
        </div>
      </div>
    </form>
  );
};
