import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { SharedIntentPayload } from '../types';

interface QRMasterNativePlugin {
  setBrightness(options: { level: number }): Promise<void>;
  getPendingShare(): Promise<{ payload: SharedIntentPayload | null }>;
  addListener(
    eventName: 'shareReceived',
    listenerFunc: (payload: SharedIntentPayload) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const QRMasterNative = registerPlugin<QRMasterNativePlugin>('QRMasterNative');

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function setScreenBrightness(max: boolean): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await QRMasterNative.setBrightness({ level: max ? 1.0 : -1.0 });
  } catch {
    // Safe fallback if plugin unavailable
  }
}

export async function getInitialSharePayload(): Promise<SharedIntentPayload | null> {
  if (!isNativePlatform()) return null;
  try {
    const res = await QRMasterNative.getPendingShare();
    return res?.payload || null;
  } catch {
    return null;
  }
}

export async function subscribeSharePayload(
  onReceive: (payload: SharedIntentPayload) => void
): Promise<() => void> {
  if (!isNativePlatform()) return () => {};
  try {
    const handle = await QRMasterNative.addListener('shareReceived', onReceive);
    return () => {
      handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

/**
 * Downloads or saves a PNG/SVG data URL to the device.
 */
export async function saveDataUrlAsFile(
  dataUrl: string,
  filename: string
): Promise<{ savedPath?: string; message: string }> {
  if (isNativePlatform()) {
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const saved = await Filesystem.writeFile({
      path: `QRMaster/${filename}`,
      data: base64,
      directory: Directory.Documents,
      recursive: true,
    });
    return {
      savedPath: saved.uri,
      message: `Đã lưu vào Documents/QRMaster/${filename}`,
    };
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return { message: `Đã tải xuống ${filename}` };
}

export async function saveTextAsFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): Promise<{ savedPath?: string; message: string }> {
  if (isNativePlatform()) {
    const saved = await Filesystem.writeFile({
      path: `QRMaster/${filename}`,
      data: content,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return {
      savedPath: saved.uri,
      message: `Đã lưu vào Documents/QRMaster/${filename}`,
    };
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { message: `Đã tải xuống ${filename}` };
}

export async function shareImageDataUrl(
  dataUrl: string,
  filename: string,
  title = 'QR Bank'
): Promise<string> {
  if (isNativePlatform()) {
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const cached = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title,
      text: title,
      files: [cached.uri],
      dialogTitle: 'Chia sẻ mã QR',
    });
    return 'Đã mở hộp thoại chia sẻ';
  }

  // Web Share API fallback
  if (navigator.share) {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: blob.type || 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return 'Đã chia sẻ ảnh';
      }
    } catch {
      // Fallback to download
    }
  }
  await saveDataUrlAsFile(dataUrl, filename);
  return 'Đã tải ảnh xuống để chia sẻ';
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  }
}

export async function pasteFromClipboard(): Promise<string> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return '';
  }
}
