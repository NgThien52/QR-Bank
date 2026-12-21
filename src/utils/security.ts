import type { RetentionDuration } from '../types';

const THEME_KEY = 'qrbank_theme_v1';

export function loadDarkMode(): boolean {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
}

export function saveDarkMode(isDark: boolean): void {
  try {
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  } catch {
    // Ignore storage errors
  }
  if (isDark) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

/**
 * Hashes a 4-digit PIN using SHA-256 via Web Crypto API.
 */
export async function hashPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`qrbank_pin_v1:${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback if subtle is unavailable in insecure HTTP context
  let h = 2166136261;
  const s = `qrbank_pin_v1:${clean}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export function computeExpiresAt(duration: RetentionDuration): number | undefined {
  const now = Date.now();
  switch (duration) {
    case '24h':
      return now + 24 * 60 * 60 * 1000;
    case '7d':
      return now + 7 * 24 * 60 * 60 * 1000;
    case '30d':
      return now + 30 * 24 * 60 * 60 * 1000;
    default:
      return undefined;
  }
}

export function formatRemainingTime(expiresAt?: number): string | null {
  if (!expiresAt) return null;
  const diff = expiresAt - Date.now();
  if (diff <= 0) return 'Đã hết hạn';
  const hours = Math.ceil(diff / (60 * 60 * 1000));
  if (hours < 24) return `Còn ${hours} giờ`;
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000));
  return `Còn ${days} ngày`;
}

export interface ExpiryStatusInfo {
  status: 'valid' | 'expiring' | 'expired';
  daysLeft: number;
  label: string;
}

export function getExpiryStatus(expiryDate?: string): ExpiryStatusInfo | null {
  if (!expiryDate || !expiryDate.trim()) return null;
  const target = new Date(`${expiryDate.trim()}T23:59:59`).getTime();
  if (isNaN(target)) return null;
  const diffDays = Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) {
    return { status: 'expired', daysLeft: diffDays, label: 'Đã hết hạn' };
  }
  if (diffDays <= 30) {
    return {
      status: 'expiring',
      daysLeft: diffDays,
      label: diffDays === 0 ? 'Hết hạn hôm nay' : `Sắp hết hạn (${diffDays} ngày)`,
    };
  }
  return {
    status: 'valid',
    daysLeft: diffDays,
    label: `Còn ${diffDays} ngày`,
  };
}
