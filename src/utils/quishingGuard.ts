export interface QuishingReport {
  level: 'safe' | 'warning';
  warnings: string[];
}

const SHORTENER_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'rb.gy',
  'is.gd',
  's.id',
  'cutt.ly',
  'shorturl.at',
  'rebrand.ly',
  'ow.ly',
  'buff.ly',
  'tiny.cc',
  'v.gd',
]);

/**
 * Inspects a scanned URL for common Quishing / phishing indicators:
 * - Unencrypted HTTP protocol
 * - Direct IP address instead of domain
 * - Punycode (xn--) or non-ASCII homograph characters
 * - Known URL shortener services
 */
export function inspectUrlSafety(rawUrl: string): QuishingReport {
  const warnings: string[] = [];
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      level: 'warning',
      warnings: ['Định dạng đường dẫn không chuẩn, hãy cẩn thận trước khi mở.'],
    };
  }

  if (parsed.protocol === 'http:') {
    warnings.push('Dùng giao thức HTTP không mã hóa (dễ bị nghe lén dữ liệu).');
  }

  const host = parsed.hostname.toLowerCase();

  // IPv4 or IPv6 direct host
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
    warnings.push('Liên kết trỏ trực tiếp tới địa chỉ IP thay vì tên miền chính thức.');
  }

  // Punycode or non-ASCII characters
  if (host.includes('xn--') || /[^\x00-\x7F]/.test(rawUrl)) {
    warnings.push('Tên miền chứa ký tự đặc biệt / Punycode (nguy cơ giả mạo tên miền).');
  }

  // Shortener
  if (SHORTENER_DOMAINS.has(host)) {
    warnings.push(`Sử dụng dịch vụ rút gọn link (${host}), ẩn địa chỉ đích thực tế.`);
  }

  return {
    level: warnings.length > 0 ? 'warning' : 'safe',
    warnings,
  };
}
