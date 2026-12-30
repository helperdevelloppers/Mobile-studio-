const DB_NAME = 'studio-mobile-output-v1';
const DB_VERSION = 1;
const STORE_NAME = 'handles';
const HANDLE_KEY = 'recording_dir';
const AUTO_SAVE_KEY = 'studio-mobile.autoSaveToDevice.v1';

type PermissionCapableDirectoryHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

export interface OutputFolderInfo {
  name: string;
  permission: PermissionState;
}

export interface SaveToDeviceResult {
  method: 'folder' | 'download';
  locationLabel: string;
}

export function isDirectoryPickerSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export function loadAutoSavePreference(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_SAVE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveAutoSavePreference(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_SAVE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erreur IndexedDB dossiers.'));
  });
}

async function storeDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erreur sauvegarde du dossier.'));
  });
  db.close();
}

async function readDirectoryHandle(): Promise<PermissionCapableDirectoryHandle | null> {
  try {
    const db = await openHandleDb();
    const handle = await new Promise<PermissionCapableDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as PermissionCapableDirectoryHandle) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

export async function clearOutputFolder(): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

export async function getSavedOutputFolder(): Promise<OutputFolderInfo | null> {
  if (!isDirectoryPickerSupported()) return null;
  const handle = await readDirectoryHandle();
  if (!handle) return null;
  let permission: PermissionState = 'granted';
  try {
    if (typeof handle.queryPermission === 'function') {
      permission = await handle.queryPermission({ mode: 'readwrite' });
    }
  } catch {
    permission = 'prompt';
  }
  return { name: handle.name, permission };
}

export async function pickOutputFolder(): Promise<OutputFolderInfo> {
  if (!isDirectoryPickerSupported()) {
    throw new Error(
      'Ce navigateur ne permet pas de choisir un dossier système directement. Les vidéos iront automatiquement dans votre dossier Téléchargements / Vidéos.'
    );
  }
  const picker = (
    window as unknown as {
      showDirectoryPicker: (options?: {
        id?: string;
        mode?: 'read' | 'readwrite';
        startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
      }) => Promise<PermissionCapableDirectoryHandle>;
    }
  ).showDirectoryPicker;

  const handle = await picker({
    id: 'studio-mobile-recordings',
    mode: 'readwrite',
    startIn: 'videos',
  });
  await storeDirectoryHandle(handle);
  return { name: handle.name, permission: 'granted' };
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function saveBlobToDevice(
  blob: Blob,
  filename: string
): Promise<SaveToDeviceResult> {
  if (isDirectoryPickerSupported()) {
    const handle = await readDirectoryHandle();
    if (handle) {
      try {
        let permission: PermissionState = 'granted';
        if (typeof handle.queryPermission === 'function') {
          permission = await handle.queryPermission({ mode: 'readwrite' });
        }
        if (permission !== 'granted' && typeof handle.requestPermission === 'function') {
          permission = await handle.requestPermission({ mode: 'readwrite' });
        }
        if (permission === 'granted') {
          const fileHandle = await handle.getFileHandle(filename, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(blob);
          await writable.close();
          return { method: 'folder', locationLabel: handle.name };
        }
      } catch (err) {
        console.warn('Écriture directe impossible, repli vers téléchargement navigateur :', err);
      }
    }
  }

  triggerBrowserDownload(blob, filename);
  return { method: 'download', locationLabel: 'Téléchargements / Vidéos' };
}
