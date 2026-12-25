import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

const OTA_VERSION_URL =
  'https://github.com/NgThien52/QR-Bank/releases/download/latest/version.json';
const OTA_BUNDLE_FALLBACK_URL =
  'https://github.com/NgThien52/QR-Bank/releases/download/latest/web-bundle.zip';
const OTA_INSTALLED_VERSION_KEY = 'qrbank_ota_version_v1';

interface RemoteVersionManifest {
  version: string;
  url?: string;
}

let isCheckingOta = false;

async function checkAndApplyOtaUpdate(): Promise<void> {
  if (isCheckingOta || !Capacitor.isNativePlatform()) return;
  isCheckingOta = true;

  try {
    const res = await fetch(`${OTA_VERSION_URL}?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return;

    const remote = (await res.json()) as Partial<RemoteVersionManifest>;
    if (!remote.version) return;

    const bundleUrl = remote.url || OTA_BUNDLE_FALLBACK_URL;
    const currentLocalVersion = localStorage.getItem(OTA_INSTALLED_VERSION_KEY);
    let currentBundleVersion = '';
    try {
      const current = await CapacitorUpdater.current();
      currentBundleVersion = current?.bundle?.version || '';
    } catch {
      // Ignore if builtin
    }

    if (
      remote.version === currentLocalVersion ||
      remote.version === currentBundleVersion
    ) {
      return;
    }

    const downloaded = await CapacitorUpdater.download({
      url: bundleUrl,
      version: remote.version,
    });
    await CapacitorUpdater.set(downloaded);
    localStorage.setItem(OTA_INSTALLED_VERSION_KEY, remote.version);
  } catch {
    // Offline or fetch/download error — silently keep running current offline bundle
  } finally {
    isCheckingOta = false;
  }
}

/**
 * Self-hosted OTA updater from GitHub Releases (tag `latest`):
 * 1. Confirms current bundle is healthy via notifyAppReady() to avoid rollback.
 * 2. Checks version.json on startup and whenever app returns to foreground.
 * 3. Downloads web-bundle.zip silently in the background and applies it for next launch.
 */
export function initSilentOtaUpdate(): void {
  if (!Capacitor.isNativePlatform()) return;

  CapacitorUpdater.notifyAppReady().catch(() => {});
  void checkAndApplyOtaUpdate();

  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      void checkAndApplyOtaUpdate();
    }
  }).catch(() => {});
}
