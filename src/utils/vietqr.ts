export interface VietnamBank {
  bin: string;
  shortName: string;
  name: string;
  code: string;
}

export const VIETNAM_BANKS: VietnamBank[] = [
  { bin: '970436', shortName: 'Vietcombank', name: 'TMCP Ngoại Thương Việt Nam', code: 'VCB' },
  { bin: '970407', shortName: 'Techcombank', name: 'TMCP Kỹ Thương Việt Nam', code: 'TCB' },
  { bin: '970422', shortName: 'MB Bank', name: 'TMCP Quân Đội', code: 'MB' },
  { bin: '970418', shortName: 'BIDV', name: 'TMCP Đầu Tư và Phát Triển Việt Nam', code: 'BIDV' },
  { bin: '970415', shortName: 'VietinBank', name: 'TMCP Công Thương Việt Nam', code: 'CTG' },
  { bin: '970405', shortName: 'Agribank', name: 'Nông nghiệp và Phát triển Nông thôn', code: 'VBA' },
  { bin: '970416', shortName: 'ACB', name: 'TMCP Á Châu', code: 'ACB' },
  { bin: '970432', shortName: 'VPBank', name: 'TMCP Việt Nam Thịnh Vượng', code: 'VPB' },
  { bin: '970423', shortName: 'TPBank', name: 'TMCP Tiên Phong', code: 'TPB' },
  { bin: '970403', shortName: 'Sacombank', name: 'TMCP Sài Gòn Thương Tín', code: 'STB' },
  { bin: '970437', shortName: 'HDBank', name: 'TMCP Phát Triển TP.HCM', code: 'HDB' },
  { bin: '970441', shortName: 'VIB', name: 'TMCP Quốc Tế Việt Nam', code: 'VIB' },
  { bin: '970443', shortName: 'SHB', name: 'TMCP Sài Gòn - Hà Nội', code: 'SHB' },
  { bin: '970426', shortName: 'MSB', name: 'TMCP Hàng Hải Việt Nam', code: 'MSB' },
  { bin: '970448', shortName: 'OCB', name: 'TMCP Phương Đông', code: 'OCB' },
  { bin: '970440', shortName: 'SeABank', name: 'TMCP Đông Nam Á', code: 'SEAB' },
  { bin: '970431', shortName: 'Eximbank', name: 'TMCP Xuất Nhập Khẩu Việt Nam', code: 'EIB' },
  { bin: '970449', shortName: 'LPBank', name: 'TMCP Lộc Phát Việt Nam', code: 'LPB' },
  { bin: '970428', shortName: 'Nam A Bank', name: 'TMCP Nam Á', code: 'NAB' },
  { bin: '970409', shortName: 'Bac A Bank', name: 'TMCP Bắc Á', code: 'BAB' },
  { bin: '970427', shortName: 'VietABank', name: 'TMCP Việt Á', code: 'VAB' },
  { bin: '970433', shortName: 'VietBank', name: 'TMCP Việt Nam Thương Tín', code: 'VIETBANK' },
  { bin: '970452', shortName: 'KienLongBank', name: 'TMCP Kiên Long', code: 'KLB' },
  { bin: '970454', shortName: 'BVBank', name: 'TMCP Bản Việt (Timo)', code: 'BVB' },
  { bin: '546034', shortName: 'CAKE by VPBank', name: 'Ngân hàng số CAKE', code: 'CAKE' },
  { bin: '546035', shortName: 'Ubank by VPBank', name: 'Ngân hàng số Ubank', code: 'UBANK' },
  { bin: '963388', shortName: 'Timo Digital', name: 'Ngân hàng số Timo', code: 'TIMO' },
  { bin: '970425', shortName: 'ABBank', name: 'TMCP An Bình', code: 'ABB' },
  { bin: '970424', shortName: 'Shinhan Bank', name: 'TNHH MTV Shinhan Việt Nam', code: 'SHBVN' },
  { bin: '970457', shortName: 'Woori Bank', name: 'TNHH MTV Woori Việt Nam', code: 'WVN' },
  { bin: '970430', shortName: 'PGBank', name: 'TMCP Thịnh Vượng và Phát Triển', code: 'PGB' },
  { bin: '970419', shortName: 'NCB', name: 'TMCP Quốc Dân', code: 'NCB' },
  { bin: '970414', shortName: 'OceanBank', name: 'TNHH MTV Đại Dương', code: 'OCEANBANK' },
  { bin: '970412', shortName: 'PVcomBank', name: 'TMCP Đại Chúng Việt Nam', code: 'PVCB' },
  { bin: '970400', shortName: 'SaigonBank', name: 'TMCP Sài Gòn Công Thương', code: 'SGICB' },
];

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Computes CRC-16/CCITT-FALSE (polynomial 0x1021, initial value 0xFFFF)
 * as required by EMVCo QR Code Specification & Napas VietQR.
 */
