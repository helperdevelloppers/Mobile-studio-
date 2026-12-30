import type { AudioFilterChain } from '../types/audio';
import type { SceneItem, StudioSource } from '../types/scenes';
import type { StreamConfig, StreamPlatformId, StreamRuntimeState } from '../types/streaming';
import type {
  AudioMetrics,
  BitratePreset,
  CodecOption,
  FrameRatePreset,
  RecordedAsset,
  ResolutionPreset,
  VideoOrientation,
} from '../types/studio';
import type { TransitionConfig, TransitionType } from '../types/transitions';
import type { VideoFilterChain } from '../types/videoFilters';
import type { RemoteCameraLive } from '../types/multicam';

export const APP_PLUGIN_API_VERSION = '2.1.0';

export type PluginCategory =
  | 'audio'
  | 'transitions'
  | 'graphics'
  | 'multicam'
  | 'replay'
  | 'video_filters'
  | 'streaming'
  | 'camera'
  | 'recording'
  | 'subtitles'
  | 'network'
  | 'deck'
  | 'utility';

export type PluginPermission =
  | 'scenes:read'
  | 'scenes:write'
  | 'sources:read'
  | 'sources:write'
  | 'audio:read'
  | 'audio:write'
  | 'transitions:control'
  | 'filters:write'
  | 'replay:control'
  | 'streaming:read'
  | 'streaming:configure'
  | 'camera:control'
  | 'recording:control'
  | 'commands:register'
  | 'ui:panel';

export type PluginPricingTier = 'free' | 'pro';

export type PluginStatus =
  | 'available'
  | 'installed'
  | 'active'
  | 'disabled'
  | 'error'
  | 'incompatible';

export interface PluginCommandDefinition {
  id: string;
  label: string;
  description: string;
  shortcut?: string;
}

export interface PluginManifest {
  id: string;
  name: string;
  description: string;
  author: string;
  version: string;
  latestVersion?: string;
  minAppVersion: string;
  maxAppVersion?: string;
  category: PluginCategory;
  permissions: PluginPermission[];
  entry: string;
  files?: string[];
  pricing?: PluginPricingTier;
  priceLabel?: string;
  tags?: string[];
  screenshots?: { title: string; caption: string; accent: string }[];
  commands?: PluginCommandDefinition[];
  releaseNotes?: string;
  /** True for official built-in modules compiled into Studio Mobile */
  builtin?: boolean;
  /** Optional declarative presets imported safely from external ZIP/JSON plugins */
  declarativePresets?: {
    id: string;
    label: string;
    kind: 'filter' | 'transition' | 'graphics_text' | 'audio';
    payload: Record<string, string | number | boolean>;
  }[];
}

export interface PluginSecurityReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  isolatedScripts: string[];
  grantedPermissions: PluginPermission[];
  inspectedFiles: string[];
}

export interface PluginRecord {
  manifest: PluginManifest;
  source: 'builtin' | 'external';
  installed: boolean;
  enabled: boolean;
  installedVersion: string | null;
  availableUpdate: string | null;
  compatible: boolean;
  compatibilityReason: string | null;
  lastError: string | null;
  grantedPermissions: PluginPermission[];
  securityWarnings: string[];
  isolatedScripts: string[];
  installedAtMs: number | null;
  updatedAtMs: number | null;
}

export interface PersistedPluginState {
  id: string;
  installed: boolean;
  enabled: boolean;
  installedVersion: string;
  grantedPermissions: PluginPermission[];
  installedAtMs: number;
  updatedAtMs: number;
  source: 'builtin' | 'external';
  externalManifest?: PluginManifest;
  securityWarnings?: string[];
  isolatedScripts?: string[];
  config?: Record<string, unknown>;
}

export interface CameraControlHardwareInfo {
  available: boolean;
  sourceId: string | null;
  sourceName: string | null;
  deviceLabel: string | null;
  facing: 'user' | 'environment' | null;
  capabilities: {
    zoom?: { min: number; max: number; step: number };
    focusMode?: string[];
    focusDistance?: { min: number; max: number; step: number };
    exposureMode?: string[];
    exposureCompensation?: { min: number; max: number; step: number };
    whiteBalanceMode?: string[];
    colorTemperature?: { min: number; max: number; step: number };
    torch?: boolean;
  };
  settings: {
    zoom?: number;
    focusMode?: string;
    focusDistance?: number;
    exposureMode?: string;
    exposureCompensation?: number;
    whiteBalanceMode?: string;
    colorTemperature?: number;
    torch?: boolean;
  };
}

