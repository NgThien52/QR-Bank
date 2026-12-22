import type { ParsedCodeResult } from '../types';
import { parseVietQRPayload } from './vietqr';

export function buildWifiPayload(
  ssid: string,
  password: string,
  encryption: 'WPA' | 'WEP' | 'nopass',
  hidden = false
): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  const t = encryption === 'nopass' ? 'nopass' : encryption;
  const p = encryption === 'nopass' ? '' : esc(password);
  return `WIFI:T:${t};S:${esc(ssid)};P:${p};H:${hidden ? 'true' : 'false'};;`;
}

export function buildVCardPayload(data: {
  fullName: string;
  phone: string;
  email: string;
  website: string;
  address: string;
}): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  if (data.fullName.trim()) {
    lines.push(`FN:${data.fullName.trim()}`);
    lines.push(`N:${data.fullName.trim()};;;;`);
  }
  if (data.phone.trim()) lines.push(`TEL;TYPE=CELL:${data.phone.trim()}`);
  if (data.email.trim()) lines.push(`EMAIL:${data.email.trim()}`);
  if (data.website.trim()) lines.push(`URL:${data.website.trim()}`);
  if (data.address.trim()) lines.push(`ADR;TYPE=HOME:;;${data.address.trim()};;;;`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export function parseScannedContent(raw: string, formatHint?: string): ParsedCodeResult {
  const text = raw.trim();

  // 1. VietQR / E-Wallet (MoMo, ZaloPay, ShopeePay, VNPay)
  const vietqr = parseVietQRPayload(text);
  if (vietqr) {
    const fields: Record<string, string> = {
      [vietqr.isWallet ? 'Ví / Kênh' : 'Ngân hàng']: vietqr.bankName,
    };
    if (vietqr.accountNumber) {
      fields['Số tài khoản'] = vietqr.accountNumber;
    }
    if (vietqr.amount) {
      fields['Số tiền'] = `${Number(vietqr.amount).toLocaleString('vi-VN')} VNĐ`;
    }
    if (vietqr.description) {
      fields['Nội dung'] = vietqr.description;
    }
    const summaryText = vietqr.accountNumber
      ? `${vietqr.bankName} • ${vietqr.accountNumber}`
      : vietqr.bankName;
    return {
      category: 'vietqr',
      label: vietqr.isWallet ? vietqr.bankName : 'Chuyển khoản ngân hàng',
      summary: summaryText,
      suggestedTitle: vietqr.bankName,
      suggestedSubtitle: vietqr.accountNumber || vietqr.description || vietqr.bankName,
      raw: text,
      fields,
    };
  }

  // 2. Wi-Fi
  if (/^WIFI:/i.test(text)) {
    const ssidMatch = text.match(/S:([^;]*)/);
    const passMatch = text.match(/P:([^;]*)/);
    const typeMatch = text.match(/T:([^;]*)/);
    const ssid = ssidMatch ? ssidMatch[1].replace(/\\([\\;,:"])/g, '$1') : '';
    const password = passMatch ? passMatch[1].replace(/\\([\\;,:"])/g, '$1') : '';
    const security = typeMatch ? typeMatch[1] : 'WPA';
    return {
      category: 'wifi',
      label: 'Mạng Wi-Fi',
      summary: ssid || 'Wi-Fi không tên',
      raw: text,
      fields: {
        'Tên mạng (SSID)': ssid,
        'Mật khẩu': password || '(Không có mật khẩu)',
        'Bảo mật': security,
      },
    };
  }

  // 3. vCard
  if (/^BEGIN:VCARD/i.test(text)) {
    const getField = (regex: RegExp) => {
      const m = text.match(regex);
      return m ? m[1].trim() : '';
    };
    const fn = getField(/^FN[^:]*:(.+)$/im);
    const tel = getField(/^TEL[^:]*:(.+)$/im);
    const email = getField(/^EMAIL[^:]*:(.+)$/im);
    const url = getField(/^URL[^:]*:(.+)$/im);
    const adr = getField(/^ADR[^:]*:(.+)$/im).replace(/;+/g, ' ').trim();
    const fields: Record<string, string> = {};
    if (fn) fields['Họ tên'] = fn;
    if (tel) fields['Số điện thoại'] = tel;
    if (email) fields['Email'] = email;
    if (url) fields['Zalo / Website'] = url;
    if (adr) fields['Địa chỉ'] = adr;
    return {
      category: 'vcard',
      label: 'Danh bạ (vCard)',
      summary: fn || tel || 'Liên hệ',
      raw: text,
      fields,
    };
  }

  // 4. Phone
  if (/^tel:/i.test(text)) {
    const phone = text.replace(/^tel:/i, '');
    return {
      category: 'phone',
      label: 'Số điện thoại',
      summary: phone,
      raw: text,
      fields: { 'Số điện thoại': phone },
    };
  }

  // 5. SMS
  if (/^smsto:/i.test(text) || /^sms:/i.test(text)) {
    const stripped = text.replace(/^smsto:/i, '').replace(/^sms:/i, '');
    const [phone, ...bodyParts] = stripped.split(':');
    const body = bodyParts.join(':');
    return {
      category: 'sms',
      label: 'Tin nhắn SMS',
      summary: phone,
      raw: text,
      fields: {
        'Số nhận': phone,
        'Nội dung': body || '(Trống)',
      },
    };
  }

  // 6. Email
  if (/^mailto:/i.test(text)) {
    const [addrPart, queryPart] = text.replace(/^mailto:/i, '').split('?');
    const params = new URLSearchParams(queryPart || '');
    const fields: Record<string, string> = { Email: addrPart };
    if (params.get('subject')) fields['Tiêu đề'] = params.get('subject') || '';
    if (params.get('body')) fields['Nội dung'] = params.get('body') || '';
    return {
      category: 'email',
      label: 'Email',
      summary: addrPart,
      raw: text,
      fields,
    };
  }

  // 7. GPS
  if (/^geo:/i.test(text)) {
    const coords = text.replace(/^geo:/i, '').split('?')[0];
    return {
      category: 'geo',
      label: 'Tọa độ GPS',
      summary: coords,
      raw: text,
      fields: { 'Tọa độ': coords },
    };
  }

  // 8. Data URI
  if (/^data:/i.test(text)) {
    const mime = text.slice(5, text.indexOf(';')) || 'application/octet-stream';
    return {
      category: 'file',
      label: 'Tệp nhúng Offline (Data URI)',
      summary: mime,
      raw: text,
      fields: { 'Định dạng': mime, 'Kích thước': `${text.length} ký tự` },
    };
  }

  // 9. URL (with friendly Social / E-commerce short titles)
  if (/^https?:\/\//i.test(text)) {
    const lower = text.toLowerCase();
    let shortTitle = 'Liên kết Web';
    if (lower.includes('zaloapp.com/qr') || lower.includes('zalo.me/')) {
      shortTitle = 'Tài khoản Zalo';
    } else if (lower.includes('facebook.com') || lower.includes('fb.com')) {
      shortTitle = 'Tài khoản Facebook';
    } else if (lower.includes('m.me/')) {
      shortTitle = 'Messenger';
    } else if (lower.includes('tiktok.com')) {
      shortTitle = 'Tài khoản TikTok';
    } else if (lower.includes('shopee.vn')) {
      shortTitle = 'Gian hàng Shopee';
    } else {
      try {
        shortTitle = new URL(text).hostname.replace(/^www\./i, '');
      } catch {
        shortTitle = 'Liên kết Web';
      }
    }

    return {
      category: 'url',
      label: shortTitle,
      summary: text,
      suggestedTitle: shortTitle,
      suggestedSubtitle: text,
      raw: text,
      fields: { 'Đường dẫn': text },
    };
  }

  // 10. 1D Barcode hint
  if (formatHint && formatHint !== 'QR_CODE') {
    return {
      category: 'barcode',
      label: `Mã vạch (${formatHint})`,
      summary: text,
      raw: text,
      fields: { 'Mã số': text, 'Chuẩn': formatHint },
    };
  }

  // 11. Plain text
  return {
    category: 'text',
    label: 'Văn bản',
    summary: text.slice(0, 80),
    raw: text,
    fields: { 'Nội dung': text },
  };
}

/**
 * Returns a short platform prefix (e.g. "Zalo", "Facebook", "TikTok", "Shopee")
 * when the QR content or title represents a known social/marketplace account.
 */
export function detectSocialPrefix(contentOrTitle: string): string | null {
  const lower = (contentOrTitle || '').toLowerCase();
  if (lower.includes('zaloapp.com/qr') || lower.includes('zalo.me/') || lower.includes('tài khoản zalo')) {
    return 'Zalo';
  }
  if (lower.includes('facebook.com') || lower.includes('fb.com') || lower.includes('tài khoản facebook')) {
    return 'Facebook';
  }
  if (lower.includes('m.me/') || lower.includes('messenger')) {
    return 'Messenger';
  }
  if (lower.includes('tiktok.com') || lower.includes('tài khoản tiktok')) {
    return 'TikTok';
  }
  if (lower.includes('shopee.vn') || lower.includes('gian hàng shopee')) {
    return 'Shopee';
  }
  return null;
}
