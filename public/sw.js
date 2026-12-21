const DB_NAME = 'qrbank-share-db';
const STORE_NAME = 'pending';

function openShareDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putPendingShare(payload) {
  const db = await openShareDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(payload, 'latest');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method === 'POST' &&
    url.searchParams.get('share-target') === '1'
  ) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const file = formData.get('image');
          if (file && typeof file === 'object' && 'arrayBuffer' in file) {
            const imageDataUrl = await blobToDataUrl(file);
            await putPendingShare({
              type: 'image',
              imageDataUrl,
              mimeType: file.type || 'image/png',
            });
          } else {
            const text =
              formData.get('url') ||
              formData.get('text') ||
              formData.get('title') ||
              '';
            if (text) {
              await putPendingShare({ type: 'text', text: String(text) });
            }
          }
        } catch {
          // Ignore malformed share payload
        }
        return Response.redirect('/QR-Bank/?shared=1', 303);
      })()
    );
  }
});
