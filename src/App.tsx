import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  Play,
  Settings,
  Upload,
} from 'lucide-react';
import { AudioCaptureEngine } from './engine/AudioCaptureEngine';
import {
  buildRecordingFilename,
  detectSupportedCodecs,
  formatDuration,
  getWebmFallbackCodec,
  probeVideoBlob,
} from './engine/codecSupport';
import {
  clearOutputFolder,
  getSavedOutputFolder,
  isDirectoryPickerSupported,
  loadAutoSavePreference,
  pickOutputFolder,
  saveAutoSavePreference,
  saveBlobToDevice,
  type OutputFolderInfo,
} from './engine/outputFolderService';
import { MediaSourceRegistry } from './engine/MediaSourceRegistry';
import { SceneCompositor } from './engine/SceneCompositor';
import { loadSceneCollections, saveSceneCollections } from './engine/sceneStorage';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  formatFirestoreUserError,
  isFirestoreOfflineError,
  reloadCurrentUser,
  resendVerificationEmail,
  signInWithGoogle,
  signOutAccount,
} from './firebase';
import {
  appendCloudChangeLog,
  buildWorkspaceBackupJson,
  deleteCloudChangeLogEntry,
  deleteCloudCollection,
  deleteCloudRecordingMeta,
  ensureUserProfile,
  loadCloudSnapshot,
  loadLocalChangeLog,
  loadLocalStudioSettings,
  parseWorkspaceBackupJson,
  sanitizeStreamProfile,
  saveCloudCollection,
  saveCloudRecordingMeta,
  saveCloudStudioSettings,
  saveLocalChangeLog,
  saveLocalStudioSettings,
  updateCloudRecordingMeta,
  type ChangeLogCategory,
  type ChangeLogEntry,
  type PersistedStudioSettings,
} from './engine/cloudDataService';
import {
  deleteLocalAsset,
  loadAllLocalAssets,
  saveLocalAsset,
  updateLocalAssetMeta,
} from './engine/localMediaDb';
import { AddSourceModal } from './components/AddSourceModal';
import { AndroidProjectView } from './components/AndroidProjectView';
import { AudioMixerView } from './components/AudioMixerView';
import { AuthOnboardingScreen } from './components/AuthOnboardingScreen';
import { CloudDataModal, type CloudSyncState } from './components/CloudDataModal';
import { HeaderMenu } from './components/HeaderMenu';
import { HotkeysModal } from './components/HotkeysModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MulticamWifiView } from './components/MulticamWifiView';
import { PluginsView } from './components/PluginsView';
import { RecordingsView } from './components/RecordingsView';
import { RemoteCameraView } from './components/RemoteCameraView';
import { StatsDock } from './components/StatsDock';
import { StreamingView } from './components/StreamingView';
import { StudioTutorialOverlay } from './components/StudioTutorialOverlay';
import { StudioWorkspace, type InspectorTab } from './components/StudioWorkspace';
import { PluginManager } from './core/PluginManager';
import type { CameraControlHardwareInfo, PluginHostBridge } from './core/types';
import { BUILTIN_PLUGINS } from './plugins';
import { MulticamDirectorClient } from './engine/MulticamSignaling';
import {
  generateRoomCode,
  normalizeRoomCode,
  type RemoteCameraCommand,
  type RemoteCameraLive,
} from './types/multicam';
import {
  ReplayBufferEngine,
  type ReplayBufferStatus,
} from './engine/ReplayBufferEngine';
import { StreamEngine } from './engine/StreamEngine';
import {
  createDefaultTrackSettings,
  type AudioFilterChain,
  type AudioTrackSettings,
  type MixerTrackInfo,
} from './types/audio';
import {
  createDefaultCollection,
  createSource,
  generateId,
  type SceneCollection,
  type SceneItem,
  type SourceTransform,
  type SourceType,
  type StudioSource,
} from './types/scenes';
import { getOutputDimensions } from './types/studio';
import type {
  AppTab,
  AudioMetrics,
  BitratePreset,
  FrameRatePreset,
  RecordedAsset,
  ResolutionPreset,
  StudioDeviceList,
  VideoOrientation,
} from './types/studio';
import {
  INITIAL_STREAM_CONFIG,
  INITIAL_STREAM_STATE,
  STREAM_PLATFORM_PRESETS,
  type StreamConfig,
  type StreamRuntimeState,
} from './types/streaming';
import { getVideoFilters } from './types/videoFilters';
import {
  DEFAULT_TRANSITION_CONFIG,
  type StudioMode,
  type TransitionConfig,
} from './types/transitions';

const EMPTY_AUDIO_METRICS: AudioMetrics = {
  rmsDb: -60,
  peakDb: -60,
  peakHoldDb: -60,
  clipping: false,
  levelNormalized: 0,
  peakNormalized: 0,
  peakHoldNormalized: 0,
};

function formatMediaError(err: unknown, fallback: string): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Permission refusée par le navigateur ou l’utilisateur.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'Périphérique introuvable. Branchez-le puis réessayez.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Périphérique déjà utilisé par une autre application.';
    }
    if (err.name === 'OverconstrainedError') {
      return 'Les paramètres demandés ne sont pas supportés par cette caméra.';
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const PREVIEW_STAGING_ID = '__preview_staging__';

function cloneSceneForStaging(scene: SceneItem): SceneItem {
  return {
    id: PREVIEW_STAGING_ID,
    name: scene.name,
    sources: scene.sources.map((src) => ({
      ...src,
      transform: { ...src.transform },
      videoFilters: src.videoFilters
        ? (JSON.parse(JSON.stringify(src.videoFilters)) as typeof src.videoFilters)
        : undefined,
    })),
  };
}

function readInitialRemoteCamRoom(): string | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('cam');
    if (!raw) return null;
    const normalized = normalizeRoomCode(raw);
    return normalized.length >= 3 ? normalized : null;
  } catch {
    return null;
  }
}

function loadOrCreateMulticamRoomId(): string {
  try {
    const existing = window.localStorage.getItem('studio-mobile.multicam-room');
    if (existing) {
      const clean = normalizeRoomCode(existing);
      if (clean.length >= 3) return clean;
    }
    const created = generateRoomCode();
    window.localStorage.setItem('studio-mobile.multicam-room', created);
    return created;
  } catch {
    return generateRoomCode();
  }
}

export default function App() {
  const [remoteCamRoomId, setRemoteCamRoomId] = useState<string | null>(readInitialRemoteCamRoom);

  if (remoteCamRoomId) {
    return (
      <RemoteCameraView
        roomId={remoteCamRoomId}
        onExit={() => {
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('cam');
            window.history.replaceState({}, '', url.toString());
          } catch {
            // Ignore history restriction
          }
          setRemoteCamRoomId(null);
        }}
      />
    );
  }

  return <StudioMainApp />;
}

