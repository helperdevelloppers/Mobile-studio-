import type { RecordedAsset } from '../types/studio';

const DB_NAME = 'studio-mobile-media-v1';
const DB_VERSION = 1;
const STORE_NAME = 'assets';

interface StoredAssetRecord {
  id: string;
  kind: 'video' | 'image';
  filename: string;
  blob: Blob;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  mimeType: string;
  formatLabel: string;
  createdAtMs: number;
  thumbnailDataUrl: string | null;
  notes: string;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible dans ce navigateur.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erreur ouverture IndexedDB.'));
  });
}

export async function saveLocalAsset(asset: RecordedAsset): Promise<void> {
  if (!asset.blob) return;
  try {
    const db = await openMediaDb();
    const record: StoredAssetRecord = {
      id: asset.id,
      kind: asset.kind,
      filename: asset.filename,
      blob: asset.blob,
      sizeBytes: asset.sizeBytes,
      durationSec: asset.durationSec,
      width: asset.width,
      height: asset.height,
      fps: asset.fps,
      mimeType: asset.mimeType,
      formatLabel: asset.formatLabel,
      createdAtMs: asset.createdAt.getTime(),
      thumbnailDataUrl:
        asset.thumbnailUrl && asset.thumbnailUrl.startsWith('data:')
          ? asset.thumbnailUrl
          : null,
      notes: asset.notes ?? '',
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Erreur écriture IndexedDB.'));
    });
    db.close();
  } catch (err) {
    console.warn('Impossible de sauvegarder le média localement :', err);
  }
}

export async function updateLocalAssetMeta(
  id: string,
  patch: { notes?: string; filename?: string }
): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const rec = getReq.result as StoredAssetRecord | undefined;
        if (rec) {
          store.put({
            ...rec,
            ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
            ...(patch.filename !== undefined ? { filename: patch.filename } : {}),
          });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Erreur mise à jour IndexedDB.'));
    });
    db.close();
  } catch (err) {
    console.warn('Impossible de mettre à jour le média local :', err);
  }
}

export async function deleteLocalAsset(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Erreur suppression IndexedDB.'));
    });
    db.close();
  } catch (err) {
    console.warn('Impossible de supprimer le média local :', err);
  }
}

export async function loadAllLocalAssets(): Promise<RecordedAsset[]> {
  try {
    const db = await openMediaDb();
    const records = await new Promise<StoredAssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredAssetRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Erreur lecture IndexedDB.'));
    });
    db.close();
    return records
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((rec) => {
        const url = URL.createObjectURL(rec.blob);
        return {
          id: rec.id,
          kind: rec.kind,
          filename: rec.filename,
          url,
          blob: rec.blob,
          sizeBytes: rec.sizeBytes,
          durationSec: rec.durationSec,
          width: rec.width,
          height: rec.height,
          fps: rec.fps,
          mimeType: rec.mimeType,
          formatLabel: rec.formatLabel,
          createdAt: new Date(rec.createdAtMs),
          thumbnailUrl: rec.thumbnailDataUrl ?? (rec.kind === 'image' ? url : null),
          notes: rec.notes ?? '',
          storageState: 'local',
        };
      });
  } catch (err) {
    console.warn('Impossible de charger les médias locaux :', err);
    return [];
  }
}