export interface RecordingSettingsSnapshot {
  isRecording: boolean;
  isRecordingPaused: boolean;
  recordingSeconds: number;
  recordedBytes: number;
  recordingError: string | null;
  orientation: VideoOrientation;
  resolution: ResolutionPreset;
  fps: FrameRatePreset;
  bitrate: BitratePreset;
  selectedMimeType: string;
  supportedCodecs: CodecOption[];
}

export interface PluginHostBridge {
  // Scenes & Sources
  getScenes: () => SceneItem[];
  getActiveScene: () => SceneItem;
  getProgramSceneId: () => string;
  getPreviewSceneId: () => string;
  getSelectedSource: () => StudioSource | null;
  selectScenePreview: (sceneId: string) => void;
  takeSceneLive: (sceneId: string) => void;
  addSourceToActiveScene: (source: StudioSource, options?: { sendToBack?: boolean }) => void;
  updateSource: (sourceId: string, patch: Partial<StudioSource>) => void;
  deleteSource: (sourceId: string) => void;
  moveSourceOrder: (sourceId: string, delta: -1 | 1) => void;
  selectSource: (sourceId: string | null) => void;
  loadSourceImageFile: (sourceId: string, file: File) => Promise<void>;
  loadSourceVideoFile: (sourceId: string, file: File) => Promise<void>;
  loadNetworkStream: (source: StudioSource, url: string) => Promise<void>;
  startCameraSource: (source: StudioSource) => Promise<void>;
  openInspector: (tab: 'scenes' | 'sources' | 'regie' | 'base') => void;
  openAppTab: (tab: 'studio' | 'multicam' | 'mixer' | 'stream' | 'recordings' | 'android' | 'plugins') => void;
  openMultiview: () => void;

  // Audio
  getMasterAudio: () => { gain: number; muted: boolean; micActive: boolean; testToneEnabled: boolean };
  getMasterAudioMetrics: () => AudioMetrics;
  getMasterFrequencyData: () => Uint8Array | null;
  getAudioSampleRate: () => number | null;
  setMasterGain: (gain: number) => void;
  setMasterMuted: (muted: boolean) => void;
  getMicFilters: () => AudioFilterChain | null;
  updateMicFilters: (patch: Partial<AudioFilterChain>) => void;
  startMicrophone: () => Promise<void>;

  // Transitions
  getTransitionConfig: () => TransitionConfig;
  updateTransitionConfig: (patch: Partial<TransitionConfig>) => void;
  triggerCut: () => void;
  triggerTransition: () => void;
  setManualTransitionProgress: (progress: number) => void;
  canTransition: () => boolean;

  // Video Filters
  updateSelectedSourceFilters: (patch: Partial<VideoFilterChain>) => { ok: boolean; error?: string };
  updateSourceFiltersById: (sourceId: string, patch: Partial<VideoFilterChain>) => { ok: boolean; error?: string };