export function computeCRC16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function sanitizeVietQRText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9 .,/-]/g, '')
    .trim()
    .slice(0, 50);
}

export interface VietQRParams {
  bankBin: string;
  accountNumber: string;
  amount?: string;
  description?: string;
}

/**
 * Generates an EMVCo / Napas 247 VietQR payload string.
 */
export function generateVietQRPayload(params: VietQRParams): string {
  const bin = params.bankBin.replace(/\D/g, '');
  const account = params.accountNumber.replace(/\s+/g, '');
  if (!bin || !account) return '';

  const amountClean = (params.amount || '').replace(/[^\d]/g, '');
  const descClean = sanitizeVietQRText(params.description || '');

  // Tag 00: Payload Format Indicator = "01"
  const pfi = tlv('00', '01');
  // Tag 01: Point of Initiation Method ("11" static, "12" dynamic when amount present)
  const poi = tlv('01', amountClean ? '12' : '11');

  // Tag 38: Merchant Account Information (Napas VietQR)
  //   00: GUID = A000000727
  //   01: Beneficiary Organization (00 = BIN, 01 = Account No)
  //   02: Service Code = QRIBFTTA (Transfer to Account)
  const beneficiary = tlv('00', bin) + tlv('01', account);
  const merchantInfo = tlv(
    '38',
    tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA')
  );

  // Tag 53: Transaction Currency (704 = VND)
  const currency = tlv('53', '704');
  // Tag 54: Transaction Amount (optional)
  const amountTag = amountClean ? tlv('54', amountClean) : '';
  // Tag 58: Country Code (VN)
  const country = tlv('58', 'VN');
  // Tag 62: Additional Data Field Template (08 = Purpose of Transaction)
  const additional = descClean ? tlv('62', tlv('08', descClean)) : '';

  const payloadWithoutCRC =
    pfi + poi + merchantInfo + currency + amountTag + country + additional + '6304';

  const crc = computeCRC16(payloadWithoutCRC);
  return payloadWithoutCRC + crc;
}

function parseTLV(str: string): Record<string, string> {
  const result: Record<string, string> = {};
  let idx = 0;
  while (idx + 4 <= str.length) {
    const tag = str.slice(idx, idx + 2);
    const len = parseInt(str.slice(idx + 2, idx + 4), 10);
    if (isNaN(len) || idx + 4 + len > str.length) break;
    result[tag] = str.slice(idx + 4, idx + 4 + len);
    idx += 4 + len;
  }
  return result;
}

export interface ParsedVietQR {
  bankBin: string;
  bankName: string;
  accountNumber: string;
  amount?: string;
  description?: string;
  isWallet?: boolean;
  crcProvided: string;
  crcComputed: string;
  crcValid: boolean;
}