function StudioMainApp() {
  const initialLocalSettingsRef = useRef<Partial<PersistedStudioSettings> | null>(null);
  if (initialLocalSettingsRef.current === null) {
    initialLocalSettingsRef.current = loadLocalStudioSettings();
  }
  const initSettings = initialLocalSettingsRef.current;

  const initialCollectionsRef = useRef<SceneCollection[] | null>(null);
  if (initialCollectionsRef.current === null) {
    initialCollectionsRef.current = loadSceneCollections();
  }
  const initCols = initialCollectionsRef.current;
  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [collections, setCollections] = useState<SceneCollection[]>(initCols);
  const [activeCollectionId, setActiveCollectionId] = useState<string>(() => {
    const preferred = initSettings?.activeCollectionId;
    return initCols.some((c) => c.id === preferred) ? (preferred as string) : initCols[0].id;
  });
  const [studioMode, setStudioMode] = useState<StudioMode>(
    () => initSettings?.studioMode ?? 'studio'
  );
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('sources');
  const [batteryInfo, setBatteryInfo] = useState<{ level: number; charging: boolean } | null>(null);
  const [streamConfig, setStreamConfig] = useState<StreamConfig>(() => ({
    ...INITIAL_STREAM_CONFIG,
    ...(initSettings?.streamProfile ?? {}),
  }));
  const [streamState, setStreamState] = useState<StreamRuntimeState>(INITIAL_STREAM_STATE);
  const [previewSceneId, setPreviewSceneId] = useState<string>(
    () => initCols[0].scenes[1]?.id ?? initCols[0].activeSceneId
  );
  const [previewDraft, setPreviewDraft] = useState<SceneItem | null>(() => {
    const initialPvw =
      initCols[0].scenes.find((s) => s.id === (initCols[0].scenes[1]?.id ?? initCols[0].activeSceneId)) ??
      initCols[0].scenes[0];
    return initialPvw ? cloneSceneForStaging(initialPvw) : null;
  });
  const [previewDirty, setPreviewDirty] = useState(false);
  const [transitionConfig, setTransitionConfig] = useState<TransitionConfig>(() => ({
    ...DEFAULT_TRANSITION_CONFIG,
    ...(initSettings?.transitionConfig ?? {}),
  }));
  const [hasCustomStinger, setHasCustomStinger] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [addSourceOpen, setAddSourceOpen] = useState(false);

  const [showTestCard, setShowTestCard] = useState(false);
  const [showGuides, setShowGuides] = useState(() => initSettings?.showGuides ?? false);
  const [orientation, setOrientation] = useState<VideoOrientation>(
    () => initSettings?.orientation ?? 'landscape'
  );
  const [resolution, setResolution] = useState<ResolutionPreset>(
    () => initSettings?.resolution ?? '720p'
  );
  const [fpsPreset, setFpsPreset] = useState<FrameRatePreset>(
    () => initSettings?.fpsPreset ?? 30
  );
  const [measuredFps, setMeasuredFps] = useState(0);
  const [bitrate, setBitrate] = useState<BitratePreset>(
    () => initSettings?.bitrate ?? 4500000
  );

  const supportedCodecs = useMemo(() => detectSupportedCodecs(), []);
  const [selectedMimeType, setSelectedMimeType] = useState<string>(
    () => supportedCodecs[0]?.mimeType ?? ''
  );

  const [devices, setDevices] = useState<StudioDeviceList>({
    videoInputs: [],
    audioInputs: [],
    audioOutputs: [],
  });
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
  const [selectedAudioOutputId, setSelectedAudioOutputId] = useState(
    () => initSettings?.selectedAudioOutputId ?? ''
  );
  const [masterMonitorEnabled, setMasterMonitorEnabled] = useState(
    () => initSettings?.masterMonitorEnabled ?? false
  );
  const [audioOutputError, setAudioOutputError] = useState<string | null>(null);
  const audioRoutingCaps = useMemo(() => AudioCaptureEngine.isOutputRoutingSupported(), []);
  const [micActive, setMicActive] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioGain, setAudioGain] = useState(1.0);
  const [testToneEnabled, setTestToneEnabled] = useState(false);
  const [audioMetrics, setAudioMetrics] = useState<AudioMetrics>(EMPTY_AUDIO_METRICS);
  const [trackMetricsMap, setTrackMetricsMap] = useState<
    Record<string, { metrics: AudioMetrics; gateClosed: boolean }>
  >({});
  const [audioTracksSettings, setAudioTracksSettings] = useState<
    Record<string, AudioTrackSettings>
  >(() =>
    initSettings?.audioTracksSettings && Object.keys(initSettings.audioTracksSettings).length > 0
      ? initSettings.audioTracksSettings
      : { mic: createDefaultTrackSettings('mic', 'Microphone') }
  );
  const [audioSampleRate, setAudioSampleRate] = useState<number | null>(null);
  const [glRendererName, setGlRendererName] = useState('WebGL 1.0');

  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBytes, setRecordedBytes] = useState(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [snapshotFeedback, setSnapshotFeedback] = useState<string | null>(null);
  const [screenCaptureNotice, setScreenCaptureNotice] = useState<string | null>(null);
  const [recordedAssets, setRecordedAssets] = useState<RecordedAsset[]>([]);

  // OBS Extra Tools: Replay Buffer, Stats Dock, Hotkeys
  const [replayWindowSec, setReplayWindowSec] = useState(
    () => initSettings?.replayWindowSec ?? 30
  );
  const [replayStatus, setReplayStatus] = useState<ReplayBufferStatus>({
    active: false,
    windowSec: initSettings?.replayWindowSec ?? 30,
    bufferedSec: 0,
    bufferedBytes: 0,
    error: null,
  });
  const [statsOpen, setStatsOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [hotkeysEnabled, setHotkeysEnabled] = useState(
    () => initSettings?.hotkeysEnabled ?? true
  );

  // Multicaméra Wi-Fi (WebRTC + QR code pairing)
  const [multicamRoomId, setMulticamRoomId] = useState<string>(loadOrCreateMulticamRoomId);
  const [multicamSignalConnected, setMulticamSignalConnected] = useState(false);
  const [multicamSignalError, setMulticamSignalError] = useState<string | null>(null);
  const [remoteCameras, setRemoteCameras] = useState<RemoteCameraLive[]>([]);
  const multicamDirectorRef = useRef<MulticamDirectorClient | null>(null);
  const wifiVideoElsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const wifiAudioTracksRef = useRef<Map<string, string>>(new Map());

  // Cloud & Local Data Persistence State
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authGateBypassed, setAuthGateBypassed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('studio-mobile-auth-gate-v1') === 'local';
    } catch {
      return false;
    }
  });
  const [authScreenForced, setAuthScreenForced] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>('local');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);
  const [changelog, setChangelog] = useState<ChangeLogEntry[]>(() => loadLocalChangeLog());
  const cloudHydratedUidRef = useRef<string | null>(null);
  const lastSavedSettingsHashRef = useRef<string>('');
  const lastSavedCollectionsHashRef = useRef<Record<string, string>>({});

  // Device Output Folder (OBS-style direct save to Videos / custom directory)
  const folderPickerSupported = useMemo(() => isDirectoryPickerSupported(), []);
  const [autoSaveToDevice, setAutoSaveToDevice] = useState<boolean>(() =>
    loadAutoSavePreference()
  );
  const autoSaveToDeviceRef = useRef(autoSaveToDevice);
  useEffect(() => {
    autoSaveToDeviceRef.current = autoSaveToDevice;
  }, [autoSaveToDevice]);
  const [outputFolder, setOutputFolder] = useState<OutputFolderInfo | null>(null);
  const [folderFeedback, setFolderFeedback] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getSavedOutputFolder().then((info) => {
      if (active && info) setOutputFolder(info);
    });
    return () => {
      active = false;
    };
  }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const registryRef = useRef<MediaSourceRegistry>(new MediaSourceRegistry());
  const compositorRef = useRef<SceneCompositor | null>(null);
  const audioEngineRef = useRef<AudioCaptureEngine | null>(null);
  const streamEngineRef = useRef<StreamEngine>(new StreamEngine());
  const replayEngineRef = useRef<ReplayBufferEngine>(new ReplayBufferEngine());
  const streamVideoTrackStreamRef = useRef<MediaStream | null>(null);
  const streamCaptureReleaseRef = useRef<(() => void) | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartTimeRef = useRef(0);
  const recordPausedAtRef = useRef<number | null>(null);
  const recordPausedTotalMsRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);
  const recordThumbnailRef = useRef<string | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const assetsRef = useRef<RecordedAsset[]>([]);
  const audioTracksSettingsRef = useRef(audioTracksSettings);
  useEffect(() => {
    audioTracksSettingsRef.current = audioTracksSettings;
  }, [audioTracksSettings]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener: (event: string, listener: () => void) => void;
        removeEventListener: (event: string, listener: () => void) => void;
      }>;
    };
    if (typeof nav.getBattery !== 'function') return;
    let active = true;
    let batteryRef: {
      level: number;
      charging: boolean;
      addEventListener: (event: string, listener: () => void) => void;
      removeEventListener: (event: string, listener: () => void) => void;
    } | null = null;
    const sync = () => {
      if (!active || !batteryRef) return;
      setBatteryInfo({
        level: Math.round(batteryRef.level * 100),
        charging: batteryRef.charging,
      });
    };
    nav
      .getBattery()
      .then((bat) => {
        if (!active) return;
        batteryRef = bat;
        sync();
        bat.addEventListener('levelchange', sync);
        bat.addEventListener('chargingchange', sync);
      })
      .catch(() => {
        // Battery API unavailable or restricted
      });
    return () => {
      active = false;
      if (batteryRef) {
        batteryRef.removeEventListener('levelchange', sync);
        batteryRef.removeEventListener('chargingchange', sync);
      }
    };
  }, []);

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === activeCollectionId) ?? collections[0],
    [collections, activeCollectionId]
  );

  const programScene = useMemo(
    () =>
      activeCollection.scenes.find((s) => s.id === activeCollection.activeSceneId) ??
      activeCollection.scenes[0],
    [activeCollection]
  );

  const basePreviewScene = useMemo(
    () =>
      activeCollection.scenes.find((s) => s.id === previewSceneId) ??
      activeCollection.scenes.find((s) => s.id !== programScene.id) ??
      programScene,
    [activeCollection.scenes, previewSceneId, programScene]
  );

  // In Studio Mode, Preview is an isolated staged working copy so edits NEVER leak onto Program until Cut/Transition
  const previewScene =
    studioMode === 'studio' && previewDraft ? previewDraft : basePreviewScene;

  const activeScene = studioMode === 'studio' ? previewScene : programScene;
  const canTransition =
    studioMode === 'studio' && (previewDirty || basePreviewScene.id !== programScene.id);

  const previewDraftRef = useRef(previewDraft);
  const previewSceneIdRef = useRef(basePreviewScene.id);
  const collectionsRef = useRef(collections);
  const activeCollectionIdRef = useRef(activeCollectionId);
  const swapPreviewRef = useRef(transitionConfig.swapPreviewAfterTransition);
  useEffect(() => {
    previewDraftRef.current = previewDraft;
  }, [previewDraft]);
  useEffect(() => {
    previewSceneIdRef.current = basePreviewScene.id;
  }, [basePreviewScene.id]);
  useEffect(() => {
    collectionsRef.current = collections;
  }, [collections]);
  useEffect(() => {
    activeCollectionIdRef.current = activeCollectionId;
  }, [activeCollectionId]);
  useEffect(() => {
    swapPreviewRef.current = transitionConfig.swapPreviewAfterTransition;
  }, [transitionConfig.swapPreviewAfterTransition]);

  // Keep clean (un-edited) staging draft synchronized with basePreviewScene
  useEffect(() => {
    if (studioMode !== 'studio') return;
    if (previewDirty) return;
    setPreviewDraft(cloneSceneForStaging(basePreviewScene));
  }, [studioMode, basePreviewScene, previewDirty]);

  const { width: outputWidth, height: outputHeight } = useMemo(
    () => getOutputDimensions(resolution, orientation),
    [resolution, orientation]
  );

  // Build persisted studio settings payload (NEVER includes streamKey or whipToken)
  const persistedSettings = useMemo<PersistedStudioSettings>(
    () => ({
      activeCollectionId,
      studioMode,
      orientation,
      resolution,
      fpsPreset,
      bitrate,
      showGuides,
      replayWindowSec,
      hotkeysEnabled,
      selectedAudioOutputId,
      masterMonitorEnabled,
      transitionConfig,
      audioTracksSettings,
      streamProfile: sanitizeStreamProfile(streamConfig),
    }),
    [
      activeCollectionId,
      studioMode,
      orientation,
      resolution,
      fpsPreset,
      bitrate,
      showGuides,
      replayWindowSec,
      hotkeysEnabled,
      selectedAudioOutputId,
      masterMonitorEnabled,
      transitionConfig,
      audioTracksSettings,
      streamConfig,
    ]
  );
  const persistedSettingsRef = useRef(persistedSettings);
  useEffect(() => {
    persistedSettingsRef.current = persistedSettings;
  }, [persistedSettings]);

  const recordChange = useCallback(
    (category: ChangeLogCategory, action: string, summary: string) => {
      const localEntry: ChangeLogEntry = {
        id: generateId('log'),
        category,
        action,
        summary,
        createdAtMs: Date.now(),
      };
      setChangelog((prev) => {
        const next = [localEntry, ...prev].slice(0, 40);
        saveLocalChangeLog(next);
        return next;
      });
      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        void appendCloudChangeLog(firebaseUser.uid, { category, action, summary }).catch(() => {
          // Non-blocking audit log error
        });
      }
    },
    [firebaseUser]
  );

  const mergeCloudRecordings = useCallback(
    (
      localList: RecordedAsset[],
      cloudMeta: Omit<RecordedAsset, 'url' | 'blob' | 'thumbnailUrl'>[]
    ): RecordedAsset[] => {
      const cloudMap = new Map(cloudMeta.map((m) => [m.id, m]));
      const merged: RecordedAsset[] = localList.map((asset) => {
        const match = cloudMap.get(asset.id);
        if (!match) return asset;
        cloudMap.delete(asset.id);
        return {
          ...asset,
          notes: asset.notes || match.notes || '',
          storageState: 'synced',
        };
      });
      cloudMap.forEach((meta) => {
        merged.push({
          ...meta,
          url: '',
          blob: null,
          thumbnailUrl: null,
          storageState: 'cloud_only',
        });
      });
      return merged.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    []
  );

  const applyCloudSnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof loadCloudSnapshot>>) => {
      if (snapshot.collections.length > 0) {
        setCollections(snapshot.collections);
        const hashes: Record<string, string> = {};
        snapshot.collections.forEach((c) => {
          hashes[c.id] = JSON.stringify(c);
        });
        lastSavedCollectionsHashRef.current = hashes;
        const targetColId =
          snapshot.settings?.activeCollectionId &&
          snapshot.collections.some((c) => c.id === snapshot.settings?.activeCollectionId)
            ? snapshot.settings.activeCollectionId
            : snapshot.collections[0].id;
        setActiveCollectionId(targetColId);
        const col = snapshot.collections.find((c) => c.id === targetColId) ?? snapshot.collections[0];
        setPreviewSceneId(col.scenes[1]?.id ?? col.activeSceneId);
        setPreviewDraft(null);
        setPreviewDirty(false);
      }

      if (snapshot.settings) {
        const s = snapshot.settings;
        setStudioMode(s.studioMode);
        setOrientation(s.orientation);
        setResolution(s.resolution);
        setFpsPreset(s.fpsPreset);
        setBitrate(s.bitrate);
        setShowGuides(s.showGuides);
        setReplayWindowSec(s.replayWindowSec);
        setHotkeysEnabled(s.hotkeysEnabled);
        setSelectedAudioOutputId(s.selectedAudioOutputId ?? '');
        setMasterMonitorEnabled(Boolean(s.masterMonitorEnabled));
        if (s.transitionConfig) {
          setTransitionConfig((prev) => ({ ...prev, ...s.transitionConfig }));
        }
        if (s.audioTracksSettings && Object.keys(s.audioTracksSettings).length > 0) {
          setAudioTracksSettings(s.audioTracksSettings);
        }
        if (s.streamProfile) {
          setStreamConfig((prev) => ({ ...prev, ...s.streamProfile }));
        }
        lastSavedSettingsHashRef.current = JSON.stringify(s);
      }

      setRecordedAssets((prev) => {
        const localOnly = prev.filter((a) => Boolean(a.blob) || Boolean(a.url));
        return mergeCloudRecordings(localOnly, snapshot.recordingsMeta);
      });

      if (snapshot.changelog.length > 0) {
        setChangelog(snapshot.changelog);
        saveLocalChangeLog(snapshot.changelog);
      }
    },
    [mergeCloudRecordings]
  );

  // Hydrate local recordings from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadAllLocalAssets().then((localAssets) => {
      if (!active || localAssets.length === 0) return;
      setRecordedAssets((prev) => {
        const existingIds = new Set(prev.map((a) => a.id));
        const additions = localAssets.filter((a) => !existingIds.has(a.id));
        const cloudOnly = prev.filter((a) => !a.url && !a.blob);
        const byId = new Map(cloudOnly.map((c) => [c.id, c]));
        const hydrated = additions.map((a) => {
          const match = byId.get(a.id);
          if (match) {
            return {
              ...a,
              notes: a.notes || match.notes || '',
              storageState: 'synced' as const,
            };
          }
          return a;
        });
        const remainingCloud = cloudOnly.filter((c) => !additions.some((a) => a.id === c.id));
        const existingLocal = prev.filter((a) => Boolean(a.url));
        return [...existingLocal, ...hydrated, ...remainingCloud].sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
        );
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist collections & settings to localStorage immediately
  useEffect(() => {
    saveSceneCollections(collections);
  }, [collections]);

  useEffect(() => {
    saveLocalStudioSettings(persistedSettings);
  }, [persistedSettings]);

  useEffect(() => {
    saveLocalChangeLog(changelog);
  }, [changelog]);

  useEffect(() => {
    assetsRef.current = recordedAssets;
  }, [recordedAssets]);

  const hydrateUserCloud = useCallback(
    async (user: User) => {
      if (cloudHydratedUidRef.current === user.uid) return;
      setCloudSyncState('syncing');
      setCloudSyncError(null);
      try {
        await ensureUserProfile(user);
        const snap = await loadCloudSnapshot(user.uid);
        cloudHydratedUidRef.current = user.uid;
        if (snap.collections.length === 0 && !snap.settings) {
          // First-time sign-in: upload current local workspace once
          for (const col of collectionsRef.current) {
            await saveCloudCollection(user.uid, col);
            lastSavedCollectionsHashRef.current[col.id] = JSON.stringify(col);
          }
          await saveCloudStudioSettings(user.uid, persistedSettingsRef.current);
          lastSavedSettingsHashRef.current = JSON.stringify(persistedSettingsRef.current);
        } else {
          applyCloudSnapshot(snap);
        }
        setLastSyncedAtMs(Date.now());
        setCloudSyncState('synced');
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          setCloudSyncState('local');
          setCloudSyncError(formatFirestoreUserError(err));
          return;
        }
        setCloudSyncState('error');
        setCloudSyncError(formatFirestoreUserError(err));
      }
    },
    [applyCloudSnapshot]
  );

  // Automatically retry cloud hydration when browser regains connectivity
  useEffect(() => {
    if (!authReady || !firebaseUser?.emailVerified) return;
    const onOnline = () => {
      if (cloudHydratedUidRef.current !== firebaseUser.uid) {
        void hydrateUserCloud(firebaseUser);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [authReady, firebaseUser, hydrateUserCloud]);

  // Listen to Firebase Auth state & auto-hydrate cloud data
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        cloudHydratedUidRef.current = null;
        setCloudSyncState('local');
        setCloudSyncError(null);
        return;
      }
      setAuthScreenForced(false);
      if (!user.emailVerified) {
        setCloudSyncState('local');
        setCloudSyncError(
          'Vérifiez votre adresse e-mail pour activer la synchronisation cloud.'
        );
        return;
      }
      await hydrateUserCloud(user);
    });
    return unsub;
  }, [hydrateUserCloud]);

  const showAuthScreen = authReady && ((!firebaseUser && !authGateBypassed) || authScreenForced);

  // Auto-open tutorial once per new signed-in user or local guest session
  useEffect(() => {
    if (!authReady || showAuthScreen) return;
    const key = `studio-mobile-tutorial-done-v1:${firebaseUser?.uid ?? 'guest'}`;
    try {
      if (window.localStorage.getItem(key) !== 'done') {
        setTutorialOpen(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [authReady, showAuthScreen, firebaseUser?.uid]);

  // Debounced Firestore sync for scene collections (avoids writes on every drag/keystroke)
  useEffect(() => {
    if (!authReady || !firebaseUser?.emailVerified) return;
    if (cloudHydratedUidRef.current !== firebaseUser.uid) return;
    const timer = window.setTimeout(() => {
      const changed = collections.filter((col) => {
        const hash = JSON.stringify(col);
        return lastSavedCollectionsHashRef.current[col.id] !== hash;
      });
      if (changed.length === 0) return;
      setCloudSyncState('syncing');
      void Promise.all(
        changed.map(async (col) => {
          await saveCloudCollection(firebaseUser.uid, col);
          lastSavedCollectionsHashRef.current[col.id] = JSON.stringify(col);
        })
      )
        .then(() => {
          setLastSyncedAtMs(Date.now());
          setCloudSyncState('synced');
          setCloudSyncError(null);
        })
        .catch((err) => {
          setCloudSyncState(isFirestoreOfflineError(err) ? 'local' : 'error');
          setCloudSyncError(formatFirestoreUserError(err));
        });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [collections, authReady, firebaseUser]);

  // Debounced Firestore sync for studio settings, layout, transitions, audio & stream profile
  useEffect(() => {
    if (!authReady || !firebaseUser?.emailVerified) return;
    if (cloudHydratedUidRef.current !== firebaseUser.uid) return;
    const hash = JSON.stringify(persistedSettings);
    if (hash === lastSavedSettingsHashRef.current) return;
    const timer = window.setTimeout(() => {
      setCloudSyncState('syncing');
      void saveCloudStudioSettings(firebaseUser.uid, persistedSettings)
        .then(() => {
          lastSavedSettingsHashRef.current = hash;
          setLastSyncedAtMs(Date.now());
          setCloudSyncState('synced');
          setCloudSyncError(null);
        })
        .catch((err) => {
          setCloudSyncState(isFirestoreOfflineError(err) ? 'local' : 'error');
          setCloudSyncError(formatFirestoreUserError(err));
        });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [persistedSettings, authReady, firebaseUser]);

  const audioActive = micActive || testToneEnabled || (audioEngineRef.current?.getAuxCount() ?? 0) > 0;

  const ensureAudioEngine = useCallback(() => {
    if (!audioEngineRef.current) {
      audioEngineRef.current = new AudioCaptureEngine();
      setAudioSampleRate(audioEngineRef.current.getSampleRate());
    }
    return audioEngineRef.current;
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        videoInputs: list.filter((d) => d.kind === 'videoinput'),
        audioInputs: list.filter((d) => d.kind === 'audioinput'),
        audioOutputs: list.filter(
          (d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications'
        ),
      });
    } catch {
      // Ignore enumeration errors
    }
  }, []);

  // Refresh device lists automatically when a wired headset or Bluetooth audio device connects/disconnects
  useEffect(() => {
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onChange = () => void refreshDevices();
    md.addEventListener('devicechange', onChange);
    return () => {
      md.removeEventListener('devicechange', onChange);
    };
  }, [refreshDevices]);

  // Initialize WebGL SceneCompositor once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      const compositor = new SceneCompositor(
        canvas,
        registryRef.current,
        {
          scenes: activeCollection.scenes,
          programSceneId: programScene.id,
          previewSceneId: previewScene.id,
          showTestCard: false,
          studioMode: 'simple',
        },
        {
          onFpsUpdate: (fps) => setMeasuredFps(fps),
          onContextLost: () => {
            setRecordingError('Le contexte WebGL a été interrompu par le navigateur.');
          },
          onTransitionComplete: (toSceneId, fromSceneId) => {
            if (toSceneId === PREVIEW_STAGING_ID && previewDraftRef.current) {
              const draft = previewDraftRef.current;
              const targetId = previewSceneIdRef.current;
              const colId = activeCollectionIdRef.current;
              const prevCols = collectionsRef.current;

              // Commit staged Preview edits into the target scene and make it live Program
              const nextCols = prevCols.map((col) => {
                if (col.id !== colId) return col;
                return {
                  ...col,
                  activeSceneId: targetId,
                  updatedAt: Date.now(),
                  scenes: col.scenes.map((scn) =>
                    scn.id === targetId
                      ? {
                          ...scn,
                          sources: draft.sources.map((src) => ({
                            ...src,
                            transform: { ...src.transform },
                            videoFilters: src.videoFilters
                              ? (JSON.parse(JSON.stringify(src.videoFilters)) as typeof src.videoFilters)
                              : undefined,
                          })),
                        }
                      : scn
                  ),
                };
              });

              // Sync committed audio volume/mute settings to live AudioCaptureEngine
              for (const src of draft.sources) {
                if (src.volume !== undefined || src.muted !== undefined) {
                  audioEngineRef.current?.updateAuxGain(
                    src.id,
                    src.volume ?? 1,
                    src.muted ?? false
                  );
                }
              }

              // Dispose source runtimes that were deleted in Preview and are no longer referenced in ANY scene
              const liveSourceIds = new Set<string>();
              nextCols.forEach((col) =>
                col.scenes.forEach((scn) =>
                  scn.sources.forEach((src) => liveSourceIds.add(src.id))
                )
              );
              const oldCol = prevCols.find((c) => c.id === colId);
              oldCol?.scenes
                .find((s) => s.id === targetId)
                ?.sources.forEach((src) => {
                  if (!liveSourceIds.has(src.id)) {
                    registryRef.current.disposeSource(src.id);
                    audioEngineRef.current?.detachAux(src.id);
                    compositorRef.current?.clearSourceLut(src.id);
                    compositorRef.current?.clearSourceMask(src.id);
                    compositorRef.current?.clearSourceDelayBuffer(src.id);
                  }
                });

              setCollections(nextCols);

              // Load next Preview scene (classic OBS swap when transitioning between two different scenes)
              const updatedCol = nextCols.find((c) => c.id === colId);
              const nextPreviewId =
                targetId !== fromSceneId && swapPreviewRef.current ? fromSceneId : targetId;
              const nextPreviewScene = updatedCol?.scenes.find((s) => s.id === nextPreviewId);
              setPreviewSceneId(nextPreviewId);
              setPreviewDirty(false);
              setPreviewDraft(nextPreviewScene ? cloneSceneForStaging(nextPreviewScene) : null);
              return;
            }

            setCollections((prev) =>
              prev.map((col) =>
                col.scenes.some((s) => s.id === toSceneId)
                  ? { ...col, activeSceneId: toSceneId, updatedAt: Date.now() }
                  : col
              )
            );
            if (swapPreviewRef.current) {
              setPreviewSceneId(fromSceneId);
              setPreviewDirty(false);
            }
          },
        }
      );
      compositor.resize(outputWidth, outputHeight);
      compositor.setTargetFps(fpsPreset);
      compositor.start();
      compositorRef.current = compositor;
      setGlRendererName(compositor.getRendererInfo());
    } catch (err) {
      setRecordingError(
        err instanceof Error ? err.message : 'Impossible d’initialiser le moteur WebGL.'
      );
    }

    void refreshDevices();

    return () => {
      if (meterRafRef.current !== null) cancelAnimationFrame(meterRafRef.current);
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      replayEngineRef.current.stop();
      void streamEngineRef.current.stop(true);
      streamVideoTrackStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      registryRef.current.disposeAll();
      wifiVideoElsRef.current.forEach((el) => {
        el.pause();
        el.srcObject = null;
      });
      wifiVideoElsRef.current.clear();
      wifiAudioTracksRef.current.clear();
      compositorRef.current?.dispose();
      compositorRef.current = null;
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
      assetsRef.current.forEach((asset) => {
        if (asset.url) URL.revokeObjectURL(asset.url);
      });
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync SceneCompositor whenever scenes, active scene, mode, dimensions, or FPS change
  useEffect(() => {
    const compositor = compositorRef.current;
    if (!compositor) return;
    compositor.resize(outputWidth, outputHeight);
    compositor.setTargetFps(fpsPreset);
    const hasStaging = studioMode === 'studio' && previewDraft !== null;
    compositor.updateState({
      scenes: hasStaging
        ? [...activeCollection.scenes, previewDraft]
        : activeCollection.scenes,
      programSceneId: programScene.id,
      previewSceneId: hasStaging ? PREVIEW_STAGING_ID : basePreviewScene.id,
      showTestCard,
      studioMode,
    });
  }, [
    activeCollection.scenes,
    programScene.id,
    basePreviewScene.id,
    previewDraft,
    outputWidth,
    outputHeight,
    fpsPreset,
    showTestCard,
    studioMode,
  ]);

  // Sync master audio gain & mute
  useEffect(() => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    engine.setGain(audioGain);
    engine.setMuted(audioMuted);
  }, [audioGain, audioMuted]);

  // Live VU meter sampling loop
  useEffect(() => {
    let lastUpdate = 0;
    const sample = (now: number) => {
      meterRafRef.current = requestAnimationFrame(sample);
      if (now - lastUpdate < 45) return;
      lastUpdate = now;
      const engine = audioEngineRef.current;
      if (engine) {
        setAudioMetrics(engine.readMetrics());
        setTrackMetricsMap(engine.readAllTrackMetrics());
      } else {
        setAudioMetrics(EMPTY_AUDIO_METRICS);
        setTrackMetricsMap({});
      }
    };
    meterRafRef.current = requestAnimationFrame(sample);
    return () => {
      if (meterRafRef.current !== null) cancelAnimationFrame(meterRafRef.current);
    };
  }, []);

  // --- Helper to mutate active collection / scene cleanly ---
  const mutateActiveCollection = useCallback(
    (updater: (col: SceneCollection) => SceneCollection) => {
      setCollections((prev) =>
        prev.map((col) =>
          col.id === activeCollection.id
            ? { ...updater(col), updatedAt: Date.now() }
            : col
        )
      );
    },
    [activeCollection.id]
  );

  const mutateActiveScene = useCallback(
    (updater: (scene: SceneItem) => SceneItem) => {
      if (studioMode === 'studio') {
        setPreviewDirty(true);
        setPreviewDraft((prev) => {
          const base = prev ?? cloneSceneForStaging(basePreviewScene);
          return updater(base);
        });
        return;
      }
      const targetId = programScene.id;
      mutateActiveCollection((col) => ({
        ...col,
        scenes: col.scenes.map((scn) => (scn.id === targetId ? updater(scn) : scn)),
      }));
    },
    [studioMode, basePreviewScene, programScene.id, mutateActiveCollection]
  );

  // --- Collection Actions ---
  const handleCreateCollection = useCallback((name: string) => {
    const fresh = createDefaultCollection();
    fresh.name = name;
    setCollections((prev) => [...prev, fresh]);
    setActiveCollectionId(fresh.id);
    setPreviewSceneId(fresh.scenes[1]?.id ?? fresh.activeSceneId);
    setPreviewDirty(false);
    setPreviewDraft(null);
    setSelectedSourceId(null);
    recordChange('layout', 'create_collection', `Collection créée : ${name}`);
  }, [recordChange]);

  const handleRenameCollection = useCallback((id: string, name: string) => {
    setCollections((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name, updatedAt: Date.now() } : c))
    );
  }, []);

  const handleDuplicateCollection = useCallback((id: string) => {
    setCollections((prev) => {
      const target = prev.find((c) => c.id === id);
      if (!target) return prev;
      const sceneIdMap = new Map<string, string>();
      target.scenes.forEach((s) => sceneIdMap.set(s.id, generateId('scn')));

      const clonedScenes: SceneItem[] = target.scenes.map((s) => {
        const sourceIdMap = new Map<string, string>();
        s.sources.forEach((src) => sourceIdMap.set(src.id, generateId('src')));
        return {
          id: sceneIdMap.get(s.id)!,
          name: s.name,
          sources: s.sources.map((src) => ({
            ...src,
            id: sourceIdMap.get(src.id)!,
            parentGroupId: src.parentGroupId ? sourceIdMap.get(src.parentGroupId) ?? null : null,
            targetSceneId: src.targetSceneId ? sceneIdMap.get(src.targetSceneId) : undefined,
            transform: { ...src.transform },
            runtimeError: null,
            runtimeStatus: null,
          })),
        };
      });

      const clone: SceneCollection = {
        id: generateId('col'),
        name: `${target.name} (copie)`,
        activeSceneId: sceneIdMap.get(target.activeSceneId) ?? clonedScenes[0].id,
        scenes: clonedScenes,
        updatedAt: Date.now(),
      };
      setActiveCollectionId(clone.id);
      return [...prev, clone];
    });
  }, []);

  const handleDeleteCollection = useCallback(
    (id: string) => {
      setCollections((prev) => {
        if (prev.length <= 1) return prev;
        const target = prev.find((c) => c.id === id);
        target?.scenes.forEach((scn) =>
          scn.sources.forEach((src) => {
            registryRef.current.disposeSource(src.id);
            audioEngineRef.current?.detachAux(src.id);
          })
        );
        const remaining = prev.filter((c) => c.id !== id);
        if (activeCollectionId === id) {
          setActiveCollectionId(remaining[0].id);
          setSelectedSourceId(null);
        }
        if (firebaseUser?.emailVerified) {
          void deleteCloudCollection(firebaseUser.uid, id).catch(() => {});
        }
        delete lastSavedCollectionsHashRef.current[id];
        recordChange('layout', 'delete_collection', `Collection supprimée : ${target?.name ?? id}`);
        return remaining;
      });
    },
    [activeCollectionId, firebaseUser, recordChange]
  );

  // --- Scene Actions & Régie Transitions ---
  const handleSelectScene = useCallback(
    (sceneId: string) => {
      setSelectedSourceId(null);
      setShowTestCard(false);
      if (studioMode === 'simple') {
        if (sceneId === programScene.id) return;
        const compositor = compositorRef.current;
        if (compositor) {
          compositor.startTransition(programScene.id, sceneId, transitionConfig);
        } else {
          mutateActiveCollection((col) => ({ ...col, activeSceneId: sceneId }));
        }
      } else {
        const picked = activeCollection.scenes.find((s) => s.id === sceneId);
        setPreviewSceneId(sceneId);
        setPreviewDirty(false);
        if (picked) {
          setPreviewDraft(cloneSceneForStaging(picked));
        }
      }
    },
    [studioMode, programScene.id, activeCollection.scenes, transitionConfig, mutateActiveCollection]
  );

  const handleSyncPreviewFromProgram = useCallback(() => {
    setSelectedSourceId(null);
    setPreviewSceneId(programScene.id);
    setPreviewDirty(false);
    setPreviewDraft(cloneSceneForStaging(programScene));
  }, [programScene]);

  const handleResetPreviewDraft = useCallback(() => {
    setSelectedSourceId(null);
    setPreviewDirty(false);
    setPreviewDraft(cloneSceneForStaging(basePreviewScene));
  }, [basePreviewScene]);

  const handleTriggerCut = useCallback(() => {
    if (!canTransition) return;
    setShowTestCard(false);
    const targetId = studioMode === 'studio' && previewDraft ? PREVIEW_STAGING_ID : basePreviewScene.id;
    compositorRef.current?.startTransition(programScene.id, targetId, {
      ...transitionConfig,
      type: 'cut',
      durationMs: 0,
    });
  }, [canTransition, studioMode, previewDraft, basePreviewScene.id, programScene.id, transitionConfig]);

  const handleTriggerTransition = useCallback(() => {
    if (!canTransition) return;
    setShowTestCard(false);
    const targetId = studioMode === 'studio' && previewDraft ? PREVIEW_STAGING_ID : basePreviewScene.id;
    compositorRef.current?.startTransition(programScene.id, targetId, transitionConfig);
  }, [canTransition, studioMode, previewDraft, basePreviewScene.id, programScene.id, transitionConfig]);

  const handleTakeSceneDirect = useCallback(
    (sceneId: string) => {
      if (sceneId === programScene.id) return;
      setShowTestCard(false);
      compositorRef.current?.startTransition(programScene.id, sceneId, transitionConfig);
    },
    [programScene.id, transitionConfig]
  );


  const handleLoadLumaMask = useCallback(async (file: File) => {
    try {
      await compositorRef.current?.setCustomLumaMask(file);
      setTransitionConfig((prev) => ({
        ...prev,
        lumaPreset: 'custom',
        lumaMaskFileName: file.name,
      }));
    } catch (err) {
      setRecordingError(formatMediaError(err, 'Masque Luma Wipe invalide.'));
    }
  }, []);

  const handleLoadStingerVideo = useCallback(async (file: File) => {
    try {
      await compositorRef.current?.setStingerVideo(file);
      setHasCustomStinger(true);
      setTransitionConfig((prev) => ({
        ...prev,
        stingerFileName: file.name,
      }));
    } catch (err) {
      setRecordingError(formatMediaError(err, 'Vidéo stinger non prise en charge.'));
    }
  }, []);

  const handleClearStingerVideo = useCallback(() => {
    compositorRef.current?.clearStingerVideo();
    setHasCustomStinger(false);
    setTransitionConfig((prev) => ({ ...prev, stingerFileName: undefined }));
  }, []);

  const handleRegisterPreviewCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    compositorRef.current?.setPreviewCanvas(canvas);
  }, []);

  const handleRegisterMultiviewCanvas = useCallback(
    (sceneId: string, canvas: HTMLCanvasElement | null) => {
      compositorRef.current?.setMultiviewCanvas(sceneId, canvas);
    },
    []
  );

  const handleLoadSourceLut = useCallback(async (sourceId: string, file: File) => {
    const compositor = compositorRef.current;
    if (!compositor) throw new Error('Compositeur vidéo non initialisé.');
    return compositor.setSourceLutFile(sourceId, file);
  }, []);

  const handleClearSourceLut = useCallback((sourceId: string) => {
    compositorRef.current?.clearSourceLut(sourceId);
  }, []);

  const handleLoadSourceMask = useCallback(async (sourceId: string, file: File) => {
    const compositor = compositorRef.current;
    if (!compositor) throw new Error('Compositeur vidéo non initialisé.');
    await compositor.setSourceMaskFile(sourceId, file);
  }, []);

  const handleClearSourceMask = useCallback((sourceId: string) => {
    compositorRef.current?.clearSourceMask(sourceId);
  }, []);

  const handleCreateScene = useCallback(() => {
    const newScene: SceneItem = {
      id: generateId('scn'),
      name: `Scène ${activeCollection.scenes.length + 1}`,
      sources: [],
    };
    mutateActiveCollection((col) => ({
      ...col,
      scenes: [...col.scenes, newScene],
      activeSceneId: newScene.id,
    }));
    setSelectedSourceId(null);
  }, [activeCollection.scenes.length, mutateActiveCollection]);

  const handleRenameScene = useCallback(
    (sceneId: string, name: string) => {
      mutateActiveCollection((col) => ({
        ...col,
        scenes: col.scenes.map((s) => (s.id === sceneId ? { ...s, name } : s)),
      }));
    },
    [mutateActiveCollection]
  );

  const handleDuplicateScene = useCallback(
    (sceneId: string) => {
      mutateActiveCollection((col) => {
        const target = col.scenes.find((s) => s.id === sceneId);
        if (!target) return col;
        const idMap = new Map<string, string>();
        target.sources.forEach((src) => idMap.set(src.id, generateId('src')));
        const clone: SceneItem = {
          id: generateId('scn'),
          name: `${target.name} (copie)`,
          sources: target.sources.map((src) => ({
            ...src,
            id: idMap.get(src.id)!,
            parentGroupId: src.parentGroupId ? idMap.get(src.parentGroupId) ?? null : null,
            transform: { ...src.transform },
            runtimeError: null,
            runtimeStatus: null,
          })),
        };
        return {
          ...col,
          scenes: [...col.scenes, clone],
          activeSceneId: clone.id,
        };
      });
    },
    [mutateActiveCollection]
  );

  const handleDeleteScene = useCallback(
    (sceneId: string) => {
      mutateActiveCollection((col) => {
        if (col.scenes.length <= 1) return col;
        const target = col.scenes.find((s) => s.id === sceneId);
        target?.sources.forEach((src) => {
          registryRef.current.disposeSource(src.id);
          audioEngineRef.current?.detachAux(src.id);
        });
        const remaining = col.scenes
          .filter((s) => s.id !== sceneId)
          .map((s) => ({
            ...s,
            sources: s.sources.map((src) =>
              src.targetSceneId === sceneId ? { ...src, targetSceneId: undefined } : src
            ),
          }));
        return {
          ...col,
          scenes: remaining,
          activeSceneId:
            col.activeSceneId === sceneId ? remaining[0].id : col.activeSceneId,
        };
      });
      setSelectedSourceId(null);
    },
    [mutateActiveCollection]
  );

  const handleMoveScene = useCallback(
    (sceneId: string, delta: -1 | 1) => {
      mutateActiveCollection((col) => {
        const idx = col.scenes.findIndex((s) => s.id === sceneId);
        const nextIdx = idx + delta;
        if (idx < 0 || nextIdx < 0 || nextIdx >= col.scenes.length) return col;
        const copy = [...col.scenes];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...col, scenes: copy };
      });
    },
    [mutateActiveCollection]
  );

  // --- Source Actions ---
  const handleUpdateSource = useCallback(
    (sourceId: string, patch: Partial<StudioSource>) => {
      mutateActiveScene((scene) => ({
        ...scene,
        sources: scene.sources.map((s) => (s.id === sourceId ? { ...s, ...patch } : s)),
      }));

      // Apply live audio/video properties immediately ONLY when NOT overriding an on-air Program source from Preview
      const runtime = registryRef.current.get(sourceId);
      const isLiveOnProgram = programScene.sources.some((s) => s.id === sourceId);
      const deferLiveAudio = studioMode === 'studio' && isLiveOnProgram;
      if (patch.volume !== undefined || patch.muted !== undefined || patch.name !== undefined) {
        const src = activeScene.sources.find((s) => s.id === sourceId);
        const vol = patch.volume ?? src?.volume ?? 1;
        const muted = patch.muted ?? src?.muted ?? false;
        if (!deferLiveAudio && (patch.volume !== undefined || patch.muted !== undefined)) {
          audioEngineRef.current?.updateAuxGain(sourceId, vol, muted);
        }
        setAudioTracksSettings((prev) => {
          const existing = prev[sourceId];
          if (!existing) return prev;
          return {
            ...prev,
            [sourceId]: {
              ...existing,
              label: patch.name ?? existing.label,
              ...(deferLiveAudio ? {} : { volume: vol, muted }),
            },
          };
        });
      }
      if (!deferLiveAudio && patch.loop !== undefined) {
        if (runtime?.video) runtime.video.loop = patch.loop;
        if (runtime?.audio) runtime.audio.loop = patch.loop;
      }
    },
    [mutateActiveScene, activeScene.sources, programScene.sources, studioMode]
  );

  const handleUpdateTransform = useCallback(
    (sourceId: string, patch: Partial<SourceTransform>) => {
      mutateActiveScene((scene) => ({
        ...scene,
        sources: scene.sources.map((s) =>
          s.id === sourceId
            ? { ...s, transform: { ...s.transform, ...patch } }
            : s
        ),
      }));
    },
    [mutateActiveScene]
  );

  const startScreenCaptureRef = useRef<
    | ((
        source: StudioSource,
        audioOnly: boolean,
        preferredSurface?: 'monitor' | 'window' | 'browser'
      ) => Promise<void>)
    | null
  >(null);

  const handleAddSource = useCallback(
    (type: SourceType) => {
      const source = createSource(type);
      mutateActiveScene((scene) => ({
        ...scene,
        sources: [...scene.sources, source],
      }));
      setSelectedSourceId(source.id);
      setShowTestCard(false);
      if (type === 'screen') {
        void startScreenCaptureRef.current?.(source, false);
      } else if (type === 'internal_audio') {
        void startScreenCaptureRef.current?.(source, true, 'browser');
      }
    },
    [mutateActiveScene]
  );

  const handleQuickScreenCapture = useCallback(() => {
    const existing = [...activeScene.sources].reverse().find((s) => s.type === 'screen');
    if (existing) {
      setSelectedSourceId(existing.id);
      handleUpdateSource(existing.id, { visible: true });
      setShowTestCard(false);
      void startScreenCaptureRef.current?.(existing, false);
      return;
    }
    const created = createSource('screen');
    mutateActiveScene((scene) => ({
      ...scene,
      sources: [...scene.sources, created],
    }));
    setSelectedSourceId(created.id);
    setShowTestCard(false);
    void startScreenCaptureRef.current?.(created, false);
  }, [activeScene.sources, handleUpdateSource, mutateActiveScene]);

  const handleDuplicateSource = useCallback(
    (sourceId: string) => {
      mutateActiveScene((scene) => {
        const target = scene.sources.find((s) => s.id === sourceId);
        if (!target) return scene;
        const clone: StudioSource = {
          ...target,
          id: generateId('src'),
          name: `${target.name} (copie)`,
          transform: {
            ...target.transform,
            x: Math.min(0.95, target.transform.x + 0.04),
            y: Math.min(0.95, target.transform.y + 0.04),
          },
          runtimeError: null,
          runtimeStatus: null,
        };
        setSelectedSourceId(clone.id);
        return { ...scene, sources: [...scene.sources, clone] };
      });
    },
    [mutateActiveScene]
  );

  const handleDeleteSource = useCallback(
    (sourceId: string) => {
      // If deleting from staged Preview in Studio Mode, keep the live runtime alive if any saved scene still uses it
      const stillReferencedInSavedScene = activeCollection.scenes.some((scn) =>
        scn.sources.some((s) => s.id === sourceId)
      );
      if (studioMode !== 'studio' || !stillReferencedInSavedScene) {
        registryRef.current.disposeSource(sourceId);
        audioEngineRef.current?.detachAux(sourceId);
        compositorRef.current?.clearSourceLut(sourceId);
        compositorRef.current?.clearSourceMask(sourceId);
        compositorRef.current?.clearSourceDelayBuffer(sourceId);
      }
      mutateActiveScene((scene) => ({
        ...scene,
        sources: scene.sources
          .filter((s) => s.id !== sourceId)
          .map((s) =>
            s.parentGroupId === sourceId ? { ...s, parentGroupId: null } : s
          ),
      }));
      if (selectedSourceId === sourceId) setSelectedSourceId(null);
    },
    [mutateActiveScene, selectedSourceId, studioMode, activeCollection.scenes]
  );

  const handleMoveSourceOrder = useCallback(
    (sourceId: string, delta: -1 | 1) => {
      mutateActiveScene((scene) => {
        const idx = scene.sources.findIndex((s) => s.id === sourceId);
        const nextIdx = idx + delta;
        if (idx < 0 || nextIdx < 0 || nextIdx >= scene.sources.length) return scene;
        const copy = [...scene.sources];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...scene, sources: copy };
      });
    },
    [mutateActiveScene]
  );

  // --- Live Hardware & Media Source Connectors ---
  const ensureMicAttached = useCallback(
    async (audioDeviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        micStreamRef.current?.getTracks().forEach((t) => t.stop());
        const constraints: MediaStreamConstraints = {
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            ...(audioDeviceId ? { deviceId: { exact: audioDeviceId } } : {}),
          },
          video: false,
        };
        const micStream = await navigator.mediaDevices.getUserMedia(constraints);
        micStreamRef.current = micStream;
        const engine = ensureAudioEngine();
        await engine.resume();
        const micSettings =
          audioTracksSettingsRef.current.mic ?? createDefaultTrackSettings('mic', 'Microphone');
        engine.attachMicrophoneStream(micStream, micSettings);
        engine.setGain(audioGain);
        engine.setMuted(audioMuted);
        setMicActive(true);
      } catch {
        // Microphone may be absent or denied independently of camera
      }
    },
    [ensureAudioEngine, audioGain, audioMuted]
  );

  const handleStartCameraSource = useCallback(
    async (source: StudioSource) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        handleUpdateSource(source.id, {
          runtimeError: 'getUserMedia n’est pas supporté par ce navigateur.',
        });
        return;
      }

      handleUpdateSource(source.id, {
        runtimeError: null,
        runtimeStatus: 'Connexion à la caméra…',
      });

      try {
        const videoConstraints: MediaTrackConstraints = {
          width: { ideal: outputWidth },
          height: { ideal: outputHeight },
          frameRate: { ideal: fpsPreset },
          ...(source.deviceId
            ? { deviceId: { exact: source.deviceId } }
            : { facingMode: { ideal: source.facing ?? 'user' } }),
        };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        const video = document.createElement('video');
        video.srcObject = stream;
        video.playsInline = true;
        video.muted = true;
        video.autoplay = true;
        await video.play();

        registryRef.current.setStream(source.id, stream, video);
        handleUpdateSource(source.id, {
          runtimeError: null,
          runtimeStatus: 'Flux vidéo actif',
        });

        if (!micActive) {
          void ensureMicAttached(selectedAudioDeviceId || undefined);
        }
        void refreshDevices();
      } catch (err) {
        handleUpdateSource(source.id, {
          runtimeError: formatMediaError(err, 'Impossible de démarrer cette caméra.'),
          runtimeStatus: null,
        });
      }
    },
    [
      outputWidth,
      outputHeight,
      fpsPreset,
      handleUpdateSource,
      micActive,
      ensureMicAttached,
      selectedAudioDeviceId,
      refreshDevices,
    ]
  );

  const handleStopMediaSource = useCallback(
    (sourceId: string) => {
      registryRef.current.disposeSource(sourceId);
      audioEngineRef.current?.detachAux(sourceId);
      handleUpdateSource(sourceId, { runtimeStatus: 'Arrêtée', runtimeError: null });
    },
    [handleUpdateSource]
  );

  const handleStartScreenCapture = useCallback(
    async (
      source: StudioSource,
      audioOnly: boolean,
      preferredSurface?: 'monitor' | 'window' | 'browser'
    ) => {
      const inIframe = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();

      if (!navigator.mediaDevices?.getDisplayMedia) {
        const msg =
          'Capture d’écran impossible depuis ce navigateur mobile. Utilisez Chrome/Edge/Firefox sur ordinateur, ou l’app Android native (MediaProjection, onglet Android).';
        setScreenCaptureNotice(msg);
        handleUpdateSource(source.id, {
          runtimeError: msg,
          runtimeStatus: null,
        });
        return;
      }

      // IMPORTANT: Invoke getDisplayMedia() synchronously inside the user click gesture
      // before React awaits or heavy updates so Chrome, Edge & Firefox never drop activation.
      const buildOptions = (
        includeAudio: boolean,
        includeSurfaceHints: boolean
      ): DisplayMediaStreamOptions & {
        selfBrowserSurface?: 'include' | 'exclude';
        surfaceSwitching?: 'include' | 'exclude';
      } => {
        const video: MediaTrackConstraints | boolean = includeSurfaceHints
          ? preferredSurface
            ? {
                displaySurface: preferredSurface,
                frameRate: { ideal: fpsPreset, max: 60 },
              }
            : {
                frameRate: { ideal: fpsPreset, max: 60 },
              }
          : true;
        const audio: MediaTrackConstraints | boolean = includeAudio
          ? includeSurfaceHints
            ? {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
              }
            : true
          : false;
        return includeSurfaceHints
          ? {
              video,
              audio,
              ...(preferredSurface === 'browser' ? {} : { selfBrowserSurface: 'exclude' }),
              surfaceSwitching: 'include',
            }
          : { video, audio };
      };

      const isUserCancelOrDeny = (e: unknown): boolean =>
        e instanceof DOMException &&
        (e.name === 'NotAllowedError' ||
          e.name === 'PermissionDeniedError' ||
          e.name === 'AbortError' ||
          e.name === 'SecurityError');

      let streamPromise: Promise<MediaStream>;
      try {
        streamPromise = navigator.mediaDevices.getDisplayMedia(buildOptions(true, true));
      } catch {
        streamPromise = navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
      }

      setScreenCaptureNotice(null);
      handleUpdateSource(source.id, {
        runtimeError: null,
        runtimeStatus:
          preferredSurface === 'window'
            ? 'Choix de la fenêtre…'
            : preferredSurface === 'browser'
              ? 'Choix de l’onglet…'
              : 'Sélection écran / fenêtre / onglet…',
      });

      let stream: MediaStream;
      try {
        try {
          stream = await streamPromise;
        } catch (firstErr) {
          if (isUserCancelOrDeny(firstErr)) throw firstErr;
          try {
            stream = await navigator.mediaDevices.getDisplayMedia(buildOptions(true, false));
          } catch (secondErr) {
            if (isUserCancelOrDeny(secondErr) || audioOnly) throw secondErr;
            stream = await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: false,
            });
          }
        }

        const videoTrack = stream.getVideoTracks()[0];
        const audioTracks = stream.getAudioTracks();

        if (audioOnly && audioTracks.length === 0) {
          stream.getTracks().forEach((t) => t.stop());
          const msg =
            'Aucune piste audio partagée. Relancez en choisissant un onglet et cochez « Partager l’audio ».';
          setScreenCaptureNotice(msg);
          handleUpdateSource(source.id, {
            runtimeError: msg,
            runtimeStatus: null,
          });
          return;
        }

        const video = document.createElement('video');
        video.srcObject = stream;
        video.playsInline = true;
        video.muted = true;
        video.autoplay = true;

        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          video.onloadedmetadata = finish;
          window.setTimeout(finish, 800);
        });

        try {
          await video.play();
        } catch {
          // Some browsers auto-start playback when autoplay is set
        }

        registryRef.current.setStream(source.id, stream, video);
        setShowTestCard(false);

        if (audioTracks.length > 0) {
          const engine = ensureAudioEngine();
          await engine.resume();
          const initial =
            audioTracksSettingsRef.current[source.id] ??
            createDefaultTrackSettings(source.id, source.name);
          setAudioTracksSettings((prev) => ({ ...prev, [source.id]: initial }));
          engine.attachAuxStream(source.id, source.name, stream, initial);
        }

        stream.getTracks().forEach((track) => {
          track.onended = () => {
            registryRef.current.disposeSource(source.id);
            audioEngineRef.current?.detachAux(source.id);
            handleUpdateSource(source.id, {
              runtimeStatus: 'Partage arrêté',
              runtimeError: null,
            });
          };
        });

        const settings = videoTrack?.getSettings?.() as
          | (MediaTrackSettings & { displaySurface?: string })
          | undefined;
        const surfaceLabel =
          settings?.displaySurface === 'monitor'
            ? 'Écran entier'
            : settings?.displaySurface === 'window'
              ? 'Fenêtre'
              : settings?.displaySurface === 'browser'
                ? 'Onglet'
                : 'Capture';
        const resLabel =
          settings?.width && settings?.height
            ? ` ${settings.width}×${settings.height}`
            : '';

        const statusText = audioOnly
          ? `Audio actif (${surfaceLabel})`
          : audioTracks.length > 0
            ? `${surfaceLabel}${resLabel} (vidéo + audio)`
            : `${surfaceLabel}${resLabel} (vidéo)`;

        setScreenCaptureNotice(null);
        handleUpdateSource(source.id, {
          visible: true,
          runtimeError: null,
          runtimeStatus: statusText,
        });
      } catch (err) {
        const isPolicyBlock =
          err instanceof DOMException &&
          (err.name === 'SecurityError' ||
            (err.name === 'NotAllowedError' &&
              (err.message?.toLowerCase().includes('permissions policy') ||
                err.message?.toLowerCase().includes('disallowed'))));
        const msg = isPolicyBlock
          ? 'Capture bloquée par l’aperçu intégré (iframe). Ouvrez Studio Mobile dans un onglet Chrome / Edge / Firefox indépendant pour partager au 1er clic.'
          : err instanceof DOMException && err.name === 'NotAllowedError'
            ? inIframe
              ? 'Capture annulée ou bloquée par l’iframe. Si aucune fenêtre ne s’est ouverte, ouvrez l’appli dans un onglet navigateur indépendant.'
              : 'Capture annulée. Cliquez à nouveau sur « Écran » pour choisir la fenêtre, l’onglet ou l’écran.'
            : formatMediaError(err, 'Capture d’écran ou de fenêtre impossible.');
        setScreenCaptureNotice(msg);
        handleUpdateSource(source.id, {
          runtimeError: msg,
          runtimeStatus: null,
        });
      }
    },
    [handleUpdateSource, ensureAudioEngine, fpsPreset]
  );
  startScreenCaptureRef.current = handleStartScreenCapture;

  const handleLoadImageFile = useCallback(
    async (sourceId: string, file: File) => {
      try {
        await registryRef.current.setImageFile(sourceId, file);
        handleUpdateSource(sourceId, {
          fileName: file.name,
          needsRelink: false,
          runtimeError: null,
          runtimeStatus: `Image chargée (${file.name})`,
        });
      } catch (err) {
        handleUpdateSource(sourceId, {
          runtimeError: formatMediaError(err, 'Impossible de charger cette image.'),
        });
      }
    },
    [handleUpdateSource]
  );

  const handleLoadSlideshowFiles = useCallback(
    async (sourceId: string, files: File[]) => {
      try {
        const count = await registryRef.current.setSlideshowFiles(sourceId, files);
        handleUpdateSource(sourceId, {
          fileName: `${count} image(s)`,
          slideCount: count,
          slideIndex: 0,
          needsRelink: false,
          playing: true,
          runtimeError: null,
          runtimeStatus: `${count} image${count > 1 ? 's' : ''} prête${count > 1 ? 's' : ''}`,
        });
      } catch (err) {
        handleUpdateSource(sourceId, {
          runtimeError: formatMediaError(err, 'Erreur lors du chargement du diaporama.'),
        });
      }
    },
    [handleUpdateSource]
  );

  const handleSlideshowStep = useCallback((sourceId: string, delta: number) => {
    const entry = registryRef.current.get(sourceId);
    if (!entry?.slides?.length) return;
    registryRef.current.setSlideIndex(sourceId, (entry.currentSlideIndex ?? 0) + delta);
  }, []);

  const handleLoadVideoFile = useCallback(
    async (sourceId: string, file: File) => {
      const src = activeScene.sources.find((s) => s.id === sourceId);
      try {
        const video = await registryRef.current.setVideoFile(
          sourceId,
          file,
          src?.loop ?? true,
          true
        );
        const engine = ensureAudioEngine();
        await engine.resume();
        const label = src?.name ?? file.name;
        const initial =
          audioTracksSettingsRef.current[sourceId] ?? createDefaultTrackSettings(sourceId, label);
        setAudioTracksSettings((prev) => ({ ...prev, [sourceId]: initial }));
        engine.attachAuxMediaElement(sourceId, label, video, initial);
        handleUpdateSource(sourceId, {
          fileName: file.name,
          needsRelink: false,
          playing: true,
          runtimeError: null,
          runtimeStatus: `Vidéo prête (${file.name})`,
        });
      } catch (err) {
        handleUpdateSource(sourceId, {
          runtimeError: formatMediaError(err, 'Format vidéo non supporté.'),
        });
      }
    },
    [activeScene.sources, ensureAudioEngine, handleUpdateSource]
  );

  const handleLoadAudioFile = useCallback(
    async (sourceId: string, file: File) => {
      const src = activeScene.sources.find((s) => s.id === sourceId);
      try {
        const audio = await registryRef.current.setAudioFile(
          sourceId,
          file,
          src?.loop ?? true,
          true
        );
        const engine = ensureAudioEngine();
        await engine.resume();
        const label = src?.name ?? file.name;
        const initial =
          audioTracksSettingsRef.current[sourceId] ?? createDefaultTrackSettings(sourceId, label);
        setAudioTracksSettings((prev) => ({ ...prev, [sourceId]: initial }));
        engine.attachAuxMediaElement(sourceId, label, audio, initial);
        handleUpdateSource(sourceId, {
          fileName: file.name,
          needsRelink: false,
          playing: true,
          runtimeError: null,
          runtimeStatus: `Audio actif (${file.name})`,
        });
      } catch (err) {
        handleUpdateSource(sourceId, {
          runtimeError: formatMediaError(err, 'Format audio non supporté.'),
        });
      }
    },
    [activeScene.sources, ensureAudioEngine, handleUpdateSource]
  );

  const handleToggleMediaPlay = useCallback(
    (source: StudioSource) => {
      const runtime = registryRef.current.get(source.id);
      const el = runtime?.video ?? runtime?.audio;
      if (!el) return;
      if (el.paused) {
        void ensureAudioEngine().resume();
        void el.play();
        handleUpdateSource(source.id, { playing: true });
      } else {
        el.pause();
        handleUpdateSource(source.id, { playing: false });
      }
    },
    [ensureAudioEngine, handleUpdateSource]
  );

  const handleLoadNetworkStream = useCallback(
    async (source: StudioSource, url: string) => {
      if (!url.trim()) {
        handleUpdateSource(source.id, {
          runtimeError: 'Saisissez une URL HLS (.m3u8) ou vidéo HTTP.',
        });
        return;
      }
      handleUpdateSource(source.id, {
        runtimeError: null,
        runtimeStatus: 'Connexion au flux…',
      });
      try {
        const { video, mode } = await registryRef.current.setNetworkStream(
          source.id,
          url,
          Boolean(source.loop)
        );
        const engine = ensureAudioEngine();
        await engine.resume();
        const initial =
          audioTracksSettings[source.id] ?? createDefaultTrackSettings(source.id, source.name);
        setAudioTracksSettings((prev) => ({ ...prev, [source.id]: initial }));
        engine.attachAuxMediaElement(source.id, source.name, video, initial);
        handleUpdateSource(source.id, {
          streamUrl: url,
          runtimeError: null,
          runtimeStatus: mode === 'hls' ? 'Flux HLS actif (hls.js)' : 'Flux vidéo HTTP actif',
        });
      } catch (err) {
        handleUpdateSource(source.id, {
          runtimeError: formatMediaError(err, 'Impossible de lire ce flux réseau.'),
          runtimeStatus: null,
        });
      }
    },
    [ensureAudioEngine, handleUpdateSource, audioTracksSettings]
  );

  const handleToggleTestTone = useCallback(async () => {
    const next = !testToneEnabled;
    const engine = ensureAudioEngine();
    await engine.resume();
    engine.setGain(audioGain);
    engine.setMuted(audioMuted);
    const toneSettings =
      audioTracksSettings.tone ?? createDefaultTrackSettings('tone', 'Tonalité 1 kHz');
    if (next) {
      setAudioTracksSettings((prev) => ({ ...prev, tone: toneSettings }));
    }
    engine.setTestToneEnabled(next, toneSettings);
    setTestToneEnabled(next);
  }, [testToneEnabled, ensureAudioEngine, audioGain, audioMuted, audioTracksSettings]);

  const handleUpdateTrackSettings = useCallback(
    (trackId: string, patch: Partial<AudioTrackSettings>) => {
      setAudioTracksSettings((prev) => {
        const current = prev[trackId] ?? createDefaultTrackSettings(trackId, trackId);
        const updated: AudioTrackSettings = { ...current, ...patch };
        audioEngineRef.current?.updateTrackSettings(trackId, updated);
        return { ...prev, [trackId]: updated };
      });
      if (trackId !== 'mic' && trackId !== 'tone' && (patch.volume !== undefined || patch.muted !== undefined)) {
        mutateActiveCollection((col) => ({
          ...col,
          scenes: col.scenes.map((scn) => ({
            ...scn,
            sources: scn.sources.map((s) =>
              s.id === trackId
                ? {
                    ...s,
                    ...(patch.volume !== undefined ? { volume: patch.volume } : {}),
                    ...(patch.muted !== undefined ? { muted: patch.muted } : {}),
                  }
                : s
            ),
          })),
        }));
      }
    },
    [mutateActiveCollection]
  );

  const handleUpdateTrackFilters = useCallback(
    (trackId: string, filters: AudioFilterChain) => {
      setAudioTracksSettings((prev) => {
        const current = prev[trackId] ?? createDefaultTrackSettings(trackId, trackId);
        const updated: AudioTrackSettings = { ...current, filters };
        audioEngineRef.current?.updateTrackFilters(trackId, filters);
        return { ...prev, [trackId]: updated };
      });
    },
    []
  );

  const mixerTracks: MixerTrackInfo[] = useMemo(() => {
    const list: MixerTrackInfo[] = [];
    const micSettings =
      audioTracksSettings.mic ?? createDefaultTrackSettings('mic', 'Microphone');
    const micMeter = trackMetricsMap.mic;
    list.push({
      id: 'mic',
      label: 'Microphone',
      kind: 'mic',
      active: micActive,
      settings: micSettings,
      metrics: micMeter?.metrics ?? EMPTY_AUDIO_METRICS,
      gateClosed: micMeter?.gateClosed ?? false,
    });

    if (testToneEnabled) {
      const toneSettings =
        audioTracksSettings.tone ?? createDefaultTrackSettings('tone', 'Tonalité 1 kHz');
      const toneMeter = trackMetricsMap.tone;
      list.push({
        id: 'tone',
        label: 'Tonalité 1 kHz',
        kind: 'tone',
        active: true,
        settings: toneSettings,
        metrics: toneMeter?.metrics ?? EMPTY_AUDIO_METRICS,
        gateClosed: toneMeter?.gateClosed ?? false,
      });
    }

    for (const [id, settings] of Object.entries(audioTracksSettings)) {
      if (id === 'mic' || id === 'tone') continue;
      const isConnected = audioEngineRef.current?.hasTrack(id) ?? false;
      if (!isConnected) continue;
      const meter = trackMetricsMap[id];
      list.push({
        id,
        label: settings.label,
        kind: 'source',
        active: true,
        settings,
        metrics: meter?.metrics ?? EMPTY_AUDIO_METRICS,
        gateClosed: meter?.gateClosed ?? false,
      });
    }
    return list;
  }, [audioTracksSettings, trackMetricsMap, micActive, testToneEnabled]);

  // --- Recording & Snapshot ---
  const handleToggleRecord = useCallback(() => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    setRecordingError(null);

    if (typeof MediaRecorder === 'undefined') {
      setRecordingError('MediaRecorder n’est pas supporté par ce navigateur.');
      return;
    }

    const activeCodec =
      supportedCodecs.find((c) => c.mimeType === selectedMimeType) ?? supportedCodecs[0];
    if (!activeCodec) {
      setRecordingError('Aucun codec vidéo d’enregistrement n’est disponible.');
      return;
    }

    try {
      const captured = compositorRef.current
        ? compositorRef.current.createCaptureStream(fpsPreset)
        : (() => {
            const s = canvas.captureStream(fpsPreset);
            return { stream: s, release: () => s.getTracks().forEach((t) => t.stop()) };
          })();
      const videoStream = captured.stream;
      const videoTracks = videoStream.getVideoTracks();
      if (videoTracks.length === 0) {
        captured.release();
        setRecordingError('Aucune piste vidéo détectée sur le canevas de composition.');
        return;
      }
      const tracks: MediaStreamTrack[] = [...videoTracks];

      const engine = ensureAudioEngine();
      void engine.resume();
      tracks.push(...engine.getOutputStream().getAudioTracks());

      const mixed = new MediaStream(tracks);
      const recorder = new MediaRecorder(mixed, {
        mimeType: activeCodec.mimeType,
        videoBitsPerSecond: bitrate,
        audioBitsPerSecond: 128_000,
      });

      chunksRef.current = [];
      setRecordedBytes(0);
      setRecordingSeconds(0);
      setIsRecordingPaused(false);
      recordStartTimeRef.current = performance.now();
      recordPausedAtRef.current = null;
      recordPausedTotalMsRef.current = 0;
      recordThumbnailRef.current = compositorRef.current?.captureThumbnailDataUrl() ?? null;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
          setRecordedBytes(chunksRef.current.reduce((s, c) => s + c.size, 0));
        }
      };

      recorder.onerror = () => {
        setRecordingError('Erreur pendant l’encodage vidéo.');
        setIsRecording(false);
        setIsRecordingPaused(false);
        captured.release();
        if (recordTimerRef.current !== null) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
      };

      recorder.onstop = () => {
        if (recordTimerRef.current !== null) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const pausedExtra =
          recordPausedAtRef.current !== null ? performance.now() - recordPausedAtRef.current : 0;
        const duration = Math.max(
          0,
          (performance.now() - recordStartTimeRef.current - recordPausedTotalMsRef.current - pausedExtra) /
            1000
        );
        const blob = new Blob(chunksRef.current, { type: activeCodec.mimeType });
        chunksRef.current = [];
        captured.release();
        setIsRecording(false);
        setIsRecordingPaused(false);
        recordPausedAtRef.current = null;
        recordPausedTotalMsRef.current = 0;
        setRecordingSeconds(0);
        setRecordedBytes(0);
        recorderRef.current = null;

        if (blob.size > 0) {
          const filename = buildRecordingFilename(activeCodec.extension);
          const url = URL.createObjectURL(blob);
          const newAsset: RecordedAsset = {
            id: generateId('rec'),
            kind: 'video',
            filename,
            url,
            blob,
            sizeBytes: blob.size,
            durationSec: duration,
            width: outputWidth,
            height: outputHeight,
            fps: fpsPreset,
            mimeType: activeCodec.mimeType,
            formatLabel: activeCodec.shortLabel,
            createdAt: new Date(),
            thumbnailUrl: recordThumbnailRef.current,
            notes: '',
            storageState: firebaseUser?.emailVerified ? 'synced' : 'local',
          };
          setRecordedAssets((prev) => [newAsset, ...prev]);
          void saveLocalAsset(newAsset);
          if (firebaseUser?.emailVerified) {
            void saveCloudRecordingMeta(firebaseUser.uid, newAsset).catch(() => {});
          }
          recordChange(
            'recording',
            'record_video',
            `Enregistrement vidéo : ${filename} (${Math.round(duration)} s)`
          );

          // Real verification: catch mobile browsers that emit audio-only MP4 files
          void probeVideoBlob(blob).then(async (probe) => {
            if (!probe.hasVideo) {
              const fallback = getWebmFallbackCodec(supportedCodecs);
              if (fallback && fallback.mimeType !== activeCodec.mimeType) {
                setSelectedMimeType(fallback.mimeType);
                setRecordingError(
                  `Ce navigateur a enregistré ${activeCodec.shortLabel} sans piste vidéo (audio seul). Bascule automatique vers ${fallback.label} pour le prochain enregistrement.`
                );
              } else {
                setRecordingError(
                  'Attention : la piste vidéo est absente dans ce fichier. Essayez un autre codec dans Réglages.'
                );
              }
            } else if (autoSaveToDeviceRef.current) {
              const saved = await saveBlobToDevice(blob, filename);
              setSnapshotFeedback(
                saved.method === 'folder'
                  ? `Vidéo enregistrée dans « ${saved.locationLabel} » : ${filename}`
                  : `Vidéo envoyée vers ${saved.locationLabel} : ${filename}`
              );
              window.setTimeout(() => setSnapshotFeedback(null), 4000);
            }
          });
        }
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        const pausedExtra =
          recordPausedAtRef.current !== null ? performance.now() - recordPausedAtRef.current : 0;
        setRecordingSeconds(
          Math.max(
            0,
            (performance.now() - recordStartTimeRef.current - recordPausedTotalMsRef.current - pausedExtra) /
              1000
          )
        );
      }, 250);
    } catch (err) {
      setRecordingError(formatMediaError(err, 'Impossible de démarrer l’enregistrement.'));
    }
  }, [
    isRecording,
    supportedCodecs,
    selectedMimeType,
    fpsPreset,
    bitrate,
    ensureAudioEngine,
    outputWidth,
    outputHeight,
    firebaseUser,
    recordChange,
  ]);

  const handleTogglePauseRecord = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || !isRecording) return;
    try {
      if (rec.state === 'recording') {
        rec.pause();
        recordPausedAtRef.current = performance.now();
        setIsRecordingPaused(true);
      } else if (rec.state === 'paused') {
        rec.resume();
        if (recordPausedAtRef.current !== null) {
          recordPausedTotalMsRef.current += performance.now() - recordPausedAtRef.current;
          recordPausedAtRef.current = null;
        }
        setIsRecordingPaused(false);
      }
    } catch {
      setRecordingError('Pause / reprise non supportée par ce navigateur.');
    }
  }, [isRecording]);

  const handleToggleReplayBuffer = useCallback(() => {
    const engine = replayEngineRef.current;
    if (engine.isActive()) {
      engine.stop();
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const activeCodec =
      supportedCodecs.find((c) => c.mimeType === selectedMimeType) ?? supportedCodecs[0];
    if (!activeCodec) {
      setRecordingError('Aucun codec vidéo disponible pour le Replay Buffer.');
      return;
    }
    const audioEngine = ensureAudioEngine();
    void audioEngine.resume();
    engine.start({
      canvas,
      createVideoStream: compositorRef.current
        ? (fps) => compositorRef.current!.createCaptureStream(fps)
        : undefined,
      getAudioTracks: () => audioEngine.getOutputStream().getAudioTracks(),
      codec: activeCodec,
      fps: fpsPreset,
      bitrate,
      windowSec: replayWindowSec,
      onSaved: (blob, durationSec, codec) => {
        const url = URL.createObjectURL(blob);
        const filename = `Replay_${buildRecordingFilename(codec.extension)}`;
        const newAsset: RecordedAsset = {
          id: generateId('rpl'),
          kind: 'video',
          filename,
          url,
          blob,
          sizeBytes: blob.size,
          durationSec,
          width: outputWidth,
          height: outputHeight,
          fps: fpsPreset,
          mimeType: codec.mimeType,
          formatLabel: `Replay ${codec.shortLabel}`,
          createdAt: new Date(),
          thumbnailUrl: compositorRef.current?.captureThumbnailDataUrl() ?? null,
          notes: '',
          storageState: firebaseUser?.emailVerified ? 'synced' : 'local',
        };
        setRecordedAssets((prev) => [newAsset, ...prev]);
        void saveLocalAsset(newAsset);
        if (firebaseUser?.emailVerified) {
          void saveCloudRecordingMeta(firebaseUser.uid, newAsset).catch(() => {});
        }
        recordChange('recording', 'save_replay', `Replay sauvegardé : ${filename} (${Math.round(durationSec)} s)`);
        void probeVideoBlob(blob).then(async (probe) => {
          if (!probe.hasVideo) {
            const fallback = getWebmFallbackCodec(supportedCodecs);
            if (fallback && fallback.mimeType !== codec.mimeType) {
              setSelectedMimeType(fallback.mimeType);
              setRecordingError(
                `Replay ${codec.shortLabel} sans piste vidéo. Bascule automatique vers ${fallback.label}.`
              );
            }
          } else if (autoSaveToDeviceRef.current) {
            const saved = await saveBlobToDevice(blob, filename);
            setSnapshotFeedback(
              saved.method === 'folder'
                ? `Replay enregistré dans « ${saved.locationLabel} » : ${filename}`
                : `Replay envoyé vers ${saved.locationLabel} : ${filename}`
            );
            window.setTimeout(() => setSnapshotFeedback(null), 4000);
          } else {
            setSnapshotFeedback(`Replay sauvegardé : ${filename} (${Math.round(durationSec)} s)`);
            window.setTimeout(() => setSnapshotFeedback(null), 3500);
          }
        });
      },
      onStatus: setReplayStatus,
    });
  }, [
    supportedCodecs,
    selectedMimeType,
    ensureAudioEngine,
    fpsPreset,
    bitrate,
    replayWindowSec,
    outputWidth,
    outputHeight,
    firebaseUser,
    recordChange,
  ]);

  const handleSaveReplay = useCallback(() => {
    const ok = replayEngineRef.current.saveReplay();
    if (!ok) {
      setRecordingError('Le tampon de relecture n’a pas encore assez de données.');
    }
  }, []);

  const handleCaptureSnapshot = useCallback(async () => {
    const compositor = compositorRef.current;
    if (!compositor) return;
    const blob = await compositor.captureSnapshot();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const filename = buildRecordingFilename('png');
    const newAsset: RecordedAsset = {
      id: generateId('img'),
      kind: 'image',
      filename,
      url,
      blob,
      sizeBytes: blob.size,
      durationSec: 0,
      width: outputWidth,
      height: outputHeight,
      fps: fpsPreset,
      mimeType: 'image/png',
      formatLabel: 'PNG',
      createdAt: new Date(),
      thumbnailUrl: url,
      notes: '',
      storageState: firebaseUser?.emailVerified ? 'synced' : 'local',
    };
    setRecordedAssets((prev) => [newAsset, ...prev]);
    void saveLocalAsset(newAsset);
    if (firebaseUser?.emailVerified) {
      void saveCloudRecordingMeta(firebaseUser.uid, newAsset).catch(() => {});
    }
    recordChange('recording', 'capture_png', `Capture PNG : ${filename}`);
    if (autoSaveToDeviceRef.current) {
      const saved = await saveBlobToDevice(blob, filename);
      setSnapshotFeedback(
        saved.method === 'folder'
          ? `Capture enregistrée dans « ${saved.locationLabel} » : ${filename}`
          : `Capture envoyée vers ${saved.locationLabel} : ${filename}`
      );
    } else {
      setSnapshotFeedback(`Capture enregistrée : ${filename}`);
    }
    window.setTimeout(() => setSnapshotFeedback(null), 3500);
  }, [outputWidth, outputHeight, fpsPreset, firebaseUser, recordChange]);

  const handleToggleAutoSave = useCallback((enabled: boolean) => {
    setAutoSaveToDevice(enabled);
    saveAutoSavePreference(enabled);
  }, []);

  const handlePickOutputFolder = useCallback(async () => {
    setFolderFeedback(null);
    try {
      const info = await pickOutputFolder();
      setOutputFolder(info);
      setFolderFeedback(`Dossier d’enregistrement défini : ${info.name}`);
      recordChange('settings', 'output_folder', `Dossier de sortie : ${info.name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setFolderFeedback(
        err instanceof Error ? err.message : 'Impossible de sélectionner ce dossier.'
      );
    }
  }, [recordChange]);

  const handleResetOutputFolder = useCallback(async () => {
    await clearOutputFolder();
    setOutputFolder(null);
    setFolderFeedback('Destination réinitialisée vers Téléchargements / Vidéos par défaut.');
  }, []);

  // Global OBS-style keyboard hotkeys
  useEffect(() => {
    if (!hotkeysEnabled || showAuthScreen || tutorialOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        handleTriggerCut();
        return;
      }
      if (key === 't') {
        handleTriggerTransition();
        return;
      }
      if (key === 'r') {
        handleToggleRecord();
        return;
      }
      if (key === 'p') {
        handleTogglePauseRecord();
        return;
      }
      if (key === 'b') {
        handleSaveReplay();
        return;
      }
      if (key === 's') {
        void handleCaptureSnapshot();
        return;
      }
      if (key === 'm') {
        setAudioMuted((v) => !v);
        return;
      }
      if (key === 'f') {
        setShowTestCard((v) => !v);
        return;
      }
      if (key >= '1' && key <= '9') {
        const idx = Number(key) - 1;
        const targetScene = activeCollection.scenes[idx];
        if (targetScene) {
          handleSelectScene(targetScene.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hotkeysEnabled,
    showAuthScreen,
    tutorialOpen,
    handleTriggerCut,
    handleTriggerTransition,
    handleToggleRecord,
    handleTogglePauseRecord,
    handleSaveReplay,
    handleCaptureSnapshot,
    handleSelectScene,
    activeCollection.scenes,
  ]);

  const handleDeleteAsset = useCallback(
    (id: string) => {
      const target = assetsRef.current.find((item) => item.id === id);
      setRecordedAssets((prev) => {
        const found = prev.find((item) => item.id === id);
        if (found?.url) URL.revokeObjectURL(found.url);
        return prev.filter((item) => item.id !== id);
      });
      void deleteLocalAsset(id);
      if (firebaseUser?.emailVerified) {
        void deleteCloudRecordingMeta(firebaseUser.uid, id).catch(() => {});
      }
      if (target) {
        recordChange('recording', 'delete_asset', `Suppression : ${target.filename}`);
      }
    },
    [firebaseUser, recordChange]
  );

  const handleUpdateAssetNotes = useCallback(
    (id: string, notes: string) => {
      const target = assetsRef.current.find((item) => item.id === id);
      setRecordedAssets((prev) =>
        prev.map((item) => (item.id === id ? { ...item, notes } : item))
      );
      void updateLocalAssetMeta(id, { notes });
      if (firebaseUser?.emailVerified && target) {
        void updateCloudRecordingMeta(firebaseUser.uid, id, {
          notes,
          filename: target.filename,
        }).catch(() => {});
      }
      if (target) {
        recordChange('recording', 'edit_note', `Note modifiée : ${target.filename}`);
      }
    },
    [firebaseUser, recordChange]
  );

  const handleCloudSignIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const handleOpenEmailAuth = useCallback(() => {
    setCloudModalOpen(false);
    setAuthScreenForced(true);
  }, []);

  const handleResendVerification = useCallback(async () => {
    await resendVerificationEmail();
  }, []);

  const handleRefreshVerification = useCallback(async () => {
    const refreshed = await reloadCurrentUser();
    if (refreshed) {
      setFirebaseUser(refreshed);
      if (refreshed.emailVerified) {
        await hydrateUserCloud(refreshed);
        return true;
      }
    }
    return false;
  }, [hydrateUserCloud]);

  const handleAuthSuccess = useCallback((isNewUser: boolean) => {
    try {
      window.localStorage.removeItem('studio-mobile-auth-gate-v1');
    } catch {
      // Ignore storage errors
    }
    setAuthGateBypassed(false);
    setAuthScreenForced(false);
    const uid = auth.currentUser?.uid ?? 'guest';
    const key = `studio-mobile-tutorial-done-v1:${uid}`;
    try {
      if (isNewUser || window.localStorage.getItem(key) !== 'done') {
        setTutorialOpen(true);
      }
    } catch {
      if (isNewUser) setTutorialOpen(true);
    }
  }, []);

  const handleContinueLocal = useCallback(() => {
    try {
      window.localStorage.setItem('studio-mobile-auth-gate-v1', 'local');
    } catch {
      // Ignore storage errors
    }
    setAuthGateBypassed(true);
    setAuthScreenForced(false);
    try {
      if (window.localStorage.getItem('studio-mobile-tutorial-done-v1:guest') !== 'done') {
        setTutorialOpen(true);
      }
    } catch {
      setTutorialOpen(true);
    }
  }, []);

  const handleFinishTutorial = useCallback(() => {
    const key = `studio-mobile-tutorial-done-v1:${firebaseUser?.uid ?? 'guest'}`;
    try {
      window.localStorage.setItem(key, 'done');
    } catch {
      // Ignore storage errors
    }
    setTutorialOpen(false);
  }, [firebaseUser?.uid]);

  const handleCloudSignOut = useCallback(async () => {
    await signOutAccount();
    cloudHydratedUidRef.current = null;
    setCloudSyncState('local');
    setCloudSyncError(null);
    setAuthGateBypassed(false);
    try {
      window.localStorage.removeItem('studio-mobile-auth-gate-v1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleCloudSaveNow = useCallback(async () => {
    if (!firebaseUser?.emailVerified) {
      throw new Error('Connectez-vous avec un compte vérifié.');
    }
    setCloudSyncState('syncing');
    setCloudSyncError(null);
    try {
      for (const col of collectionsRef.current) {
        await saveCloudCollection(firebaseUser.uid, col);
        lastSavedCollectionsHashRef.current[col.id] = JSON.stringify(col);
      }
      await saveCloudStudioSettings(firebaseUser.uid, persistedSettingsRef.current);
      lastSavedSettingsHashRef.current = JSON.stringify(persistedSettingsRef.current);
      for (const asset of assetsRef.current) {
        if (asset.blob || asset.url) {
          await saveCloudRecordingMeta(firebaseUser.uid, asset);
        }
      }
      setRecordedAssets((prev) =>
        prev.map((a) => (a.url ? { ...a, storageState: 'synced' } : a))
      );
      setLastSyncedAtMs(Date.now());
      setCloudSyncState('synced');
      recordChange('settings', 'manual_sync', 'Sauvegarde manuelle vers Firestore');
    } catch (err) {
      const msg = formatFirestoreUserError(err);
      setCloudSyncState(isFirestoreOfflineError(err) ? 'local' : 'error');
      setCloudSyncError(msg);
      throw new Error(msg);
    }
  }, [firebaseUser, recordChange]);

  const handleReloadFromCloud = useCallback(async () => {
    if (!firebaseUser?.emailVerified) {
      throw new Error('Connectez-vous avec un compte vérifié.');
    }
    setCloudSyncState('syncing');
    setCloudSyncError(null);
    try {
      const snap = await loadCloudSnapshot(firebaseUser.uid);
      applyCloudSnapshot(snap);
      setLastSyncedAtMs(Date.now());
      setCloudSyncState('synced');
    } catch (err) {
      const msg = formatFirestoreUserError(err);
      setCloudSyncState(isFirestoreOfflineError(err) ? 'local' : 'error');
      setCloudSyncError(msg);
      throw new Error(msg);
    }
  }, [firebaseUser, applyCloudSnapshot]);

  const handleExportBackup = useCallback(() => {
    const json = buildWorkspaceBackupJson(collectionsRef.current, persistedSettingsRef.current, changelog);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `StudioMobile_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    recordChange('settings', 'export_backup', 'Export JSON du studio');
  }, [changelog, recordChange]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      const text = await file.text();
      const backup = parseWorkspaceBackupJson(text);
      setCollections(backup.collections);
      const nextColId = backup.collections.some((c) => c.id === backup.settings.activeCollectionId)
        ? backup.settings.activeCollectionId
        : backup.collections[0].id;
      setActiveCollectionId(nextColId);
      const col = backup.collections.find((c) => c.id === nextColId) ?? backup.collections[0];
      setPreviewSceneId(col.scenes[1]?.id ?? col.activeSceneId);
      setPreviewDraft(null);
      setPreviewDirty(false);
      setStudioMode(backup.settings.studioMode);
      setOrientation(backup.settings.orientation);
      setResolution(backup.settings.resolution);
      setFpsPreset(backup.settings.fpsPreset);
      setBitrate(backup.settings.bitrate);
      setShowGuides(backup.settings.showGuides);
      setReplayWindowSec(backup.settings.replayWindowSec);
      setHotkeysEnabled(backup.settings.hotkeysEnabled);
      setSelectedAudioOutputId(backup.settings.selectedAudioOutputId ?? '');
      setMasterMonitorEnabled(Boolean(backup.settings.masterMonitorEnabled));
      if (backup.settings.transitionConfig) {
        setTransitionConfig((prev) => ({ ...prev, ...backup.settings.transitionConfig }));
      }
      if (backup.settings.audioTracksSettings) {
        setAudioTracksSettings(backup.settings.audioTracksSettings);
      }
      if (backup.settings.streamProfile) {
        setStreamConfig((prev) => ({ ...prev, ...backup.settings.streamProfile }));
      }
      if (backup.changelog.length > 0) {
        setChangelog(backup.changelog);
      }
      recordChange('settings', 'import_backup', `Restauration JSON : ${file.name}`);
    },
    [recordChange]
  );

  const handleDeleteLogEntry = useCallback(
    (entryId: string) => {
      setChangelog((prev) => prev.filter((e) => e.id !== entryId));
      if (firebaseUser?.emailVerified) {
        void deleteCloudChangeLogEntry(firebaseUser.uid, entryId).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const handleToggleTrackMute = useCallback(
    (trackId: string) => {
      const current = audioTracksSettingsRef.current[trackId];
      const nextMuted = !(current?.muted ?? false);
      handleUpdateTrackSettings(trackId, { muted: nextMuted });
    },
    [handleUpdateTrackSettings]
  );

  const handleChangeTrackVolume = useCallback(
    (trackId: string, volume: number) => {
      handleUpdateTrackSettings(trackId, { volume });
    },
    [handleUpdateTrackSettings]
  );

  const handleToggleMasterMonitor = useCallback(() => {
    const engine = ensureAudioEngine();
    setMasterMonitorEnabled((prev) => {
      const next = !prev;
      engine.setMasterMonitorEnabled(next);
      return next;
    });
  }, [ensureAudioEngine]);

  const handleSelectAudioOutput = useCallback(
    async (deviceId: string) => {
      const engine = ensureAudioEngine();
      setAudioOutputError(null);
      const res = await engine.setOutputDevice(deviceId);
      if (res.ok) {
        setSelectedAudioOutputId(deviceId);
      } else {
        setAudioOutputError(res.error ?? 'Impossible de sélectionner cette sortie audio.');
      }
    },
    [ensureAudioEngine]
  );

  const handlePickAudioOutput = useCallback(async () => {
    const md = navigator.mediaDevices as MediaDevices & {
      selectAudioOutput?: (options?: { deviceId?: string }) => Promise<MediaDeviceInfo>;
    };
    if (typeof md?.selectAudioOutput !== 'function') return;
    setAudioOutputError(null);
    try {
      const chosen = await md.selectAudioOutput();
      await refreshDevices();
      await handleSelectAudioOutput(chosen.deviceId);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        return; // User cancelled picker
      }
      setAudioOutputError(
        formatMediaError(err, 'Impossible d’ouvrir le sélecteur de sortie audio.')
      );
    }
  }, [refreshDevices, handleSelectAudioOutput]);

  const handleToggleStream = useCallback(async () => {
    const engine = streamEngineRef.current;
    if (engine.isActive() || streamState.status === 'connecting') {
      await engine.stop(false);
      if (streamCaptureReleaseRef.current) {
        streamCaptureReleaseRef.current();
        streamCaptureReleaseRef.current = null;
      } else {
        streamVideoTrackStreamRef.current?.getTracks().forEach((t) => t.stop());
      }
      streamVideoTrackStreamRef.current = null;
      setStreamState((prev) => ({ ...prev, status: 'stopped', measuredKbps: 0 }));
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const audioEngine = ensureAudioEngine();
    await audioEngine.resume();
    const captured = compositorRef.current
      ? compositorRef.current.createCaptureStream(fpsPreset)
      : (() => {
          const s = canvas.captureStream(fpsPreset);
          return { stream: s, release: () => s.getTracks().forEach((t) => t.stop()) };
        })();
    streamCaptureReleaseRef.current = captured.release;
    streamVideoTrackStreamRef.current = captured.stream;
    const mixed = new MediaStream([
      ...captured.stream.getVideoTracks(),
      ...audioEngine.getOutputStream().getAudioTracks(),
    ]);

    const activeCodec =
      supportedCodecs.find((c) => c.mimeType === selectedMimeType) ?? supportedCodecs[0];

    setStreamState({
      status: 'connecting',
      error: null,
      startedAtMs: performance.now(),
      elapsedSeconds: 0,
      bytesSent: 0,
      measuredKbps: 0,
    });

    await engine.start(mixed, streamConfig, activeCodec?.mimeType ?? '', {
      onStatus: (status, error) => {
        setStreamState((prev) => ({
          ...prev,
          status,
          error: error ?? null,
          ...(status === 'idle' || status === 'error' || status === 'stopped'
            ? { measuredKbps: 0 }
            : {}),
        }));
        if (status === 'error' || status === 'stopped' || status === 'idle') {
          if (streamCaptureReleaseRef.current) {
            streamCaptureReleaseRef.current();
            streamCaptureReleaseRef.current = null;
          } else {
            streamVideoTrackStreamRef.current?.getTracks().forEach((t) => t.stop());
          }
          streamVideoTrackStreamRef.current = null;
        }
      },
      onStats: (stats) => {
        setStreamState((prev) => ({
          ...prev,
          bytesSent: stats.bytesSent,
          elapsedSeconds: stats.elapsedSeconds,
          measuredKbps: stats.measuredKbps,
        }));
      },
    });
  }, [streamState.status, streamConfig, ensureAudioEngine, fpsPreset, supportedCodecs, selectedMimeType]);

  const isStreaming = streamState.status === 'live' || streamState.status === 'connecting';
  const isLive = streamState.status === 'live';
  const headerTimerSec = isLive
    ? streamState.elapsedSeconds
    : isRecording
      ? recordingSeconds
      : 0;
  const headerBitrateMbps = (
    isLive && streamState.measuredKbps > 0
      ? streamState.measuredKbps / 1000
      : bitrate / 1_000_000
  ).toFixed(1);
  const displayFps = measuredFps > 0 ? Math.round(measuredFps) : fpsPreset;

  const openInspectorAt = (tab: InspectorTab) => {
    setActiveTab('studio');
    setInspectorTab(tab);
    setInspectorOpen(true);
  };

  const handleSelectSidebarTab = (tab: AppTab) => {
    if (tab === 'studio') {
      setInspectorOpen(false);
      if (studioMode === 'multiview') {
        setStudioMode('studio');
      }
    }
    setActiveTab(tab);
  };

  const handleSelectMulticam = () => {
    setActiveTab('studio');
    setInspectorOpen(false);
    setStudioMode((prev) => (prev === 'multiview' ? 'studio' : 'multiview'));
  };

  // --- Multicaméra Wi-Fi (WebRTC Director lifecycle & instant switching) ---
  useEffect(() => {
    const director = new MulticamDirectorClient(multicamRoomId, {
      onStatusChange: (connected, error) => {
        setMulticamSignalConnected(connected);
        setMulticamSignalError(error);
      },
      onCamerasChange: (cams) => {
        setRemoteCameras(cams);
        for (const cam of cams) {
          if (!cam.stream) continue;
          const srcId = `wifi-${cam.id}`;
          let videoEl = wifiVideoElsRef.current.get(cam.id);
          if (!videoEl) {
            videoEl = document.createElement('video');
            videoEl.muted = true;
            videoEl.playsInline = true;
            videoEl.autoplay = true;
            wifiVideoElsRef.current.set(cam.id, videoEl);
          }
          if (videoEl.srcObject !== cam.stream) {
            videoEl.srcObject = cam.stream;
            void videoEl.play().catch(() => {});
          }
          registryRef.current.setExternalStream(srcId, cam.stream, videoEl);

          const audioTrack = cam.stream.getAudioTracks()[0];
          if (audioTrack && wifiAudioTracksRef.current.get(cam.id) !== audioTrack.id) {
            wifiAudioTracksRef.current.set(cam.id, audioTrack.id);
            const engine = audioEngineRef.current ?? new AudioCaptureEngine();
            if (!audioEngineRef.current) {
              audioEngineRef.current = engine;
              setAudioSampleRate(engine.getSampleRate());
            }
            const audioOnlyStream = new MediaStream([audioTrack]);
            const initial =
              audioTracksSettingsRef.current[srcId] ??
              createDefaultTrackSettings(srcId, cam.label);
            engine.attachAuxStream(srcId, cam.label, audioOnlyStream, initial);
            setAudioTracksSettings((prev) =>
              prev[srcId]
                ? { ...prev, [srcId]: { ...prev[srcId], label: cam.label } }
                : { ...prev, [srcId]: initial }
            );
          }
        }
      },
      onCameraLeft: (cameraId) => {
        const srcId = `wifi-${cameraId}`;
        const videoEl = wifiVideoElsRef.current.get(cameraId);
        if (videoEl) {
          videoEl.pause();
          videoEl.srcObject = null;
          wifiVideoElsRef.current.delete(cameraId);
        }
        wifiAudioTracksRef.current.delete(cameraId);
        registryRef.current.disposeSource(srcId);
        audioEngineRef.current?.detachAux(srcId);
      },
    });

    multicamDirectorRef.current = director;
    director.start();

    return () => {
      director.stop();
      if (multicamDirectorRef.current === director) {
        multicamDirectorRef.current = null;
      }
    };
  }, [multicamRoomId]);

  // Keep remote phone tally lights (red EN DIRECT / green APERÇU) synchronized with Studio scenes
  useEffect(() => {
    const director = multicamDirectorRef.current;
    if (!director || remoteCameras.length === 0) return;
    const pgmCamId = programScene.id.startsWith('scene-wifi-')
      ? programScene.id.slice('scene-wifi-'.length)
      : null;
    const pvwCamId = basePreviewScene.id.startsWith('scene-wifi-')
      ? basePreviewScene.id.slice('scene-wifi-'.length)
      : null;
    for (const cam of remoteCameras) {
      const desired =
        cam.id === pgmCamId ? 'program' : cam.id === pvwCamId ? 'preview' : 'idle';
      if (cam.tally !== desired) {
        director.setTally(cam.id, desired);
      }
    }
  }, [programScene.id, basePreviewScene.id, remoteCameras]);

  const buildWifiCameraScene = useCallback((cam: RemoteCameraLive): SceneItem => {
    const source = createSource('camera', {
      id: `wifi-${cam.id}`,
      name: cam.label,
      visible: true,
      locked: false,
      facing: cam.facing,
      mirror: cam.facing === 'user',
      scaleMode: 'cover',
      runtimeStatus: 'Wi-Fi WebRTC',
      transform: {
        x: 0.5,
        y: 0.5,
        width: 1,
        height: 1,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      },
    });
    return {
      id: `scene-wifi-${cam.id}`,
      name: cam.label,
      sources: [source],
    };
  }, []);

  const ensureWifiRuntimeAttached = useCallback((cam: RemoteCameraLive) => {
    if (!cam.stream) return;
    const srcId = `wifi-${cam.id}`;
    let videoEl = wifiVideoElsRef.current.get(cam.id);
    if (!videoEl) {
      videoEl = document.createElement('video');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.autoplay = true;
      wifiVideoElsRef.current.set(cam.id, videoEl);
    }
    if (videoEl.srcObject !== cam.stream) {
      videoEl.srcObject = cam.stream;
      void videoEl.play().catch(() => {});
    }
    registryRef.current.setExternalStream(srcId, cam.stream, videoEl);
  }, []);

  const handleRegenerateMulticamRoom = useCallback(() => {
    const nextCode = generateRoomCode();
    try {
      window.localStorage.setItem('studio-mobile.multicam-room', nextCode);
    } catch {
      // Ignore storage error
    }
    wifiVideoElsRef.current.forEach((el) => {
      el.pause();
      el.srcObject = null;
    });
    wifiVideoElsRef.current.clear();
    wifiAudioTracksRef.current.clear();
    setMulticamRoomId(nextCode);
  }, []);

  const handlePreviewWifiCamera = useCallback(
    (cam: RemoteCameraLive) => {
      ensureWifiRuntimeAttached(cam);
      const sceneId = `scene-wifi-${cam.id}`;
      const existing = activeCollection.scenes.find((s) => s.id === sceneId);
      const targetScene = existing ?? buildWifiCameraScene(cam);

      if (!existing) {
        mutateActiveCollection((col) => ({
          ...col,
          scenes: [...col.scenes, targetScene],
        }));
      }

      setShowTestCard(false);
      setPreviewSceneId(sceneId);
      setPreviewDirty(false);
      setPreviewDraft(cloneSceneForStaging(targetScene));
      multicamDirectorRef.current?.setTally(cam.id, 'preview');
      setActiveTab('studio');
    },
    [activeCollection.scenes, buildWifiCameraScene, ensureWifiRuntimeAttached, mutateActiveCollection]
  );

  const handleTakeWifiCameraLive = useCallback(
    (cam: RemoteCameraLive) => {
      ensureWifiRuntimeAttached(cam);
      const sceneId = `scene-wifi-${cam.id}`;
      const existing = activeCollection.scenes.find((s) => s.id === sceneId);
      const targetScene = existing ?? buildWifiCameraScene(cam);

      setShowTestCard(false);
      if (existing) {
        handleTakeSceneDirect(sceneId);
      } else {
        mutateActiveCollection((col) => ({
          ...col,
          activeSceneId: sceneId,
          scenes: [...col.scenes, targetScene],
        }));
      }
      for (const other of remoteCameras) {
        if (other.id === cam.id) {
          multicamDirectorRef.current?.setTally(other.id, 'program');
        } else if (other.tally === 'program') {
          multicamDirectorRef.current?.setTally(other.id, 'idle');
        }
      }
      setActiveTab('studio');
    },
    [
      activeCollection.scenes,
      buildWifiCameraScene,
      ensureWifiRuntimeAttached,
      handleTakeSceneDirect,
      mutateActiveCollection,
      remoteCameras,
    ]
  );

  const handleAddWifiCameraToActiveScene = useCallback(
    (cam: RemoteCameraLive) => {
      ensureWifiRuntimeAttached(cam);
      const srcId = `wifi-${cam.id}`;
      const hasExisting = activeScene.sources.length > 0;
      const newSource = createSource('camera', {
        id: srcId,
        name: cam.label,
        visible: true,
        locked: false,
        facing: cam.facing,
        mirror: cam.facing === 'user',
        scaleMode: 'cover',
        runtimeStatus: 'Wi-Fi WebRTC',
        transform: {
          x: hasExisting ? 0.78 : 0.5,
          y: hasExisting ? 0.76 : 0.5,
          width: hasExisting ? 0.36 : 1,
          height: hasExisting ? 0.36 : 1,
          rotation: 0,
          cropTop: 0,
          cropRight: 0,
          cropBottom: 0,
          cropLeft: 0,
          opacity: 1,
        },
      });
      mutateActiveScene((scn) => {
        if (scn.sources.some((s) => s.id === srcId)) return scn;
        return { ...scn, sources: [...scn.sources, newSource] };
      });
      setSelectedSourceId(srcId);
      setShowTestCard(false);
      setInspectorTab('sources');
      setInspectorOpen(true);
      setActiveTab('studio');
    },
    [activeScene.sources.length, ensureWifiRuntimeAttached, mutateActiveScene]
  );

  const handleWifiCameraCommand = useCallback(
    (cameraId: string, command: RemoteCameraCommand) => {
      multicamDirectorRef.current?.sendCommand(cameraId, command);
    },
    []
  );

  // --- Advanced Plugin System (modular core + 13 built-ins + external ZIP/JSON isolation) ---
  const [pluginManager] = useState(() => new PluginManager(BUILTIN_PLUGINS));
  const [pluginRevision, setPluginRevision] = useState(0);
  const [requestedPluginId, setRequestedPluginId] = useState<string | null>(null);

  const getActiveCameraTrack = useCallback((): {
    source: (typeof activeScene.sources)[number] | null;
    track: MediaStreamTrack | null;
  } => {
    const selected = activeScene.sources.find(
      (s) => s.id === selectedSourceId && (s.type === 'camera' || s.type === 'uvc_camera')
    );
    const camSource =
      selected ??
      activeScene.sources.find((s) => s.type === 'camera' || s.type === 'uvc_camera') ??
      null;
    if (!camSource) return { source: null, track: null };
    const runtime = registryRef.current.get(camSource.id);
    const track = runtime?.stream?.getVideoTracks()[0] ?? null;
    return { source: camSource, track };
  }, [activeScene.sources, selectedSourceId]);

  const liveHostSnapshot: PluginHostBridge = {
    getScenes: () => activeCollection.scenes,
    getActiveScene: () => activeScene,
    getProgramSceneId: () => programScene.id,
    getPreviewSceneId: () => previewScene.id,
    getSelectedSource: () => activeScene.sources.find((s) => s.id === selectedSourceId) ?? null,
    selectScenePreview: (sceneId) => {
      handleSelectScene(sceneId);
    },
    takeSceneLive: (sceneId) => {
      handleTakeSceneDirect(sceneId);
    },
    addSourceToActiveScene: (source, options) => {
      mutateActiveScene((scn) => ({
        ...scn,
        sources: options?.sendToBack ? [source, ...scn.sources] : [...scn.sources, source],
      }));
      setSelectedSourceId(source.id);
      setShowTestCard(false);
    },
    updateSource: (sourceId, patch) => {
      handleUpdateSource(sourceId, patch);
    },
    deleteSource: (sourceId) => {
      handleDeleteSource(sourceId);
    },
    moveSourceOrder: (sourceId, delta) => {
      handleMoveSourceOrder(sourceId, delta);
    },
    selectSource: (sourceId) => {
      setSelectedSourceId(sourceId);
    },
    loadSourceImageFile: (sourceId, file) => handleLoadImageFile(sourceId, file),
    loadSourceVideoFile: (sourceId, file) => handleLoadVideoFile(sourceId, file),
    loadNetworkStream: (source, url) => handleLoadNetworkStream(source, url),
    startCameraSource: (source) => handleStartCameraSource(source),
    openInspector: (tab) => {
      openInspectorAt(tab);
    },
    openAppTab: (tab) => {
      setActiveTab(tab);
    },
    openMultiview: () => {
      setActiveTab('studio');
      setStudioMode('multiview');
    },
    getMasterAudio: () => ({
      gain: audioGain,
      muted: audioMuted,
      micActive,
      testToneEnabled,
    }),
    getMasterAudioMetrics: () => audioMetrics,
    getMasterFrequencyData: () => audioEngineRef.current?.getMasterFrequencyData() ?? null,
    getAudioSampleRate: () => audioSampleRate,
    setMasterGain: (gain) => {
      setAudioGain(Math.max(0, Math.min(2, gain)));
    },
    setMasterMuted: (muted) => {
      setAudioMuted(muted);
    },
    getMicFilters: () =>
      (audioTracksSettings.mic ?? createDefaultTrackSettings('mic', 'Microphone')).filters,
    updateMicFilters: (patch) => {
      const current = audioTracksSettings.mic ?? createDefaultTrackSettings('mic', 'Microphone');
      handleUpdateTrackFilters('mic', { ...current.filters, ...patch });
    },
    startMicrophone: () => ensureMicAttached(selectedAudioDeviceId || undefined),
    getTransitionConfig: () => transitionConfig,
    updateTransitionConfig: (patch) => {
      setTransitionConfig((prev) => ({ ...prev, ...patch }));
    },
    triggerCut: () => {
      handleTriggerCut();
    },
    triggerTransition: () => {
      handleTriggerTransition();
    },
    setManualTransitionProgress: (progress) => {
      compositorRef.current?.setManualTransitionProgress(
        programScene.id,
        previewScene.id,
        transitionConfig,
        progress
      );
    },
    canTransition: () => canTransition,
    updateSelectedSourceFilters: (patch) => {
      if (!selectedSourceId) {
        return { ok: false, error: 'Sélectionnez d’abord une source dans le Studio.' };
      }
      const target = activeScene.sources.find((s) => s.id === selectedSourceId);
      if (!target) {
        return { ok: false, error: 'Source sélectionnée introuvable dans la scène active.' };
      }
      handleUpdateSource(target.id, {
        videoFilters: { ...getVideoFilters(target.videoFilters), ...patch },
      });
      return { ok: true };
    },
    updateSourceFiltersById: (sourceId, patch) => {
      const target = activeScene.sources.find((s) => s.id === sourceId);
      if (!target) {
        return { ok: false, error: 'Source cible introuvable dans la scène active.' };
      }
      handleUpdateSource(target.id, {
        videoFilters: { ...getVideoFilters(target.videoFilters), ...patch },
      });
      return { ok: true };
    },
    listVideoDevices: () => devices.videoInputs,
    getActiveCameraHardware: (): CameraControlHardwareInfo => {
      const { source, track } = getActiveCameraTrack();
      if (!source || !track) {
        return {
          available: false,
          sourceId: source?.id ?? null,
          sourceName: source?.name ?? null,
          deviceLabel: null,
          facing: source?.facing ?? null,
          capabilities: {},
          settings: {},
        };
      }
      const caps = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
      const sets = (track.getSettings?.() ?? {}) as Record<string, unknown>;
      const numRange = (v: unknown) => {
        if (!v || typeof v !== 'object') return undefined;
        const r = v as { min?: number; max?: number; step?: number };
        if (typeof r.min !== 'number' || typeof r.max !== 'number') return undefined;
        return { min: r.min, max: r.max, step: typeof r.step === 'number' ? r.step : 0.1 };
      };
      return {
        available: true,
        sourceId: source.id,
        sourceName: source.name,
        deviceLabel: track.label || source.name,
        facing: source.facing ?? null,
        capabilities: {
          zoom: numRange(caps.zoom),
          focusMode: Array.isArray(caps.focusMode) ? (caps.focusMode as string[]) : undefined,
          focusDistance: numRange(caps.focusDistance),
          exposureMode: Array.isArray(caps.exposureMode) ? (caps.exposureMode as string[]) : undefined,
          exposureCompensation: numRange(caps.exposureCompensation),
          whiteBalanceMode: Array.isArray(caps.whiteBalanceMode)
            ? (caps.whiteBalanceMode as string[])
            : undefined,
          colorTemperature: numRange(caps.colorTemperature),
          torch: typeof caps.torch === 'boolean' ? caps.torch : undefined,
        },
        settings: {
          zoom: typeof sets.zoom === 'number' ? sets.zoom : undefined,
          focusMode: typeof sets.focusMode === 'string' ? sets.focusMode : undefined,
          focusDistance: typeof sets.focusDistance === 'number' ? sets.focusDistance : undefined,
          exposureMode: typeof sets.exposureMode === 'string' ? sets.exposureMode : undefined,
          exposureCompensation:
            typeof sets.exposureCompensation === 'number' ? sets.exposureCompensation : undefined,
          whiteBalanceMode:
            typeof sets.whiteBalanceMode === 'string' ? sets.whiteBalanceMode : undefined,
          colorTemperature:
            typeof sets.colorTemperature === 'number' ? sets.colorTemperature : undefined,
          torch: typeof sets.torch === 'boolean' ? sets.torch : undefined,
        },
      };
    },
    applyActiveCameraConstraints: async (patch) => {
      const { track } = getActiveCameraTrack();
      if (!track?.applyConstraints) {
        return { ok: false, error: 'Aucune piste vidéo active prenant en charge applyConstraints.' };
      }
      const cleanPatch = Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined)
      ) as MediaTrackConstraintSet;
      try {
        await track.applyConstraints({
          advanced: [cleanPatch],
        });
        return { ok: true };
      } catch (err) {
        try {
          await track.applyConstraints(cleanPatch);
          return { ok: true };
        } catch (err2) {
          return {
            ok: false,
            error:
              err2 instanceof Error
                ? err2.message
                : err instanceof Error
                ? err.message
                : 'Contrainte refusée par ce capteur.',
          };
        }
      }
    },
    getRecordingSettings: () => ({
      isRecording,
      isRecordingPaused,
      recordingSeconds,
      recordedBytes,
      recordingError,
      orientation,
      resolution,
      fps: fpsPreset,
      bitrate,
      selectedMimeType,
      supportedCodecs,
    }),
    updateRecordingSettings: (patch) => {
      if (isRecording) return;
      if (patch.orientation) setOrientation(patch.orientation);
      if (patch.resolution) setResolution(patch.resolution);
      if (patch.fps) setFpsPreset(patch.fps);
      if (patch.bitrate) setBitrate(patch.bitrate);
      if (patch.mimeType !== undefined) setSelectedMimeType(patch.mimeType);
    },
    toggleRecording: () => {
      handleToggleRecord();
    },
    togglePauseRecording: () => {
      handleTogglePauseRecord();
    },
    captureSnapshot: () => handleCaptureSnapshot(),
    getAllRecordings: () => recordedAssets,
    getReplayState: () => replayStatus,
    setReplayWindowSec: (sec) => {
      setReplayWindowSec(sec);
    },
    toggleReplayBuffer: () => {
      handleToggleReplayBuffer();
    },
    saveReplayClip: () => {
      handleSaveReplay();
    },
    getVideoRecordings: () => recordedAssets.filter((a) => a.kind === 'video'),
    getWifiCameras: () => remoteCameras,
    addWifiCameraToActiveScene: (cameraId) => {
      const cam = remoteCameras.find((c) => c.id === cameraId);
      if (cam) handleAddWifiCameraToActiveScene(cam);
    },
    getStreamConfig: () => streamConfig,
    getStreamState: () => streamState,
    updateStreamConfig: (patch) => {
      setStreamConfig((prev) => ({ ...prev, ...patch }));
    },
    setStreamPlatform: (platform) => {
      const preset = STREAM_PLATFORM_PRESETS.find((p) => p.id === platform);
      setStreamConfig((prev) => ({
        ...prev,
        platform,
        rtmpUrl: preset ? preset.ingestUrl : prev.rtmpUrl,
      }));
    },
    toggleStreaming: () => handleToggleStream(),
    getAvailableCommands: () => pluginManager.getCommands(),
    openPluginPanel: (pluginId) => {
      setRequestedPluginId(pluginId);
      setActiveTab('plugins');
    },
  };

  const pluginHostRef = useRef<PluginHostBridge>(liveHostSnapshot);
  pluginHostRef.current = liveHostSnapshot;

  const [pluginHostProxy] = useState<PluginHostBridge>(() => ({
    getScenes: () => pluginHostRef.current.getScenes(),
    getActiveScene: () => pluginHostRef.current.getActiveScene(),
    getProgramSceneId: () => pluginHostRef.current.getProgramSceneId(),
    getPreviewSceneId: () => pluginHostRef.current.getPreviewSceneId(),
    getSelectedSource: () => pluginHostRef.current.getSelectedSource(),
    selectScenePreview: (id) => pluginHostRef.current.selectScenePreview(id),
    takeSceneLive: (id) => pluginHostRef.current.takeSceneLive(id),
    addSourceToActiveScene: (src, opts) => pluginHostRef.current.addSourceToActiveScene(src, opts),
    updateSource: (id, patch) => pluginHostRef.current.updateSource(id, patch),
    deleteSource: (id) => pluginHostRef.current.deleteSource(id),
    moveSourceOrder: (id, delta) => pluginHostRef.current.moveSourceOrder(id, delta),
    selectSource: (id) => pluginHostRef.current.selectSource(id),
    loadSourceImageFile: (id, file) => pluginHostRef.current.loadSourceImageFile(id, file),
    loadSourceVideoFile: (id, file) => pluginHostRef.current.loadSourceVideoFile(id, file),
    loadNetworkStream: (src, url) => pluginHostRef.current.loadNetworkStream(src, url),
    startCameraSource: (src) => pluginHostRef.current.startCameraSource(src),
    openInspector: (tab) => pluginHostRef.current.openInspector(tab),
    openAppTab: (tab) => pluginHostRef.current.openAppTab(tab),
    openMultiview: () => pluginHostRef.current.openMultiview(),
    getMasterAudio: () => pluginHostRef.current.getMasterAudio(),
    getMasterAudioMetrics: () => pluginHostRef.current.getMasterAudioMetrics(),
    getMasterFrequencyData: () => pluginHostRef.current.getMasterFrequencyData(),
    getAudioSampleRate: () => pluginHostRef.current.getAudioSampleRate(),
    setMasterGain: (g) => pluginHostRef.current.setMasterGain(g),
    setMasterMuted: (m) => pluginHostRef.current.setMasterMuted(m),
    getMicFilters: () => pluginHostRef.current.getMicFilters(),
    updateMicFilters: (p) => pluginHostRef.current.updateMicFilters(p),
    startMicrophone: () => pluginHostRef.current.startMicrophone(),
    getTransitionConfig: () => pluginHostRef.current.getTransitionConfig(),
    updateTransitionConfig: (p) => pluginHostRef.current.updateTransitionConfig(p),
    triggerCut: () => pluginHostRef.current.triggerCut(),
    triggerTransition: () => pluginHostRef.current.triggerTransition(),
    setManualTransitionProgress: (p) => pluginHostRef.current.setManualTransitionProgress(p),
    canTransition: () => pluginHostRef.current.canTransition(),
    updateSelectedSourceFilters: (p) => pluginHostRef.current.updateSelectedSourceFilters(p),
    updateSourceFiltersById: (id, p) => pluginHostRef.current.updateSourceFiltersById(id, p),
    listVideoDevices: () => pluginHostRef.current.listVideoDevices(),
    getActiveCameraHardware: () => pluginHostRef.current.getActiveCameraHardware(),
    applyActiveCameraConstraints: (p) => pluginHostRef.current.applyActiveCameraConstraints(p),
    getRecordingSettings: () => pluginHostRef.current.getRecordingSettings(),
    updateRecordingSettings: (p) => pluginHostRef.current.updateRecordingSettings(p),
    toggleRecording: () => pluginHostRef.current.toggleRecording(),
    togglePauseRecording: () => pluginHostRef.current.togglePauseRecording(),
    captureSnapshot: () => pluginHostRef.current.captureSnapshot(),
    getAllRecordings: () => pluginHostRef.current.getAllRecordings(),
    getReplayState: () => pluginHostRef.current.getReplayState(),
    setReplayWindowSec: (s) => pluginHostRef.current.setReplayWindowSec(s),
    toggleReplayBuffer: () => pluginHostRef.current.toggleReplayBuffer(),
    saveReplayClip: () => pluginHostRef.current.saveReplayClip(),
    getVideoRecordings: () => pluginHostRef.current.getVideoRecordings(),
    getWifiCameras: () => pluginHostRef.current.getWifiCameras(),
    addWifiCameraToActiveScene: (id) => pluginHostRef.current.addWifiCameraToActiveScene(id),
    getStreamConfig: () => pluginHostRef.current.getStreamConfig(),
    getStreamState: () => pluginHostRef.current.getStreamState(),
    updateStreamConfig: (p) => pluginHostRef.current.updateStreamConfig(p),
    setStreamPlatform: (p) => pluginHostRef.current.setStreamPlatform(p),
    toggleStreaming: () => pluginHostRef.current.toggleStreaming(),
    getAvailableCommands: () => pluginHostRef.current.getAvailableCommands(),
    openPluginPanel: (id) => pluginHostRef.current.openPluginPanel(id),
  }));

  useEffect(() => {
    const unsubscribe = pluginManager.subscribe(() => {
      setPluginRevision((r) => r + 1);
    });
    pluginManager.attachHost(pluginHostProxy);
    return unsubscribe;
  }, [pluginManager, pluginHostProxy]);

  const pluginsActiveCount = pluginManager.getActiveCount();

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#0c0c12] text-[#f4f4f8]">
      {/* Top Broadcast Header */}
      <header className="safe-px flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#202032] bg-[#11111a] px-3 sm:px-4 land-short:h-10 land-short:gap-1.5">
        <div className="flex min-w-0 items-center gap-2.5 land-short:gap-1.5">
          <HeaderMenu
            activeTab={activeTab}
            studioMode={studioMode}
            inspectorOpen={inspectorOpen}
            inspectorTab={inspectorTab}
            isStreaming={isStreaming}
            recordingsCount={recordedAssets.length}
            wifiCamerasCount={remoteCameras.length}
            pluginsActiveCount={pluginsActiveCount}
            statsOpen={statsOpen}
            cloudSyncState={cloudSyncState}
            onSelectTab={handleSelectSidebarTab}
            onSelectMulticam={handleSelectMulticam}
            onOpenInspector={openInspectorAt}
            onToggleStats={() => setStatsOpen((v) => !v)}
            onOpenHotkeys={() => setHotkeysOpen(true)}
            onOpenCloudData={() => setCloudModalOpen(true)}
            onOpenTutorial={() => setTutorialOpen(true)}
          />
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7c3aed] shadow-[0_0_16px_rgba(124,58,237,0.45)] land-short:h-6 land-short:w-6 land-short:rounded-md">
            <Play className="h-4 w-4 fill-white text-white land-short:h-3 land-short:w-3" />
          </div>
          <span className="truncate text-[15px] font-bold tracking-tight text-white sm:text-[17px] land-short:text-[13px]">
            Studio Mobile
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 land-short:gap-1">
          {/* Real status pill */}
          {isLive ? (
            <button
              type="button"
              onClick={() => setActiveTab('stream')}
              className="flex items-center gap-1.5 rounded-full border border-[#22c55e]/30 bg-[#10291c] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#4ade80] transition-colors hover:bg-[#143524] sm:px-3 land-short:px-2 land-short:py-0.5 land-short:text-[10px]"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#22c55e] land-short:h-1.5 land-short:w-1.5" />
              EN DIRECT
            </button>
          ) : streamState.status === 'connecting' ? (
            <button
              type="button"
              onClick={() => setActiveTab('stream')}
              className="flex items-center gap-1.5 rounded-full border border-[#f59e0b]/35 bg-[#2a2010] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#fbbf24] sm:px-3 land-short:px-2 land-short:py-0.5 land-short:text-[10px]"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#f59e0b] land-short:h-1.5 land-short:w-1.5" />
              CONNEXION
            </button>
          ) : isRecording ? (
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide sm:px-3 land-short:px-2 land-short:py-0.5 land-short:text-[10px] ${
                isRecordingPaused
                  ? 'border-[#f59e0b]/40 bg-[#2a2010] text-[#fbbf24]'
                  : 'border-[#ef4444]/40 bg-[#2d1418] text-[#f87171]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full land-short:h-1.5 land-short:w-1.5 ${
                  isRecordingPaused ? 'bg-[#f59e0b]' : 'animate-pulse bg-[#ef4444]'
                }`}
              />
              {isRecordingPaused ? 'PAUSE' : 'REC'}
            </button>
          ) : (
            <span className="flex items-center gap-1.5 rounded-full border border-[#27273b] bg-[#181824] px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#9898b0] sm:px-3 land-short:px-2 land-short:py-0.5 land-short:text-[10px]">
              <span className="h-2 w-2 rounded-full bg-[#5b5b75] land-short:h-1.5 land-short:w-1.5" />
              <span className="hidden sm:inline">HORS LIGNE</span>
              <span className="sm:hidden">PRÊT</span>
            </span>
          )}

          {/* Real duration timer */}
          <span
            className={`hidden rounded-full border border-[#27273b] bg-[#181824] px-3 py-1 font-mono text-[12px] tabular-nums sm:inline-flex land-short:px-2 land-short:py-0.5 land-short:text-[10px] ${
              headerTimerSec > 0 ? 'text-white' : 'text-[#7c7c96]'
            }`}
          >
            {formatDuration(headerTimerSec)}
          </span>

          {/* Real resolution & FPS */}
          <span className="hidden rounded-full border border-[#27273b] bg-[#181824] px-3 py-1 text-[12px] font-medium tabular-nums text-[#e2e2f0] lg:inline-flex land-short:px-2 land-short:py-0.5 land-short:text-[10px]">
            {resolution} · {displayFps} FPS
          </span>

          {/* Measured bitrate when live, encoder target otherwise */}
          <span
            title={
              isLive
                ? 'Débit montant mesuré en temps réel'
                : 'Débit vidéo configuré pour l’encodage'
            }
            className="hidden items-center gap-1 rounded-full border border-[#27273b] bg-[#181824] px-3 py-1 text-[12px] font-medium tabular-nums text-[#e2e2f0] md:inline-flex land-short:px-2 land-short:py-0.5 land-short:text-[10px]"
          >
            <Upload
              className={`h-3.5 w-3.5 land-short:h-3 land-short:w-3 ${
                isLive || isRecording ? 'text-[#22c55e]' : 'text-[#7c7c96]'
              }`}
            />
            {headerBitrateMbps} Mbps
          </span>

          {/* Real battery readout via Battery Status API — hidden if unsupported */}
          {batteryInfo !== null && (
            <span
              title="Niveau de batterie réel de l’appareil"
              className="hidden items-center gap-1.5 rounded-full border border-[#27273b] bg-[#181824] px-2.5 py-1 text-[12px] font-medium tabular-nums text-[#e2e2f0] sm:inline-flex land-short:px-2 land-short:py-0.5 land-short:text-[10px]"
            >
              {batteryInfo.charging ? (
                <BatteryCharging className="h-4 w-4 text-[#22c55e] land-short:h-3 land-short:w-3" />
              ) : (
                <Battery
                  className={`h-4 w-4 land-short:h-3 land-short:w-3 ${
                    batteryInfo.level <= 20 ? 'text-[#ef4444]' : 'text-[#22c55e]'
                  }`}
                />
              )}
              {batteryInfo.level}%
            </span>
          )}

          {/* Settings button */}
          <button
            type="button"
            onClick={() => openInspectorAt('base')}
            aria-label="Réglages vidéo et encodeur"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#27273b] bg-[#181824] text-[#b4b4cc] transition-colors hover:border-[#7c3aed]/60 hover:bg-[#202033] hover:text-white land-short:h-7 land-short:w-7"
          >
            <Settings className="h-4 w-4 land-short:h-3.5 land-short:w-3.5" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Keep StudioWorkspace mounted so active WebGL rendering, recording & live streaming survive tab switches */}
        <div className={activeTab === 'studio' ? 'flex min-h-0 min-w-0 flex-1 flex-col' : 'hidden'}>
          <StudioWorkspace
            canvasRef={canvasRef}
            studioMode={studioMode}
            onSelectStudioMode={setStudioMode}
            inspectorOpen={inspectorOpen}
            inspectorTab={inspectorTab}
            onSetInspectorOpen={setInspectorOpen}
            onSetInspectorTab={setInspectorTab}
            collections={collections}
            activeCollection={activeCollection}
            programScene={programScene}
            previewScene={previewScene}
            previewSourceSceneId={basePreviewScene.id}
            previewDirty={previewDirty}
            canTransition={canTransition}
            onSyncPreviewFromProgram={handleSyncPreviewFromProgram}
            onResetPreviewDraft={handleResetPreviewDraft}
            editableScene={activeScene}
            selectedSourceId={selectedSourceId}
            showTestCard={showTestCard}
            showGuides={showGuides}
            orientation={orientation}
            resolution={resolution}
            outputWidth={outputWidth}
            outputHeight={outputHeight}
            fpsPreset={fpsPreset}
            measuredFps={measuredFps}
            bitrate={bitrate}
            supportedCodecs={supportedCodecs}
            selectedMimeType={selectedMimeType}
            devices={devices}
            selectedAudioDeviceId={selectedAudioDeviceId}
            audioActive={audioActive}
            audioMuted={audioMuted}
            audioGain={audioGain}
            testToneEnabled={testToneEnabled}
            audioMetrics={audioMetrics}
            audioSampleRate={audioSampleRate}
            mixerTracks={mixerTracks}
            glRendererName={glRendererName}
            isRecording={isRecording}
            isRecordingPaused={isRecordingPaused}
            recordingSeconds={recordingSeconds}
            recordedBytes={recordedBytes}
            recordingError={recordingError}
            snapshotFeedback={snapshotFeedback}
            screenCaptureNotice={screenCaptureNotice}
            onDismissScreenCaptureNotice={() => setScreenCaptureNotice(null)}
            onQuickScreenCapture={handleQuickScreenCapture}
            replayStatus={replayStatus}
            replayWindowSec={replayWindowSec}
            onChangeReplayWindow={setReplayWindowSec}
            onToggleReplayBuffer={handleToggleReplayBuffer}
            onSaveReplay={handleSaveReplay}
            onTogglePauseRecord={handleTogglePauseRecord}
            streamConfig={streamConfig}
            streamState={streamState}
            onOpenStreamTab={() => setActiveTab('stream')}
            onOpenMixerTab={() => setActiveTab('mixer')}
            onOpenWifiMulticam={() => setActiveTab('multicam')}
            wifiCamerasCount={remoteCameras.length}
            onOpenPlugins={() => setActiveTab('plugins')}
            pluginsActiveCount={pluginsActiveCount}
            onToggleTrackMute={handleToggleTrackMute}
            onChangeTrackVolume={handleChangeTrackVolume}
            transitionConfig={transitionConfig}
            hasCustomStinger={hasCustomStinger}
            onUpdateTransitionConfig={(patch) =>
              setTransitionConfig((prev) => ({ ...prev, ...patch }))
            }
            onTriggerCut={handleTriggerCut}
            onTriggerTransition={handleTriggerTransition}
            onTakeSceneDirect={handleTakeSceneDirect}
            onLoadLumaMask={(file) => void handleLoadLumaMask(file)}
            onLoadStingerVideo={(file) => void handleLoadStingerVideo(file)}
            onClearStingerVideo={handleClearStingerVideo}
          onRegisterPreviewCanvas={handleRegisterPreviewCanvas}
          onRegisterMultiviewCanvas={handleRegisterMultiviewCanvas}
          onSelectCollection={(id) => {
            setActiveCollectionId(id);
            const col = collections.find((c) => c.id === id);
            if (col) {
              setPreviewSceneId(col.scenes[1]?.id ?? col.activeSceneId);
            }
            setPreviewDirty(false);
            setPreviewDraft(null);
            setSelectedSourceId(null);
          }}
          onCreateCollection={handleCreateCollection}
          onRenameCollection={handleRenameCollection}
          onDuplicateCollection={handleDuplicateCollection}
          onDeleteCollection={handleDeleteCollection}
          onSelectScene={handleSelectScene}
          onCreateScene={handleCreateScene}
          onRenameScene={handleRenameScene}
          onDuplicateScene={handleDuplicateScene}
          onDeleteScene={handleDeleteScene}
          onMoveScene={handleMoveScene}
          onSelectSource={setSelectedSourceId}
          onOpenAddSource={() => setAddSourceOpen(true)}
          onUpdateSource={handleUpdateSource}
          onUpdateTransform={handleUpdateTransform}
          onDuplicateSource={handleDuplicateSource}
          onDeleteSource={handleDeleteSource}
          onMoveSourceOrder={handleMoveSourceOrder}
          onRefreshDevices={() => void refreshDevices()}
          onStartCameraSource={(src) => void handleStartCameraSource(src)}
          onStopMediaSource={handleStopMediaSource}
          onStartScreenCapture={(src, audioOnly, surface) =>
            void handleStartScreenCapture(src, audioOnly, surface)
          }
          onLoadImageFile={(id, file) => void handleLoadImageFile(id, file)}
          onLoadSlideshowFiles={(id, files) => void handleLoadSlideshowFiles(id, files)}
          onSlideshowStep={handleSlideshowStep}
          onLoadVideoFile={(id, file) => void handleLoadVideoFile(id, file)}
          onLoadAudioFile={(id, file) => void handleLoadAudioFile(id, file)}
          onToggleMediaPlay={handleToggleMediaPlay}
          onLoadNetworkStream={(src, url) => void handleLoadNetworkStream(src, url)}
          onLoadLutFile={handleLoadSourceLut}
          onClearLutFile={handleClearSourceLut}
          onLoadMaskFile={handleLoadSourceMask}
          onClearMaskFile={handleClearSourceMask}
          onToggleTestCard={() => setShowTestCard((v) => !v)}
          onToggleGuides={() => setShowGuides((v) => !v)}
          onSelectOrientation={setOrientation}
          onSelectResolution={setResolution}
          onSelectFps={setFpsPreset}
          onSelectBitrate={setBitrate}
          onSelectMimeType={setSelectedMimeType}
          onSelectAudioDevice={(id) => {
            setSelectedAudioDeviceId(id);
            void ensureMicAttached(id || undefined);
          }}
          onToggleMicMute={() => setAudioMuted((v) => !v)}
          onChangeMicGain={setAudioGain}
          onToggleTestTone={() => void handleToggleTestTone()}
          onToggleRecord={handleToggleRecord}
          onCaptureSnapshot={() => void handleCaptureSnapshot()}
        />
      </div>

      {activeTab === 'multicam' && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#0c0c12]">
          <MulticamWifiView
            roomId={multicamRoomId}
            signalConnected={multicamSignalConnected}
            signalError={multicamSignalError}
            cameras={remoteCameras}
            onRegenerateRoom={handleRegenerateMulticamRoom}
            onPreviewCamera={handlePreviewWifiCamera}
            onTakeCameraLive={handleTakeWifiCameraLive}
            onAddCameraToActiveScene={handleAddWifiCameraToActiveScene}
            onCameraCommand={handleWifiCameraCommand}
            onBackToStudio={() => setActiveTab('studio')}
          />
        </div>
      )}

      {activeTab === 'mixer' && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#0c0c12]">
          <AudioMixerView
            tracks={mixerTracks}
            masterMetrics={audioMetrics}
            masterGain={audioGain}
            masterMuted={audioMuted}
            micActive={micActive}
            testToneEnabled={testToneEnabled}
            audioSampleRate={audioSampleRate}
            audioOutputs={devices.audioOutputs}
            selectedAudioOutputId={selectedAudioOutputId}
            masterMonitorEnabled={masterMonitorEnabled}
            outputRoutingSupported={audioRoutingCaps.supported}
            canPickAudioOutput={audioRoutingCaps.canSelectPrompt}
            audioOutputError={audioOutputError}
            onStartMic={() => void ensureMicAttached(selectedAudioDeviceId || undefined)}
            onToggleTestTone={() => void handleToggleTestTone()}
            onChangeMasterGain={setAudioGain}
            onToggleMasterMute={() => setAudioMuted((v) => !v)}
            onToggleMasterMonitor={handleToggleMasterMonitor}
            onSelectAudioOutput={(id) => void handleSelectAudioOutput(id)}
            onPickAudioOutput={() => void handlePickAudioOutput()}
            onRefreshDevices={() => void refreshDevices()}
            onUpdateTrackSettings={handleUpdateTrackSettings}
            onUpdateTrackFilters={handleUpdateTrackFilters}
          />
        </div>
      )}

      {activeTab === 'stream' && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#0c0c12]">
          <StreamingView
            config={streamConfig}
            state={streamState}
            outputWidth={outputWidth}
            outputHeight={outputHeight}
            fps={fpsPreset}
            onChangeConfig={(patch) => setStreamConfig((prev) => ({ ...prev, ...patch }))}
            onToggleStream={() => void handleToggleStream()}
          />
        </div>
      )}

      {activeTab === 'recordings' && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#0c0c12]">
          <RecordingsView
            assets={recordedAssets}
            autoSaveToDevice={autoSaveToDevice}
            outputFolder={outputFolder}
            folderPickerSupported={folderPickerSupported}
            folderFeedback={folderFeedback}
            onToggleAutoSave={handleToggleAutoSave}
            onPickOutputFolder={() => void handlePickOutputFolder()}
            onResetOutputFolder={() => void handleResetOutputFolder()}
            onDelete={handleDeleteAsset}
            onUpdateNotes={handleUpdateAssetNotes}
            onGoToStudio={() => setActiveTab('studio')}
          />
        </div>
      )}

      {activeTab === 'plugins' && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#0c0c12]">
          <PluginsView
            manager={pluginManager}
            host={pluginHostProxy}
            revision={pluginRevision}
            requestedPluginId={requestedPluginId}
            onClearRequestedPlugin={() => setRequestedPluginId(null)}
            onBackToStudio={() => setActiveTab('studio')}
          />
        </div>
      )}

      {activeTab === 'android' && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#0c0c12]">
          <AndroidProjectView />
        </div>
      )}
      </div>

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectSidebarTab}
        recordingsCount={recordedAssets.length}
        isStreaming={isStreaming}
      />

      <AddSourceModal
        open={addSourceOpen}
        onClose={() => setAddSourceOpen(false)}
        onAdd={handleAddSource}
      />

      <StatsDock
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        measuredFps={measuredFps}
        targetFps={fpsPreset}
        outputWidth={outputWidth}
        outputHeight={outputHeight}
        isRecording={isRecording}
        isRecordingPaused={isRecordingPaused}
        recordingSeconds={recordingSeconds}
        recordedBytes={recordedBytes}
        replayStatus={replayStatus}
        streamState={streamState}
        scenesCount={activeCollection.scenes.length}
        sourcesCount={programScene.sources.length}
        glRendererName={glRendererName}
      />

      <HotkeysModal
        open={hotkeysOpen}
        enabled={hotkeysEnabled}
        onToggleEnabled={() => setHotkeysEnabled((v) => !v)}
        onClose={() => setHotkeysOpen(false)}
      />

      <CloudDataModal
        open={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        user={firebaseUser}
        authReady={authReady}
        syncState={cloudSyncState}
        syncError={cloudSyncError}
        lastSyncedAtMs={lastSyncedAtMs}
        collectionsCount={collections.length}
        recordingsLocalCount={recordedAssets.filter((a) => Boolean(a.url)).length}
        recordingsCloudCount={
          recordedAssets.filter((a) => a.storageState === 'synced' || a.storageState === 'cloud_only')
            .length
        }
        changelog={changelog}
        onSignIn={handleCloudSignIn}
        onOpenEmailAuth={handleOpenEmailAuth}
        onResendVerification={handleResendVerification}
        onRefreshVerification={handleRefreshVerification}
        onSignOut={handleCloudSignOut}
        onSaveNow={handleCloudSaveNow}
        onReloadFromCloud={handleReloadFromCloud}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onDeleteLogEntry={handleDeleteLogEntry}
      />

      {!authReady && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#09090f]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7c3aed] shadow-[0_0_28px_rgba(124,58,237,0.45)]">
            <Play className="h-6 w-6 fill-white text-white" />
          </div>
          <p className="text-xs font-medium text-[#9898b0]">Chargement de Studio Mobile…</p>
        </div>
      )}

      {showAuthScreen && (
        <AuthOnboardingScreen
          onAuthenticated={handleAuthSuccess}
          onContinueLocal={handleContinueLocal}
        />
      )}

      <StudioTutorialOverlay
        open={!showAuthScreen && tutorialOpen}
        userName={firebaseUser?.displayName ?? null}
        needsEmailVerification={Boolean(firebaseUser && !firebaseUser.emailVerified)}
        onResendVerification={firebaseUser ? handleResendVerification : undefined}
        onFinish={handleFinishTutorial}
      />
    </div>
  );
}
