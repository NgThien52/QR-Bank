export interface BaseRecord {
  id: string;
  updatedAt: number; // Dấu thời gian dạng mili-giây (Unix timestamp) bắt buộc để chống ghi đè dữ liệu cũ
  deleted?: boolean; // Cờ xóa mềm (Soft Delete) để đồng bộ thao tác xóa chính xác giữa các thiết bị
}

export interface BankAccountRecord extends BaseRecord {
  bankBin: string;           // Mã định danh ngân hàng chuẩn NAPAS (ví dụ: 970436 cho Vietcombank)
  bankShortName: string;     // Tên viết tắt (VCB, TCB, MB...)
  accountNumber: string;     // Số tài khoản ngân hàng
  accountName?: string;      // Tên chủ tài khoản (tùy chọn)
  defaultAmount?: number;    // Số tiền mặc định
  defaultNote?: string;      // Nội dung chuyển khoản mặc định
  folderId?: string;         // Thư mục phân loại
}

export interface QRHistoryRecord extends BaseRecord {
  type:
    | 'vietqr'
    | 'url'
    | 'wifi'
    | 'contact'
    | 'event'
    | 'location'
    | 'social'
    | 'warranty'
    | 'phone'
    | 'sms'
    | 'email'
    | 'barcode';
  title: string;
  payload: string;
  metadata: Record<string, string | number | boolean>;
}

export type ThemeMode = 'dark' | 'light' | 'system';

export interface AppSettings {
  privacyBlurEnabled: boolean; // Trạng thái bật/tắt chế độ che mờ số tài khoản
  theme: ThemeMode;
  schemaVersion: number;       // Phiên bản cấu trúc dữ liệu phục vụ chuyển đổi tự động
  updatedAt: number;
}

export interface SyncConfigLocal {
  databaseURL: string;
  apiKey: string;
  projectId: string;
  syncRoomKey: string; // Mã định danh không gian đồng bộ cá nhân do người dùng tự nhập
}