function detectEWallet(
  raw: string,
  top: Record<string, string>,
  bankBin: string,
  accountNumber: string
): string | null {
  const tag38 = top['38'] || '';
  const tag26 = top['26'] || '';
  const tag51 = top['51'] || '';
  const tag52 = top['52'] || '';
  const tag59 = top['59'] || '';
  const searchPool = `${tag38} ${tag26} ${tag51} ${tag52} ${tag59} ${accountNumber} ${raw}`.toUpperCase();
  const accUpper = accountNumber.toUpperCase();

  // 1. MoMo (BIN 971025 or MOMO / MOMOW2W anywhere in payload)
  if (
    bankBin === '971025' ||
    searchPool.includes('MOMOW2W') ||
    searchPool.includes('MOMO') ||
    accUpper.startsWith('MOMO')
  ) {
    return 'Ví MoMo';
  }

  // 2. ZaloPay (vn.zalopay / ZALOPAY or account starts with 99ZP or BIN 971032)
  if (
    searchPool.includes('VN.ZALOPAY') ||
    searchPool.includes('ZALOPAY') ||
    accUpper.startsWith('99ZP') ||
    /\bZLP\b/.test(searchPool) ||
    bankBin === '971032' ||
    accUpper.startsWith('ZLP')
  ) {
    return 'Ví ZaloPay';
  }

  // 3. ShopeePay (account starts with SPAY or SHOPEEPAY / AIRPAY)
  if (
    accUpper.startsWith('SPAY') ||
    searchPool.includes('SHOPEEPAY') ||
    searchPool.includes('AIRPAY') ||
    /\bSPP\b/.test(searchPool) ||
    accUpper.startsWith('SPP')
  ) {
    return 'Ví ShopeePay';
  }

  // 4. VNPay
  if (searchPool.includes('VNPAY')) {
    return 'VNPay QR';
  }

  return null;
}

export function parseVietQRPayload(raw: string): ParsedVietQR | null {
  if (!raw.startsWith('000201')) return null;
  const top = parseTLV(raw);
  const tag38 = top['38'];
  const tag26 = top['26'];
  const tag51 = top['51'];

  let bankBin = '';
  let accountNumber = '';

  if (tag38) {
    const t38 = parseTLV(tag38);
    const beneficiary = t38['01'] ? parseTLV(t38['01']) : {};
    bankBin = beneficiary['00'] || '';
    accountNumber = beneficiary['01'] || t38['01'] || '';
  }

  if (!accountNumber && tag26) {
    const t26 = parseTLV(tag26);
    accountNumber = t26['01'] || t26['02'] || '';
  }

  if (!accountNumber && tag51) {
    const t51 = parseTLV(tag51);
    accountNumber = t51['01'] || t51['02'] || '';
  }

  const walletName = detectEWallet(raw, top, bankBin, accountNumber);

  // Require either VietQR GUID, e-wallet match, or explicit BIN+Account
  const isNapas = Boolean(tag38 && tag38.includes('A000000727'));
  if (!walletName && (!isNapas || !bankBin || !accountNumber)) {
    return null;
  }

  const bank = bankBin ? VIETNAM_BANKS.find((b) => b.bin === bankBin) : undefined;
  const resolvedName = walletName
    ? walletName
    : bank
    ? `${bank.shortName} (${bank.code})`
    : 'Chuyển khoản ngân hàng';

  let cleanAccount = accountNumber || top['59'] || '';
  if (walletName === 'Ví MoMo' && /^MOMOW2W\d+$/i.test(cleanAccount)) {
    cleanAccount = cleanAccount.replace(/^MOMOW2W/i, '');
  } else if (walletName === 'Ví MoMo' && /^MOMO\d+$/i.test(cleanAccount)) {
    cleanAccount = cleanAccount.replace(/^MOMO/i, '');
  }
  const tag62 = top['62'] ? parseTLV(top['62']) : {};

  const crcIdx = raw.lastIndexOf('6304');
  const crcProvided = crcIdx >= 0 ? raw.slice(crcIdx + 4, crcIdx + 8).toUpperCase() : '';
  const crcComputed = crcIdx >= 0 ? computeCRC16(raw.slice(0, crcIdx + 4)) : '';
  const crcValid = Boolean(crcProvided && crcProvided === crcComputed);

  return {
    bankBin,
    bankName: resolvedName,
    accountNumber: cleanAccount,
    amount: top['54'],
    description: tag62['08'],
    isWallet: Boolean(walletName),
    crcProvided,
    crcComputed,
    crcValid,
  };
}
