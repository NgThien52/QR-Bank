import type { SocialPlatform } from '../types';

/**
 * Formats an HTML datetime-local string ("YYYY-MM-DDTHH:mm") into iCalendar "YYYYMMDDTHHMMSS".
 */
function formatICalDateTime(dtLocal: string): string {
  const clean = dtLocal.trim();
  if (!clean) return '';
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return '';
  const [, y, m, d, hh, mm, ss] = match;
  return `${y}${m}${d}T${hh}${mm}${ss || '00'}`;
}

export function buildEventPayload(params: {
  title: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
}): string {
  const title = params.title.trim();
  const dtStart = formatICalDateTime(params.start);
  const dtEnd = formatICalDateTime(params.end);
  if (!title || !dtStart || !dtEnd) return '';

  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QR Bank//Event//VI',
    'BEGIN:VEVENT',
    `SUMMARY:${esc(title)}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
  ];
  if (params.location?.trim()) {
    lines.push(`LOCATION:${esc(params.location.trim())}`);
  }
  if (params.description?.trim()) {
    lines.push(`DESCRIPTION:${esc(params.description.trim())}`);
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\n');
}

export function parseGoogleMapsCoords(input: string): { lat: string; lng: string } | null {
  const text = input.trim();
  if (!text) return null;
  // Match patterns like @10.7769,106.7009 or q=10.7769,106.7009 or plain "10.7769, 106.7009"
  const match = text.match(/(-?\d{1,3}\.\d+)[,\s]+(-?\d{1,3}\.\d+)/);
  if (!match) return null;
  const latNum = parseFloat(match[1]);
  const lngNum = parseFloat(match[2]);
  if (isNaN(latNum) || isNaN(lngNum)) return null;
  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) return null;
  return { lat: match[1], lng: match[2] };
}

export function buildGeoPayload(lat: string, lng: string, label?: string): string {
  const latClean = lat.trim();
  const lngClean = lng.trim();
  if (!latClean || !lngClean) return '';
  const labelClean = (label || '').trim();
  if (labelClean) {
    return `geo:${latClean},${lngClean}?q=${latClean},${lngClean}(${encodeURIComponent(
      labelClean
    )})`;
  }
  return `geo:${latClean},${lngClean}?q=${latClean},${lngClean}`;
}

export const SOCIAL_PLATFORMS: {
  id: SocialPlatform;
  name: string;
  color: string;
  shortTag: string;
  placeholder: string;
  supportsMessage?: boolean;
}[] = [
  {
    id: 'zalo',
    name: 'Zalo',
    color: '#0068FF',
    shortTag: 'Zalo',
    placeholder: 'Số điện thoại hoặc Zalo ID',
    supportsMessage: true,
  },
  {
    id: 'facebook',
    name: 'Facebook',
    color: '#1877F2',
    shortTag: 'fb',
    placeholder: 'Username hoặc ID trang',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    color: '#0F172A',
    shortTag: 'TT',
    placeholder: 'Username (không cần @)',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    color: '#FF0000',
    shortTag: 'YT',
    placeholder: 'Handle kênh (VD: qrbank)',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    color: '#229ED9',
    shortTag: 'TG',
    placeholder: 'Username Telegram',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    color: '#25D366',
    shortTag: 'WA',
    placeholder: 'SĐT quốc tế (VD: 84912345678)',
    supportsMessage: true,
  },
  {
    id: 'shopee',
    name: 'Shopee',
    color: '#EE4D2D',
    shortTag: 'SP',
    placeholder: 'Username gian hàng Shopee',
  },
];

export function buildSocialPayload(
  platform: SocialPlatform,
  handle: string,
  message?: string
): string {
  const raw = handle.trim();
  if (!raw) return '';
  const cleanHandle = raw.replace(/^@/, '');
  const msg = (message || '').trim();

  switch (platform) {
    case 'zalo': {
      const id = cleanHandle.replace(/\s+/g, '');
      return msg ? `https://zalo.me/${id}?text=${encodeURIComponent(msg)}` : `https://zalo.me/${id}`;
    }
    case 'facebook':
      return `https://facebook.com/${cleanHandle}`;
    case 'tiktok':
      return `https://www.tiktok.com/@${cleanHandle}`;
    case 'youtube':
      return `https://www.youtube.com/@${cleanHandle}`;
    case 'telegram':
      return `https://t.me/${cleanHandle}`;
    case 'whatsapp': {
      const digits = cleanHandle.replace(/[^\d]/g, '');
      if (!digits) return '';
      return msg
        ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/${digits}`;
    }
    case 'shopee':
      return `https://shopee.vn/${cleanHandle}`;
    default:
      return '';
  }
}

/**
 * Generates a crisp vector SVG data URI for the selected social platform badge.
 */
export function getSocialLogoDataUrl(platform: SocialPlatform): string {
  const meta = SOCIAL_PLATFORMS.find((p) => p.id === platform) || SOCIAL_PLATFORMS[0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <rect width="120" height="120" rx="28" fill="${meta.color}" />
    <text x="60" y="72" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="${
      meta.shortTag.length > 2 ? '36' : '46'
    }" fill="#FFFFFF">${meta.shortTag}</text>
  </svg>`;
  const encoded = btoa(unescape(encodeURIComponent(svg)));
  return `data:image/svg+xml;base64,${encoded}`;
}

export function buildProductPayload(params: {
  productName: string;
  sku: string;
  warrantyDate?: string;
  notes?: string;
}): string {
  const name = params.productName.trim();
  const sku = params.sku.trim();
  const date = (params.warrantyDate || '').trim();
  const notes = (params.notes || '').trim();

  if (!name && !sku) return '';
  const lines: string[] = [];
  if (name) lines.push(`SAN PHAM: ${name}`);
  if (sku) lines.push(`SKU/SERIAL: ${sku}`);
  if (date) lines.push(`BAO HANH: ${date}`);
  if (notes) lines.push(`GHI CHU: ${notes}`);
  return lines.join('\n');
}

export interface BatchEntry {
  index: number;
  label: string;
  content: string;
}

export function parseBatchLines(raw: string): BatchEntry[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    const sepIdx = line.indexOf('|');
    if (sepIdx > 0) {
      const label = line.slice(0, sepIdx).trim();
      const content = line.slice(sepIdx + 1).trim();
      if (content) {
        return {
          index: idx + 1,
          label: label || `QR_${idx + 1}`,
          content,
        };
      }
    }
    return {
      index: idx + 1,
      label: `QR_${String(idx + 1).padStart(2, '0')}`,
      content: line,
    };
  });
}
