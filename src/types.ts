export type TabId = 'create' | 'scan' | 'vault' | 'history';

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

export type BarcodeFormat = 'CODE128' | 'EAN13' | 'UPC';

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
  expiresAt?: number;
  useCount?: number;
  croppedPreviewUrl?: string;
}

export interface ParsedCodeResult {
  category: QRCategory;
  label: string;
  summary: string;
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
}
