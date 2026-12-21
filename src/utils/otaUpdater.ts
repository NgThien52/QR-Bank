import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

const OTA_VERSION_URL = 'https://ngthien52.github.io/QR-Bank/version.json';
const OTA_INSTALLED_VERSION_KEY = 'qrbank_ota_version_v1';

interface RemoteVersionManifest {
  version: string;
  url: string;
}

/**
 * Runs 100% silently in the background on native Android devices:
 * 1. Confirms current bundle is healthy via notifyAppReady() to avoid rollback.
 * 2. Checks version.json on GitHub Pages (bypassing cache).
 * 3. Downloads bundle.zip and queues it for next launch if version changed.
 * 4. Silently ignores any offline or network errors so offline mode stays seamless.
 */
export function initSilentOtaUpdate(): void {
  if (!Capacitor.isNativePlatform()) return;

  // Must be called on startup to confirm current bundle booted successfully
  CapacitorUpdater.notifyAppReady().catch(() => {});

  // Run OTA check asynchronously in background
  (async () => {
    try {
      const res = await fetch(`${OTA_VERSION_URL}?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;

      const remote = (await res.json()) as Partial<RemoteVersionManifest>;
      if (!remote.version || !remote.url) return;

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
        url: remote.url,
        version: remote.version,
      });
      await CapacitorUpdater.set(downloaded);
      localStorage.setItem(OTA_INSTALLED_VERSION_KEY, remote.version);
    } catch {
      // Offline or fetch/download error — silently keep running current offline bundle
    }
  })();
}
