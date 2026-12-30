import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../firebase';
import type { AudioTrackSettings } from '../types/audio';
import { generateId, type SceneCollection } from '../types/scenes';
import type {
  BitratePreset,
  FrameRatePreset,
  RecordedAsset,
  ResolutionPreset,
  VideoOrientation,
} from '../types/studio';
import type { StreamConfig, StreamPlatformId, StreamTransportMode } from '../types/streaming';
import type { StudioMode, TransitionConfig } from '../types/transitions';

const FILE_BACKED_TYPES = new Set(['image', 'slideshow', 'video', 'audio']);
const SETTINGS_LOCAL_KEY = 'studio-mobile.settings.v1';
const CHANGELOG_LOCAL_KEY = 'studio-mobile.changelog.v1';

export interface PersistedStreamProfile {
  platform: StreamPlatformId;
  transport: StreamTransportMode;
  rtmpUrl: string;
  relayWsUrl: string;
  whipUrl: string;
  videoBitrateBps: number;
  audioBitrateBps: number;
}

export interface PersistedStudioSettings {
  activeCollectionId: string;
  studioMode: StudioMode;
  orientation: VideoOrientation;
  resolution: ResolutionPreset;
  fpsPreset: FrameRatePreset;
  bitrate: BitratePreset;
  showGuides: boolean;
  replayWindowSec: number;
  hotkeysEnabled: boolean;
  selectedAudioOutputId: string;
  masterMonitorEnabled: boolean;
  transitionConfig: TransitionConfig;
  audioTracksSettings: Record<string, AudioTrackSettings>;
  streamProfile: PersistedStreamProfile;
}

export type ChangeLogCategory =
  | 'scene'
  | 'layout'
  | 'settings'
  | 'audio'
  | 'recording'
  | 'stream';

export interface ChangeLogEntry {
  id: string;
  category: ChangeLogCategory;
  action: string;
  summary: string;
  createdAtMs: number;
}

export interface CloudSnapshot {
  collections: SceneCollection[];
  settings: PersistedStudioSettings | null;
  recordingsMeta: Omit<RecordedAsset, 'url' | 'blob' | 'thumbnailUrl'>[];
  changelog: ChangeLogEntry[];
}

function clampStr(value: string | undefined | null, maxLen: number): string {
  return String(value ?? '').slice(0, maxLen);
}

function sanitizeForFirestore<T>(value: T): T {
  // Recursively strip undefined values so Firestore accepts all nested objects/maps
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = sanitizeForFirestore(v);
    }
  }
  return out as T;
}

export function sanitizeStreamProfile(config: StreamConfig): PersistedStreamProfile {
  return {
    platform: config.platform,
    transport: config.transport,
    rtmpUrl: clampStr(config.rtmpUrl, 300),
    relayWsUrl: clampStr(config.relayWsUrl, 300),
    whipUrl: clampStr(config.whipUrl, 300),
    videoBitrateBps: Math.min(20_000_000, Math.max(250_000, Math.round(config.videoBitrateBps || 4_500_000))),
    audioBitrateBps: Math.min(512_000, Math.max(32_000, Math.round(config.audioBitrateBps || 128_000))),
  };
}

function sanitizeCollectionForPersistence(col: SceneCollection): SceneCollection {
  return sanitizeForFirestore({
    ...col,
    name: clampStr(col.name.trim() || 'Collection', 100),
    scenes: col.scenes.slice(0, 30).map((scene) => ({
      ...scene,
      sources: scene.sources.map((src) => {
        const { runtimeError: _err, runtimeStatus: _status, ...persisted } = src;
        void _err;
        void _status;
        return persisted;
      }),
    })),
  });
}

function restoreCollectionFlags(col: SceneCollection): SceneCollection {
  return {
    ...col,
    scenes: (col.scenes ?? []).map((scene) => ({
      ...scene,
      sources: (scene.sources ?? []).map((src) => {
        const vf = src.videoFilters
          ? {
              ...src.videoFilters,
              lut:
                src.videoFilters.lut?.preset === 'custom'
                  ? { ...src.videoFilters.lut, preset: 'cinema' as const, fileName: undefined }
                  : src.videoFilters.lut,
              mask:
                src.videoFilters.mask?.shape === 'custom'
                  ? { ...src.videoFilters.mask, shape: 'rounded' as const, fileName: undefined }
                  : src.videoFilters.mask,
            }
          : undefined;
        return {
          ...src,
          videoFilters: vf,
          runtimeError: null,
          runtimeStatus: null,
          needsRelink: FILE_BACKED_TYPES.has(src.type) && Boolean(src.fileName),
        };
      }),
    })),
  };
}

function normalizeReplayWindow(sec: number): number {
  if (sec === 15 || sec === 60) return sec;
  return 30;
}

