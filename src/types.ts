export type TabId = 'create' | 'scan' | 'vault' | 'history' | 'tools';

export type CodeKind = 'qr' | 'barcode';

export type QRCategory =
  | 'url'
  | 'vietqr'
  | 'wifi'
  | 'vcard'
  | 'phone'
  | 'sms'
  | 'email'
  | 'geo'
  | 'event'
  | 'social'
  | 'product'
  | 'batch'
  | 'file'
  | 'barcode'
  | 'text';

export type SocialPlatform =
  | 'zalo'
  | 'facebook'
  | 'tiktok'
  | 'youtube'
  | 'telegram'
  | 'whatsapp'
  | 'shopee';

export type BarcodeFormat = 'CODE128' | 'EAN13' | 'UPC' | 'CODE39';

export type LoyaltyCardColor = 'sapphire' | 'obsidian' | 'gold' | 'ruby' | 'indigo';

export interface LoyaltyCardItem {
  id: string;
  name: string;
  cardNumber: string;
  format: 'CODE128' | 'EAN13' | 'CODE39';
  color: LoyaltyCardColor;
  expiryDate?: string;
  useCount?: number;
  createdAt: number;
  updatedAt?: number;
  deleted?: boolean;
}

export type QuickCopyCategory = 'bank' | 'identity' | 'address' | 'wifi';

export interface QuickCopyItem {
  id: string;
  title: string;
  value: string;
  note?: string;
  category: QuickCopyCategory;
  expiryDate?: string;
  useCount: number;
  createdAt: number;
  updatedAt?: number;
  deleted?: boolean;
}

export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export type DotStyle = 'square' | 'rounded' | 'dots';

export interface QRStyleOptions {
  fgColor: string;
  bgColor: string;
  dotStyle: DotStyle;
  errorCorrection: ErrorCorrectionLevel;
  logoDataUrl?: string;
}

export interface VaultFolder {
  id: string;
  name: string;
  icon: 'bank' | 'link' | 'wifi' | 'briefcase' | 'folder';
  createdAt: number;
  updatedAt?: number;
  deleted?: boolean;
  pinHash?: string;
}

export type RetentionDuration = 'forever' | '24h' | '7d' | '30d';

export interface SavedCodeItem {
  id: string;
  title: string;
  subtitle?: string;
  content: string;
  kind: CodeKind;
  category: QRCategory;
  barcodeFormat?: BarcodeFormat;
  style?: QRStyleOptions;
  folderId?: string;
  pinned?: boolean;
  source: 'created' | 'scanned' | 'cropped';
  createdAt: number;
  updatedAt?: number;
  deleted?: boolean;
  expiresAt?: number;
  expiryDate?: string;
  useCount?: number;
  croppedPreviewUrl?: string;
}

export interface ParsedCodeResult {
  category: QRCategory;
  label: string;
  summary: string;
  suggestedTitle?: string;
  suggestedSubtitle?: string;
  raw: string;
  fields: Record<string, string>;
}

export interface SharedIntentPayload {
  type: 'text' | 'image';
  text?: string;
  imageDataUrl?: string;
  mimeType?: string;
}

export interface VaultBackupData {
  version: number;
  exportedAt: string;
  folders: VaultFolder[];
  vaultItems: SavedCodeItem[];
  historyItems?: SavedCodeItem[];
  loyaltyCards?: LoyaltyCardItem[];
  quickCopyItems?: QuickCopyItem[];
}