  // Camera Hardware Control
  listVideoDevices: () => MediaDeviceInfo[];
  getActiveCameraHardware: () => CameraControlHardwareInfo;
  applyActiveCameraConstraints: (patch: {
    zoom?: number;
    focusMode?: string;
    focusDistance?: number;
    exposureMode?: string;
    exposureCompensation?: number;
    whiteBalanceMode?: string;
    colorTemperature?: number;
    torch?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;

  // Recording
  getRecordingSettings: () => RecordingSettingsSnapshot;
  updateRecordingSettings: (patch: {
    orientation?: VideoOrientation;
    resolution?: ResolutionPreset;
    fps?: FrameRatePreset;
    bitrate?: BitratePreset;
    mimeType?: string;
  }) => void;
  toggleRecording: () => void;
  togglePauseRecording: () => void;
  captureSnapshot: () => Promise<void>;
  getAllRecordings: () => RecordedAsset[];

  // Replay
  getReplayState: () => { active: boolean; windowSec: number; bufferedSec: number; bufferedBytes: number; error: string | null };
  setReplayWindowSec: (sec: number) => void;
  toggleReplayBuffer: () => void;
  saveReplayClip: () => void;
  getVideoRecordings: () => RecordedAsset[];

  // Multicam Wi-Fi
  getWifiCameras: () => RemoteCameraLive[];
  addWifiCameraToActiveScene: (cameraId: string) => void;

  // Streaming
  getStreamConfig: () => StreamConfig;
  getStreamState: () => StreamRuntimeState;
  updateStreamConfig: (patch: Partial<StreamConfig>) => void;
  setStreamPlatform: (platform: StreamPlatformId) => void;
  toggleStreaming: () => Promise<void>;

  // Commands & Plugins navigation
  getAvailableCommands: () => RegisteredCommandRuntime[];
  openPluginPanel: (pluginId: string) => void;
}

export interface StudioPluginPanelProps {
  api: ScopedPluginAPI;
  host: PluginHostBridge;
  manifest: PluginManifest;
}

export interface RegisteredCommandRuntime {
  pluginId: string;
  id: string;
  label: string;
  description: string;
  shortcut?: string;
  run: () => { ok: boolean; message: string };
}

export interface StudioPluginModule {
  manifest: PluginManifest;
  activate?: (api: ScopedPluginAPI) => void;
  deactivate?: () => void;
  PanelComponent?: import('react').ComponentType<StudioPluginPanelProps>;
}

export interface ScopedPluginAPI {
  readonly pluginId: string;
  readonly apiVersion: string;
  readonly permissions: ReadonlySet<PluginPermission>;
  hasPermission: (permission: PluginPermission) => boolean;
  registerCommand: (
    command: PluginCommandDefinition,
    handler: () => { ok: boolean; message: string }
  ) => void;
  getRegisteredCommands: () => RegisteredCommandRuntime[];
  getScenesSafe: () => { ok: boolean; scenes: SceneItem[]; error?: string };
  getActiveSourceSafe: () => { ok: boolean; source: StudioSource | null; error?: string };
  addGraphicsSourceSafe: (source: StudioSource, options?: { sendToBack?: boolean }) => { ok: boolean; error?: string };
  updateSourceSafe: (sourceId: string, patch: Partial<StudioSource>) => { ok: boolean; error?: string };
  updateFiltersSafe: (patch: Partial<VideoFilterChain>) => { ok: boolean; error?: string };
  updateSourceFiltersByIdSafe: (sourceId: string, patch: Partial<VideoFilterChain>) => { ok: boolean; error?: string };
  updateTransitionSafe: (patch: Partial<TransitionConfig>) => { ok: boolean; error?: string };
  setTransitionTypeSafe: (type: TransitionType) => { ok: boolean; error?: string };
  triggerCutSafe: () => { ok: boolean; error?: string };
  triggerTransitionSafe: () => { ok: boolean; error?: string };
  updateMicFiltersSafe: (patch: Partial<AudioFilterChain>) => { ok: boolean; error?: string };
  setMasterVolumeSafe: (gain: number) => { ok: boolean; error?: string };
  setMasterMutedSafe: (muted: boolean) => { ok: boolean; error?: string };
  configureStreamSafe: (patch: Partial<StreamConfig>) => { ok: boolean; error?: string };
  controlReplaySafe: (action: 'toggle' | 'save') => { ok: boolean; error?: string };
  controlRecordingSafe: (action: 'toggle' | 'pause' | 'snapshot') => { ok: boolean; error?: string };
  applyCameraConstraintsSafe: (patch: {
    zoom?: number;
    focusMode?: string;
    focusDistance?: number;
    exposureMode?: string;
    exposureCompensation?: number;
    whiteBalanceMode?: string;
    colorTemperature?: number;
    torch?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  getConfig: <T extends Record<string, unknown>>(defaults: T) => T;
  saveConfig: <T extends Record<string, unknown>>(next: T) => void;
  reportCriticalError: (message: string) => void;
  logNotice: (message: string) => void;
}