// --- Local storage helpers (instant offline startup) ---
export function loadLocalStudioSettings(): Partial<PersistedStudioSettings> | null {
  try {
    const raw = localStorage.getItem(SETTINGS_LOCAL_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedStudioSettings>;
  } catch {
    return null;
  }
}

export function saveLocalStudioSettings(settings: PersistedStudioSettings): void {
  try {
    localStorage.setItem(SETTINGS_LOCAL_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalChangeLog(): ChangeLogEntry[] {
  try {
    const raw = localStorage.getItem(CHANGELOG_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChangeLogEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function saveLocalChangeLog(entries: ChangeLogEntry[]): void {
  try {
    localStorage.setItem(CHANGELOG_LOCAL_KEY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

function rethrowFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string
): never {
  if (isFirestoreOfflineError(error)) {
    throw new Error('CLIENT_OFFLINE: Cloud temporairement inaccessible.');
  }
  handleFirestoreError(error, operationType, path);
}

// --- Firestore operations ---
export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Utilisateur', 120);
    const photoURL = clampStr(user.photoURL || '', 512);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    rethrowFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudCollection(uid: string, col: SceneCollection): Promise<void> {
  const clean = sanitizeCollectionForPersistence(col);
  const path = `users/${uid}/collections/${clean.id}`;
  const ref = doc(db, 'users', uid, 'collections', clean.id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        id: clean.id,
        name: clean.name,
        activeSceneId: clean.activeSceneId,
        scenes: clean.scenes,
        updatedAtMs: Math.max(0, Math.round(clean.updatedAt || Date.now())),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clean.name,
        activeSceneId: clean.activeSceneId,
        scenes: clean.scenes,
        updatedAtMs: Math.max(0, Math.round(clean.updatedAt || Date.now())),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    rethrowFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudCollection(uid: string, collectionId: string): Promise<void> {
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'collections', collectionId));
  } catch (error) {
    rethrowFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudStudioSettings(
  uid: string,
  settings: PersistedStudioSettings
): Promise<void> {
  const path = `users/${uid}/settings/studio`;
  const ref = doc(db, 'users', uid, 'settings', 'studio');
  const payload = sanitizeForFirestore({
    activeCollectionId: clampStr(settings.activeCollectionId, 128),
    studioMode: settings.studioMode,
    orientation: settings.orientation,
    resolution: settings.resolution,
    fpsPreset: settings.fpsPreset,
    bitrate: Math.min(20_000_000, Math.max(500_000, Math.round(settings.bitrate))),
    showGuides: Boolean(settings.showGuides),
    replayWindowSec: normalizeReplayWindow(settings.replayWindowSec),
    hotkeysEnabled: Boolean(settings.hotkeysEnabled),
    selectedAudioOutputId: clampStr(settings.selectedAudioOutputId, 256),
    masterMonitorEnabled: Boolean(settings.masterMonitorEnabled),
    transitionConfig: settings.transitionConfig,
    audioTracksSettings: Object.fromEntries(
      Object.entries(settings.audioTracksSettings).slice(0, 40)
    ),
    streamProfile: settings.streamProfile,
  });

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    rethrowFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudRecordingMeta(
  uid: string,
  asset: RecordedAsset
): Promise<void> {
  const path = `users/${uid}/recordings/${asset.id}`;
  const ref = doc(db, 'users', uid, 'recordings', asset.id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        id: asset.id,
        kind: asset.kind,
        filename: clampStr(asset.filename || 'capture', 200),
        sizeBytes: Math.max(0, Math.round(asset.sizeBytes || 0)),
        durationSec: Math.max(0, Math.round((asset.durationSec || 0) * 100) / 100),
        width: Math.min(7680, Math.max(0, Math.round(asset.width || 0))),
        height: Math.min(4320, Math.max(0, Math.round(asset.height || 0))),
        fps: Math.min(240, Math.max(0, Math.round(asset.fps || 0))),
        mimeType: clampStr(asset.mimeType || 'application/octet-stream', 120),
        formatLabel: clampStr(asset.formatLabel || 'FICHIER', 60),
        notes: clampStr(asset.notes ?? '', 500),
        createdAtMs: Math.max(0, Math.round(asset.createdAt.getTime())),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        notes: clampStr(asset.notes ?? '', 500),
        filename: clampStr(asset.filename || 'capture', 200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    rethrowFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudRecordingMeta(
  uid: string,
  recordingId: string,
  patch: { notes: string; filename: string }
): Promise<void> {
  const path = `users/${uid}/recordings/${recordingId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'recordings', recordingId), {
      notes: clampStr(patch.notes, 500),
      filename: clampStr(patch.filename.trim() || 'capture', 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    rethrowFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudRecordingMeta(uid: string, recordingId: string): Promise<void> {
  const path = `users/${uid}/recordings/${recordingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'recordings', recordingId));
  } catch (error) {
    rethrowFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function appendCloudChangeLog(
  uid: string,
  entry: Omit<ChangeLogEntry, 'id' | 'createdAtMs'>
): Promise<ChangeLogEntry> {
  const id = generateId('log');
  const path = `users/${uid}/changelog/${id}`;
  const cleanSummary = clampStr(entry.summary.trim() || entry.action, 240);
  const cleanAction = clampStr(entry.action.trim() || 'update', 64);
  try {
    await setDoc(doc(db, 'users', uid, 'changelog', id), {
      ownerId: uid,
      id,
      category: entry.category,
      action: cleanAction,
      summary: cleanSummary,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    rethrowFirestoreError(error, OperationType.CREATE, path);
  }
  return {
    id,
    category: entry.category,
    action: cleanAction,
    summary: cleanSummary,
    createdAtMs: Date.now(),
  };
}

export async function deleteCloudChangeLogEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/changelog/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'changelog', entryId));
  } catch (error) {
    rethrowFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCloudSnapshot(uid: string): Promise<CloudSnapshot> {
  const colPath = `users/${uid}/collections`;
  const settingsPath = `users/${uid}/settings/studio`;
  const recPath = `users/${uid}/recordings`;
  const logPath = `users/${uid}/changelog`;

  let collections: SceneCollection[] = [];
  let settings: PersistedStudioSettings | null = null;
  let recordingsMeta: Omit<RecordedAsset, 'url' | 'blob' | 'thumbnailUrl'>[] = [];
  let changelog: ChangeLogEntry[] = [];

  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    collections = snap.docs
      .map((d) => {
        const data = d.data() as SceneCollection & { updatedAtMs?: number };
        return restoreCollectionFlags({
          id: data.id,
          name: data.name,
          activeSceneId: data.activeSceneId,
          scenes: data.scenes,
          updatedAt: Number(data.updatedAtMs ?? Date.now()),
        });
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    rethrowFirestoreError(error, OperationType.LIST, colPath);
  }

  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'studio'));
    if (snap.exists()) {
      const d = snap.data() as PersistedStudioSettings;
      settings = {
        activeCollectionId: d.activeCollectionId,
        studioMode: d.studioMode,
        orientation: d.orientation,
        resolution: d.resolution,
        fpsPreset: d.fpsPreset,
        bitrate: d.bitrate,
        showGuides: d.showGuides,
        replayWindowSec: normalizeReplayWindow(d.replayWindowSec),
        hotkeysEnabled: d.hotkeysEnabled,
        selectedAudioOutputId: d.selectedAudioOutputId ?? '',
        masterMonitorEnabled: Boolean(d.masterMonitorEnabled),
        transitionConfig: d.transitionConfig,
        audioTracksSettings: d.audioTracksSettings ?? {},
        streamProfile: d.streamProfile,
      };
    }
  } catch (error) {
    rethrowFirestoreError(error, OperationType.GET, settingsPath);
  }

  try {
    const q = query(
      collection(db, recPath),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    recordingsMeta = snap.docs
      .map((d) => {
        const data = d.data() as {
          id: string;
          kind: 'video' | 'image';
          filename: string;
          sizeBytes: number;
          durationSec: number;
          width: number;
          height: number;
          fps: number;
          mimeType: string;
          formatLabel: string;
          notes?: string;
          createdAtMs: number;
        };
        return {
          id: data.id,
          kind: data.kind,
          filename: data.filename,
          sizeBytes: data.sizeBytes,
          durationSec: data.durationSec,
          width: data.width,
          height: data.height,
          fps: data.fps,
          mimeType: data.mimeType,
          formatLabel: data.formatLabel,
          notes: data.notes ?? '',
          createdAt: new Date(Number(data.createdAtMs || Date.now())),
          storageState: 'cloud_only' as const,
        };
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  } catch (error) {
    rethrowFirestoreError(error, OperationType.LIST, recPath);
  }

  try {
    const q = query(
      collection(db, logPath),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    changelog = snap.docs
      .map((d) => {
        const data = d.data() as {
          id: string;
          category: ChangeLogCategory;
          action: string;
          summary: string;
          createdAt?: Timestamp;
        };
        return {
          id: data.id,
          category: data.category,
          action: data.action,
          summary: data.summary,
          createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    rethrowFirestoreError(error, OperationType.LIST, logPath);
  }

  return { collections, settings, recordingsMeta, changelog };
}

// --- Full JSON workspace backup (offline / export / import) ---
export interface WorkspaceBackupFile {
  version: 1;
  exportedAt: string;
  collections: SceneCollection[];
  settings: PersistedStudioSettings;
  changelog: ChangeLogEntry[];
}

export function buildWorkspaceBackupJson(
  collections: SceneCollection[],
  settings: PersistedStudioSettings,
  changelog: ChangeLogEntry[]
): string {
  const payload: WorkspaceBackupFile = {
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: collections.map(sanitizeCollectionForPersistence),
    settings,
    changelog: changelog.slice(0, 40),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackupJson(raw: string): WorkspaceBackupFile {
  const parsed = JSON.parse(raw) as Partial<WorkspaceBackupFile>;
  if (
    parsed.version !== 1 ||
    !Array.isArray(parsed.collections) ||
    parsed.collections.length === 0 ||
    !parsed.settings
  ) {
    throw new Error('Fichier de sauvegarde Studio Mobile invalide.');
  }
  return {
    version: 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    collections: parsed.collections.map(restoreCollectionFlags),
    settings: parsed.settings,
    changelog: Array.isArray(parsed.changelog) ? parsed.changelog.slice(0, 40) : [],
  };
}
