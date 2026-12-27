import React, { useState } from 'react';

export interface PrivacyBlurInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  masked?: boolean;
}

/**
 * Ô nhập liệu chống trình duyệt tự động điền (Autofill) & chống lộ thông tin:
 * - Luôn giữ type="text" (tuyệt đối không dùng type="password").
 * - Khi masked=true, dùng CSS -webkit-text-security: disc (hoặc blur fallback).
 * - Đặt readOnly tạm thời lúc mount, chỉ gỡ khi người dùng chạm/focus vào ô.
 */
export const PrivacyBlurInput: React.FC<PrivacyBlurInputProps> = ({
  masked = false,
  className = '',
  onFocus,
  onPointerDown,
  readOnly,
  ...rest
}) => {
  const [unlocked, setUnlocked] = useState(false);

  const handleUnlock = () => {
    if (!unlocked) {
      setUnlocked(true);
    }
  };

  return (
    <input
      {...rest}
      type="text"
      readOnly={readOnly ?? !unlocked}
      autoComplete="new-password"
      data-lpignore="true"
      data-1p-ignore="true"
      data-bwignore="true"
      data-form-type="other"
      spellCheck={false}
      onPointerDown={(e) => {
        handleUnlock();
        onPointerDown?.(e);
      }}
      onFocus={(e) => {
        handleUnlock();
        onFocus?.(e);
      }}
      className={`fintech-input ${masked ? 'privacy-text-masked' : ''} ${className}`.trim()}
    />
  );
};
