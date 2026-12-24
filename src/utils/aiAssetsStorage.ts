export type AiAssetKind = 'text' | 'code' | 'audio';

export interface GeneratedAiAsset {
  id: string;
  mode: AiAssetKind;
  prompt: string;
  content?: string;
  code?: string;
  language?: string;
  voice?: string;
  mimeType?: string;
  audioDataUrl?: string;
  filename?: string;
  createdAt: string;
}

const DB_NAME = 'itar_ai_assets_db_v1';
const STORE_NAME = 'assets';
const FALLBACK_LS_KEY = 'itar_ai_assets_fallback_v1';

function openAssetsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

function saveFallback(items: GeneratedAiAsset[]) {
  try {
    // Store lightweight text/code items only if IndexedDB is unavailable
    const light = items.filter((i) => i.mode !== 'audio').slice(0, 40);
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(light));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadAllAiAssets(): Promise<GeneratedAiAsset[]> {
  try {
    const db = await openAssetsDb();
    const items = await new Promise<GeneratedAiAsset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as GeneratedAiAsset[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // noop
    }
    return [];
  }
}

export async function saveAiAsset(asset: GeneratedAiAsset): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(asset);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const existing = await loadAllAiAssets();
    saveFallback([asset, ...existing.filter((x) => x.id !== asset.id)]);
  }
}

export async function deleteAiAssetById(id: string): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const existing = await loadAllAiAssets();
    saveFallback(existing.filter((x) => x.id !== id));
  }
}

export async function clearAllAiAssets(): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // noop
  }
  try {
    localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // noop
  }
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadDataUrlFile(filename: string, dataUrl: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
