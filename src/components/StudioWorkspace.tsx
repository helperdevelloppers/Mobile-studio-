import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Copy,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  Globe,
  Headphones,
  Image as ImageIcon,
  Layers,
  Lock,
  Mic,
  Minus,
  MonitorUp,
  Music,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  Puzzle,
  QrCode,
  Radio,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Settings,
  Square,
  Trash2,
  Type,
  Unlock,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type { ReplayBufferStatus } from '../engine/ReplayBufferEngine';
import type { MixerTrackInfo } from '../types/audio';
import {
  getSourceTypeLabel,
  type SceneCollection,
  type SceneItem,
  type SourceTransform,
  type SourceType,
  type StudioSource,
} from '../types/scenes';
import type { StreamConfig, StreamRuntimeState } from '../types/streaming';
import type {
  AudioMetrics,
  BitratePreset,
  CodecOption,
  FrameRatePreset,
  ResolutionPreset,
  StudioDeviceList,
  VideoOrientation,
} from '../types/studio';
import { BITRATE_PRESETS, RESOLUTION_PRESETS } from '../types/studio';
import {
  TRANSITION_CATALOG,
  type StudioMode,
  type TransitionConfig,
  type TransitionType,
} from '../types/transitions';
import { formatDuration } from '../engine/codecSupport';
import { CanvasTransformOverlay } from './CanvasTransformOverlay';
import { LedVuBar } from './LedVuBar';
import { SourceInspector } from './SourceInspector';
import { TransitionPanel } from './TransitionPanel';
import { VuMeter } from './VuMeter';

export type InspectorTab = 'scenes' | 'sources' | 'regie' | 'base';

interface StudioWorkspaceProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  studioMode: StudioMode;
  onSelectStudioMode: (mode: StudioMode) => void;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  onSetInspectorOpen: (open: boolean) => void;
  onSetInspectorTab: (tab: InspectorTab) => void;
  collections: SceneCollection[];
  activeCollection: SceneCollection;
  programScene: SceneItem;
  previewScene: SceneItem;
  previewSourceSceneId: string;
  previewDirty: boolean;
  canTransition: boolean;
  onSyncPreviewFromProgram: () => void;
  onResetPreviewDraft: () => void;
  editableScene: SceneItem;
  selectedSourceId: string | null;
  showTestCard: boolean;
  showGuides: boolean;
  orientation: VideoOrientation;
  resolution: ResolutionPreset;
  outputWidth: number;
  outputHeight: number;
  fpsPreset: FrameRatePreset;
  measuredFps: number;
  bitrate: BitratePreset;
  supportedCodecs: CodecOption[];
  selectedMimeType: string;
  devices: StudioDeviceList;
  selectedAudioDeviceId: string;
  audioActive: boolean;
  audioMuted: boolean;
  audioGain: number;
  testToneEnabled: boolean;
  audioMetrics: AudioMetrics;
  audioSampleRate: number | null;
  mixerTracks: MixerTrackInfo[];
  glRendererName: string;
  isRecording: boolean;
  isRecordingPaused: boolean;
  recordingSeconds: number;
  recordedBytes: number;
  recordingError: string | null;
  snapshotFeedback: string | null;
  screenCaptureNotice?: string | null;
  onDismissScreenCaptureNotice?: () => void;
  onQuickScreenCapture: () => void;
  replayStatus: ReplayBufferStatus;
  replayWindowSec: number;
  onChangeReplayWindow: (sec: number) => void;
  onToggleReplayBuffer: () => void;
  onSaveReplay: () => void;
  onTogglePauseRecord: () => void;
  streamConfig: StreamConfig;
  streamState: StreamRuntimeState;
  onOpenStreamTab: () => void;
  onOpenMixerTab: () => void;
  onOpenWifiMulticam?: () => void;
  wifiCamerasCount?: number;
  onOpenPlugins?: () => void;
  pluginsActiveCount?: number;
  onToggleTrackMute: (trackId: string) => void;
  onChangeTrackVolume: (trackId: string, volume: number) => void;
  // Transition / Régie props
  transitionConfig: TransitionConfig;
  hasCustomStinger: boolean;
  onUpdateTransitionConfig: (patch: Partial<TransitionConfig>) => void;
  onTriggerCut: () => void;
  onTriggerTransition: () => void;
  onTakeSceneDirect: (sceneId: string) => void;
  onLoadLumaMask: (file: File) => void;
  onLoadStingerVideo: (file: File) => void;
  onClearStingerVideo: () => void;
  onRegisterPreviewCanvas: (canvas: HTMLCanvasElement | null) => void;
  onRegisterMultiviewCanvas: (sceneId: string, canvas: HTMLCanvasElement | null) => void;
  // Collection actions
  onSelectCollection: (id: string) => void;
  onCreateCollection: (name: string) => void;
  onRenameCollection: (id: string, name: string) => void;
  onDuplicateCollection: (id: string) => void;
  onDeleteCollection: (id: string) => void;
  // Scene actions
  onSelectScene: (id: string) => void;
  onCreateScene: () => void;
  onRenameScene: (id: string, name: string) => void;
  onDuplicateScene: (id: string) => void;
  onDeleteScene: (id: string) => void;
  onMoveScene: (id: string, delta: -1 | 1) => void;
  // Source actions
  onSelectSource: (id: string | null) => void;
  onOpenAddSource: () => void;
  onUpdateSource: (id: string, patch: Partial<StudioSource>) => void;
  onUpdateTransform: (id: string, patch: Partial<SourceTransform>) => void;
  onDuplicateSource: (id: string) => void;
  onDeleteSource: (id: string) => void;
  onMoveSourceOrder: (id: string, delta: -1 | 1) => void;
  // Live source runtime actions
  onRefreshDevices: () => void;
  onStartCameraSource: (source: StudioSource) => void;
  onStopMediaSource: (sourceId: string) => void;
  onStartScreenCapture: (
    source: StudioSource,
    audioOnly: boolean,
    preferredSurface?: 'monitor' | 'window' | 'browser'
  ) => void;
  onLoadImageFile: (sourceId: string, file: File) => void;
  onLoadSlideshowFiles: (sourceId: string, files: File[]) => void;
  onSlideshowStep: (sourceId: string, delta: number) => void;
  onLoadVideoFile: (sourceId: string, file: File) => void;
  onLoadAudioFile: (sourceId: string, file: File) => void;
  onToggleMediaPlay: (source: StudioSource) => void;
  onLoadNetworkStream: (source: StudioSource, url: string) => void;
  onLoadLutFile: (sourceId: string, file: File) => Promise<{ size: number }>;
  onClearLutFile: (sourceId: string) => void;
  onLoadMaskFile: (sourceId: string, file: File) => Promise<void>;
  onClearMaskFile: (sourceId: string) => void;
  // Base Step 1 controls
  onToggleTestCard: () => void;
  onToggleGuides: () => void;
  onSelectOrientation: (orientation: VideoOrientation) => void;
  onSelectResolution: (res: ResolutionPreset) => void;
  onSelectFps: (fps: FrameRatePreset) => void;
  onSelectBitrate: (bitrate: BitratePreset) => void;
  onSelectMimeType: (mimeType: string) => void;
  onSelectAudioDevice: (deviceId: string) => void;
  onToggleMicMute: () => void;
  onChangeMicGain: (gain: number) => void;
  onToggleTestTone: () => void;
  onToggleRecord: () => void;
  onCaptureSnapshot: () => void;
}

const SOURCE_ICON_MAP: Record<SourceType, typeof Camera> = {
  camera: Camera,
  uvc_camera: Camera,
  image: ImageIcon,
  slideshow: ImageIcon,
  video: Film,
  audio: Music,
  text: Type,
  color: Palette,
  browser: Globe,
  screen: MonitorUp,
  internal_audio: Headphones,
  network_stream: Wifi,
  group: Layers,
  nested_scene: Layers,
};

const QUICK_TRANSITIONS: { type: TransitionType; label: string }[] = [
  { type: 'cut', label: 'Cut' },
  { type: 'fade', label: 'Fondu' },
  { type: 'wipe', label: 'Wipe' },
  { type: 'slide', label: 'Glisse' },
  { type: 'luma_wipe', label: 'Luma' },
  { type: 'stinger', label: 'Stinger' },
];

const DURATION_PRESETS = [300, 500, 1000, 1500, 2000, 3000];

function linearToDbLabel(linear: number, muted: boolean): string {
  if (muted || linear <= 0.001) return '−∞ dB';
  const db = 20 * Math.log10(linear);
  return `${db >= 0 ? '' : ''}${db.toFixed(1)} dB`;
}

/** Live mini-monitor canvas registered into SceneCompositor */
function LiveSceneCanvas({
  sceneId,
  onRegister,
  className,
}: {
  sceneId: string;
  onRegister: (sceneId: string, canvas: HTMLCanvasElement | null) => void;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    onRegister(sceneId, ref.current);
    return () => onRegister(sceneId, null);
  }, [sceneId, onRegister]);
  return <canvas ref={ref} width={288} height={162} className={className} />;
}

export function StudioWorkspace(props: StudioWorkspaceProps) {
  const {
    canvasRef,
    studioMode,
    inspectorOpen,
    inspectorTab,
    collections,
    activeCollection,
    programScene,
    previewScene,
    previewSourceSceneId,
    previewDirty,
    canTransition,
    editableScene,
    selectedSourceId,
    showTestCard,
    showGuides,
    orientation,
    resolution,
    outputWidth,
    outputHeight,
    fpsPreset,
    bitrate,
    supportedCodecs,
    selectedMimeType,
    devices,
    selectedAudioDeviceId,
    audioActive,
    audioMuted,
    audioGain,
    testToneEnabled,
    audioMetrics,
    audioSampleRate,
    mixerTracks,
    glRendererName,
    isRecording,
    isRecordingPaused,
    recordingSeconds,
    recordingError,
    snapshotFeedback,
    screenCaptureNotice,
    replayStatus,
    replayWindowSec,
    streamConfig,
    streamState,
    transitionConfig,
    hasCustomStinger,
  } = props;

  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [editingSceneName, setEditingSceneName] = useState('');
  const [editingCollection, setEditingCollection] = useState(false);
  const [collectionDraft, setCollectionDraft] = useState('');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    props.onRegisterPreviewCanvas(studioMode === 'studio' ? previewCanvasRef.current : null);
    return () => {
      props.onRegisterPreviewCanvas(null);
    };
  }, [studioMode, props.onRegisterPreviewCanvas]);

  const hasMp4Support = supportedCodecs.some((c) => c.isMp4);
  const selectedSource =
    editableScene.sources.find((s) => s.id === selectedSourceId) ?? null;
  const sourcesTopToBottom = [...editableScene.sources].reverse();
  const isStreaming = streamState.status === 'live';
  const isConnecting = streamState.status === 'connecting';

  const beginRenameScene = (scene: SceneItem) => {
    setEditingSceneId(scene.id);
    setEditingSceneName(scene.name);
  };

  const commitRenameScene = () => {
    if (editingSceneId && editingSceneName.trim()) {
      props.onRenameScene(editingSceneId, editingSceneName.trim());
    }
    setEditingSceneId(null);
  };

  const stepDuration = (deltaMs: number) => {
    const next = Math.max(100, Math.min(4000, transitionConfig.durationMs + deltaMs));
    props.onUpdateTransitionConfig({ durationMs: next });
  };

  const previewW = orientation === 'landscape' ? 640 : 360;
  const previewH = orientation === 'landscape' ? 360 : 640;

  // Determine real connected statuses for Sortie card
  const youtubeConnected =
    isStreaming && streamConfig.platform === 'youtube' && streamConfig.transport === 'rtmp_relay';
  const rtmpConnected =
    isStreaming && (streamConfig.platform !== 'youtube' || streamConfig.transport === 'whip');

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#0c0c12]">
      <div className="safe-px mx-auto flex w-full max-w-[1440px] flex-col gap-3 p-2.5 pb-20 sm:p-4 md:pb-5 land-short:gap-1.5 land-short:p-1.5 land-short:pb-3 land-tablet:p-3">
        {/* Compact mode & quick-action bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 land-short:flex-nowrap land-short:gap-1.5 land-short:overflow-x-auto">
          <div className="inline-flex shrink-0 items-center rounded-lg bg-[#151520] p-1 ring-1 ring-[#27273a] land-short:p-0.5">
            {(
              [
                { id: 'studio', label: 'Studio' },
                { id: 'simple', label: 'Simple' },
                { id: 'multiview', label: 'Multicam' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => props.onSelectStudioMode(m.id)}
                className={`min-h-[30px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors land-short:min-h-[26px] land-short:px-2 land-short:text-[11px] ${
                  studioMode === m.id
                    ? 'bg-[#7c3aed] text-white shadow-[0_0_10px_rgba(124,58,237,0.3)]'
                    : 'text-[#a1a1b8] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 land-short:shrink-0 land-short:flex-nowrap land-short:gap-1">
            <button
              type="button"
              onClick={() => {
                props.onSetInspectorTab('scenes');
                props.onSetInspectorOpen(true);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#151520] px-2.5 text-xs font-medium whitespace-nowrap text-[#d4d4e8] ring-1 ring-[#27273a] transition-colors hover:border-[#7c3aed]/60 hover:bg-[#1e1e2e] hover:text-white land-short:min-h-[26px] land-short:px-2 land-short:text-[11px]"
            >
              <span>Scènes</span>
            </button>
            <button
              type="button"
              onClick={() => {
                props.onSetInspectorTab('sources');
                props.onSetInspectorOpen(true);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#151520] px-2.5 text-xs font-medium whitespace-nowrap text-[#d4d4e8] ring-1 ring-[#27273a] transition-colors hover:bg-[#1e1e2e] hover:text-white land-short:min-h-[26px] land-short:px-2 land-short:text-[11px]"
            >
              <span>Sources</span>
            </button>
            <button
              type="button"
              onClick={() => {
                props.onSetInspectorTab('regie');
                props.onSetInspectorOpen(true);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#151520] px-2.5 text-xs font-medium whitespace-nowrap text-[#d4d4e8] ring-1 ring-[#27273a] transition-colors hover:bg-[#1e1e2e] hover:text-white land-short:min-h-[26px] land-short:px-2 land-short:text-[11px]"
            >
              <span>Régie</span>
            </button>
            {studioMode === 'studio' && (
              <button
                type="button"
                onClick={props.onSyncPreviewFromProgram}
                title="Copier la scène Program actuelle dans Preview pour la modifier hors antenne"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#151520] px-2.5 text-xs font-medium whitespace-nowrap text-[#c4b5fd] ring-1 ring-[#7c3aed]/40 transition-colors hover:bg-[#7c3aed]/20 hover:text-white land-short:min-h-[26px] land-short:px-2 land-short:text-[11px]"
              >
                <span>Copier PGM</span>
              </button>
            )}
            <button
              type="button"
              onClick={props.onQuickScreenCapture}
              title="Capturer un écran, une fenêtre ou un onglet en un seul clic"
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#7c3aed] px-2.5 text-xs font-semibold whitespace-nowrap text-white shadow-[0_0_12px_rgba(124,58,237,0.3)] transition-colors hover:bg-[#6d28d9] land-short:min-h-[26px] land-short:px-2 land-short:text-[11px]"
            >
              <MonitorUp className="h-3.5 w-3.5 shrink-0 land-short:h-3 land-short:w-3" />
              <span>Écran</span>
            </button>
            {props.onOpenWifiMulticam && (
              <button
                type="button"
                onClick={props.onOpenWifiMulticam}
                title="Connecter d’autres téléphones comme caméras Wi-Fi par QR code (WebRTC)"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#151520] px-2.5 text-xs font-semibold whitespace-nowrap text-[#c4b5fd] ring-1 ring-[#7c3aed]/45 transition-colors hover:bg-[#7c3aed]/20 hover:text-white land-short:min-h-[26px] land-short:px-2 land-short:text-[11px]"
              >
                <QrCode className="h-3.5 w-3.5 shrink-0 land-short:h-3 land-short:w-3" />
                <span>Wi-Fi</span>
                {(props.wifiCamerasCount ?? 0) > 0 && (
                  <span className="rounded-full bg-[#22c55e] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#052e16]">
                    {props.wifiCamerasCount}
                  </span>
                )}
              </button>
            )}
            {props.onOpenPlugins && (
              <button
                type="button"
                onClick={props.onOpenPlugins}
                title="Ouvrir le gestionnaire de plugins, la boutique et l’import ZIP"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#151520] px-2.5 text-xs font-semibold whitespace-nowrap text-[#c4b5fd] ring-1 ring-[#7c3aed]/45 transition-colors hover:bg-[#7c3aed]/20 hover:text-white land-short:min-h-[26px] land-short:px-2 land-short:text-[11px]"
              >
                <Puzzle className="h-3.5 w-3.5 shrink-0 land-short:h-3 land-short:w-3" />
                <span>Plugins</span>
                {(props.pluginsActiveCount ?? 0) > 0 && (
                  <span className="rounded-full bg-[#7c3aed] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
                    {props.pluginsActiveCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={props.onToggleTestCard}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap ring-1 transition-colors land-short:min-h-[26px] land-short:px-2 land-short:text-[11px] ${
                showTestCard
                  ? 'bg-[#7c3aed]/25 text-[#ddd6fe] ring-[#7c3aed]/60'
                  : 'bg-[#151520] text-[#a1a1b8] ring-[#27273a] hover:text-white'
              }`}
            >
              <span>Mire</span>
            </button>
          </div>
        </div>

        {/* ROW 1: PREVIEW | CENTER TRANSITION COLUMN | PROGRAM */}
        {studioMode !== 'multiview' ? (
          <div
            className={
              studioMode === 'studio'
                ? 'grid grid-cols-1 items-center gap-2.5 land:grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_84px_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_92px_minmax(0,1fr)] land-short:gap-1.5'
                : 'flex justify-center'
            }
          >
            {/* Left: Preview Monitor */}
            {studioMode === 'studio' && (
              <div
                className={`relative mx-auto w-full overflow-hidden rounded-xl bg-black ring-1 ring-[#3a3a52] ${
                  orientation === 'landscape'
                    ? 'aspect-video land-short:max-w-[calc((100dvh-100px)*16/9)]'
                    : 'aspect-[9/16] max-h-[50vh] max-w-[300px] land-short:max-h-none land-short:max-w-[calc((100dvh-100px)*9/16)]'
                }`}
              >
                <canvas
                  ref={previewCanvasRef}
                  width={previewW}
                  height={previewH}
                  className="block h-full w-full object-contain"
                />
                {/* Crisp white framing corner brackets inspired by reference */}
                <div className="pointer-events-none absolute inset-4 land-short:inset-2">
                  <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-white/65 land-short:h-3 land-short:w-3" />
                  <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-white/65 land-short:h-3 land-short:w-3" />
                  <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-white/65 land-short:h-3 land-short:w-3" />
                  <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-white/65 land-short:h-3 land-short:w-3" />
                </div>
                <CanvasTransformOverlay
                  sources={previewScene.sources}
                  selectedSourceId={selectedSourceId}
                  showGuides={showGuides}
                  onSelectSource={(id) => {
                    props.onSelectSource(id);
                    if (id) {
                      props.onSetInspectorTab('sources');
                      props.onSetInspectorOpen(true);
                    }
                  }}
                  onUpdateTransform={props.onUpdateTransform}
                />
                <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-md bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#f4f4f8] backdrop-blur-sm land-short:left-1.5 land-short:top-1.5 land-short:px-1.5 land-short:text-[9px]">
                  Preview · {previewScene.name}
                </span>
                {previewDirty && (
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 land-short:right-1.5 land-short:top-1.5 land-short:gap-1">
                    <span className="rounded-md bg-[#7c3aed] px-2 py-0.5 text-[10px] font-semibold text-white shadow land-short:px-1.5 land-short:text-[9px]">
                      Modifs
                      <span className="land-short:hidden"> en attente</span>
                    </span>
                    <button
                      type="button"
                      onClick={props.onResetPreviewDraft}
                      title="Annuler les modifications en attente dans Preview"
                      className="rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-medium text-[#e2e2f0] ring-1 ring-white/25 hover:bg-[#dc2626] hover:text-white land-short:px-1.5 land-short:text-[9px]"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Center Transition Column */}
            {studioMode === 'studio' && (
              <div className="flex flex-row items-center justify-center gap-2 self-stretch rounded-xl bg-[#151520] p-2 ring-1 ring-[#27273a] land:flex-col md:flex-col land-short:gap-1 land-short:p-1">
                <button
                  type="button"
                  disabled={!canTransition}
                  onClick={props.onTriggerTransition}
                  title="Envoyer Preview vers Program avec la transition active"
                  aria-label="Lancer la transition"
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-[#232336] text-[#f4f4f8] ring-1 ring-[#353550] transition-colors hover:bg-[#32324d] disabled:opacity-40 land:w-full land:flex-none md:w-full md:flex-none land-short:h-7"
                >
                  <ArrowRight className="h-4 w-4 land-short:h-3.5 land-short:w-3.5" />
                </button>

                <select
                  aria-label="Type de transition"
                  value={transitionConfig.type}
                  onChange={(e) =>
                    props.onUpdateTransitionConfig({ type: e.target.value as TransitionType })
                  }
                  className="h-9 flex-1 rounded-lg bg-[#1d1d2d] px-1.5 text-[11px] font-medium text-[#f4f4f8] ring-1 ring-[#32324a] focus:outline-none focus:ring-[#7c3aed] land:w-full land:flex-none md:w-full md:flex-none land-short:h-7 land-short:px-1 land-short:text-[10px]"
                >
                  {TRANSITION_CATALOG.map((t) => (
                    <option key={t.type} value={t.type}>
                      {t.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Durée de la transition"
                  value={
                    DURATION_PRESETS.includes(transitionConfig.durationMs)
                      ? transitionConfig.durationMs
                      : 1000
                  }
                  onChange={(e) =>
                    props.onUpdateTransitionConfig({ durationMs: Number(e.target.value) })
                  }
                  className="h-9 rounded-lg bg-[#1d1d2d] px-1.5 font-mono text-[11px] text-[#f4f4f8] ring-1 ring-[#32324a] focus:outline-none focus:ring-[#7c3aed] land:w-full md:w-full land-short:h-7 land-short:px-1 land-short:text-[10px]"
                >
                  {DURATION_PRESETS.map((ms) => (
                    <option key={ms} value={ms}>
                      {(ms / 1000).toFixed(1)} s
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={!canTransition}
                  onClick={props.onTriggerCut}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-[#7c3aed] text-xs font-semibold text-white shadow-[0_0_12px_rgba(124,58,237,0.35)] transition-colors hover:bg-[#6d28d9] disabled:opacity-40 land:w-full land:flex-none md:w-full md:flex-none land-short:h-7 land-short:text-[10px]"
                >
                  Cut
                </button>
              </div>
            )}

            {/* Right: Program Monitor (single persistent WebGL canvas NEVER unmounts) */}
            <div
              className={`relative mx-auto w-full overflow-hidden rounded-xl bg-black ${
                isRecording || isStreaming
                  ? 'ring-2 ring-[#ef4444]'
                  : 'ring-1 ring-[#d4d4e4]/55'
              } ${
                studioMode === 'simple' ? 'max-w-4xl' : ''
              } ${
                orientation === 'landscape'
                  ? 'aspect-video land-short:max-w-[calc((100dvh-100px)*16/9)]'
                  : 'aspect-[9/16] max-h-[50vh] max-w-[300px] land-short:max-h-none land-short:max-w-[calc((100dvh-100px)*9/16)]'
              }`}
            >
              <canvas
                ref={canvasRef}
                width={outputWidth}
                height={outputHeight}
                className="block h-full w-full object-contain"
              />
              {studioMode === 'simple' && !showTestCard && (
                <CanvasTransformOverlay
                  sources={programScene.sources}
                  selectedSourceId={selectedSourceId}
                  showGuides={showGuides}
                  onSelectSource={(id) => {
                    props.onSelectSource(id);
                    if (id) {
                      props.onSetInspectorTab('sources');
                      props.onSetInspectorOpen(true);
                    }
                  }}
                  onUpdateTransform={props.onUpdateTransform}
                />
              )}

              <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#f4f4f8] backdrop-blur-sm land-short:left-1.5 land-short:top-1.5 land-short:gap-1 land-short:px-1.5 land-short:text-[9px]">
                <span className="h-2 w-2 rounded-full bg-[#ef4444] land-short:h-1.5 land-short:w-1.5" />
                <span>Program · {programScene.name}</span>
              </span>

              {(isStreaming || isRecording) && (
                <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-md bg-[#dc2626] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white land-short:right-1.5 land-short:top-1.5 land-short:px-1.5 land-short:text-[9px]">
                  {isStreaming ? 'LIVE' : 'REC'}
                </span>
              )}
            </div>
          </div>
        ) : (
          /* Multicam / Multiview Mode */
          <div className="grid grid-cols-1 items-start gap-3 land:grid-cols-12 lg:grid-cols-12 land-short:gap-2">
            <div className="relative mx-auto aspect-video w-full overflow-hidden rounded-xl bg-black ring-2 ring-[#ef4444] land:col-span-5 lg:col-span-5 land-short:max-w-[calc((100dvh-100px)*16/9)]">
              <canvas
                ref={canvasRef}
                width={outputWidth}
                height={outputHeight}
                className="block h-full w-full object-contain"
              />
              <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md bg-black/75 px-2.5 py-0.5 text-[11px] font-semibold text-white land-short:left-1.5 land-short:top-1.5 land-short:px-1.5 land-short:text-[9px]">
                <span className="h-2 w-2 rounded-full bg-[#ef4444] land-short:h-1.5 land-short:w-1.5" />
                <span>Program</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 land:col-span-7 land:grid-cols-3 sm:grid-cols-3 lg:col-span-7 land-short:gap-1.5">
              {activeCollection.scenes.map((scene, idx) => {
                const isPgm = scene.id === programScene.id;
                const isPvw = scene.id === previewScene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => props.onTakeSceneDirect(scene.id)}
                    className={`relative aspect-video overflow-hidden rounded-xl bg-black transition-all ${
                      isPgm
                        ? 'ring-2 ring-[#ef4444]'
                        : isPvw
                          ? 'ring-2 ring-[#22c55e]'
                          : 'ring-1 ring-[#27273a] hover:ring-[#7c3aed]'
                    }`}
                  >
                    <LiveSceneCanvas
                      sceneId={scene.id}
                      onRegister={props.onRegisterMultiviewCanvas}
                      className="block h-full w-full object-cover"
                    />
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      {scene.name}
                    </span>
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inline error / snapshot feedback */}
        {(recordingError || snapshotFeedback || streamState.error || screenCaptureNotice) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(recordingError || streamState.error) && (
              <p className="rounded-lg bg-[#dc2626]/15 px-3 py-1.5 text-[#fca5a5] ring-1 ring-[#dc2626]/35">
                {recordingError || streamState.error}
              </p>
            )}
            {screenCaptureNotice && (
              <div className="flex items-center gap-2 rounded-lg bg-[#f59e0b]/15 px-3 py-1.5 text-[#fde68a] ring-1 ring-[#f59e0b]/35">
                <span>{screenCaptureNotice}</span>
                {props.onDismissScreenCaptureNotice && (
                  <button
                    type="button"
                    onClick={props.onDismissScreenCaptureNotice}
                    aria-label="Fermer le message"
                    className="rounded p-0.5 text-[#fde68a]/80 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
            {snapshotFeedback && <p className="text-[#4ade80]">{snapshotFeedback}</p>}
          </div>
        )}

        {/* SINGLE LIVE SCENE STRIP (no duplicate canvas registration — every tile paints live!) */}
        {studioMode !== 'multiview' && (
          <section className="flex flex-col gap-2.5 rounded-xl bg-[#151520] p-3 ring-1 ring-[#27273a] land-short:gap-2 land-short:p-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#f4f4f8]">
                Scènes ({activeCollection.scenes.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    props.onSetInspectorTab('scenes');
                    props.onSetInspectorOpen(true);
                  }}
                  className="text-[11px] font-medium text-[#a78bfa] hover:underline"
                >
                  Gérer →
                </button>
                <button
                  type="button"
                  onClick={props.onCreateScene}
                  title="Créer une scène"
                  aria-label="Créer une scène"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#232336] text-[#d4d4e8] hover:bg-[#7c3aed] hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 land:grid-cols-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 land-short:gap-1.5">
              {activeCollection.scenes.map((scene, idx) => {
                const isPgm = scene.id === programScene.id;
                const isPvw = scene.id === previewSourceSceneId;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => props.onSelectScene(scene.id)}
                    onDoubleClick={() => props.onTakeSceneDirect(scene.id)}
                    title={`${scene.name} — Clic : Preview · Double-clic : Program`}
                    className={`relative aspect-video overflow-hidden rounded-lg bg-[#0d0d14] text-left transition-all ${
                      isPgm
                        ? 'ring-2 ring-[#8b5cf6] shadow-[0_0_12px_rgba(139,92,246,0.3)]'
                        : isPvw && studioMode === 'studio'
                          ? 'ring-2 ring-[#22c55e]'
                          : 'ring-1 ring-[#27273a] hover:ring-[#4a4a6e]'
                    }`}
                  >
                    <LiveSceneCanvas
                      sceneId={scene.id}
                      onRegister={props.onRegisterMultiviewCanvas}
                      className="block h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
                    <span className="absolute left-1.5 top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded bg-black/75 px-1 font-mono text-[9px] font-bold text-white">
                      {idx + 1}
                    </span>
                    {isPgm && (
                      <span className="absolute right-1.5 top-1.5 rounded bg-[#7c3aed] px-1 py-0.5 text-[8px] font-bold text-white">
                        PGM
                      </span>
                    )}
                    {!isPgm && isPvw && studioMode === 'studio' && (
                      <span className="absolute right-1.5 top-1.5 rounded bg-[#16a34a] px-1 py-0.5 text-[8px] font-bold text-white">
                        PVW
                      </span>
                    )}
                    <span className="absolute bottom-1 left-1.5 right-1.5 truncate text-[10px] font-semibold text-white">
                      {scene.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* BOTTOM DECK: Sources | Mixeur Audio | Transitions | Sortie */}
        <div className="grid grid-cols-1 gap-3 land:grid-cols-2 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-12 land-short:gap-2">
          {/* Card 1: Sources */}
          <section className="flex flex-col gap-2.5 rounded-xl bg-[#151520] p-3 ring-1 ring-[#27273a] xl:col-span-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#242438] pb-2">
              <h2 className="truncate text-xs font-semibold text-[#f4f4f8]">
                Sources{' '}
                <span className={studioMode === 'studio' ? 'font-medium text-[#4ade80]' : 'font-normal text-[#9ca3b8]'}>
                  ({studioMode === 'studio' ? `Preview · ${editableScene.name}` : editableScene.name})
                </span>
              </h2>
              <button
                type="button"
                onClick={props.onOpenAddSource}
                title="Ajouter une source"
                aria-label="Ajouter une source"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#232336] text-[#d4d4e8] hover:bg-[#7c3aed] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="max-h-[210px] flex-1 space-y-1 overflow-y-auto pr-0.5">
              {sourcesTopToBottom.length === 0 ? (
                <p className="py-6 text-center text-[11px] text-[#8e8ea8]">Aucune source</p>
              ) : (
                sourcesTopToBottom.map((src) => {
                  const Icon = SOURCE_ICON_MAP[src.type] ?? Layers;
                  const isSelected = src.id === selectedSourceId;
                  return (
                    <div
                      key={src.id}
                      className={`flex items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 transition-colors ${
                        isSelected
                          ? 'bg-[#7c3aed]/20 ring-1 ring-[#7c3aed]/50'
                          : 'hover:bg-[#1e1e2e]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          props.onSelectSource(src.id);
                          props.onSetInspectorTab('sources');
                          props.onSetInspectorOpen(true);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[#c4b5fd]" />
                        <span
                          className={`truncate text-xs font-medium ${
                            src.visible ? 'text-[#f4f4f8]' : 'text-[#6e6e88] line-through'
                          }`}
                        >
                          {src.name}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => props.onUpdateSource(src.id, { visible: !src.visible })}
                        aria-label={src.visible ? 'Masquer' : 'Afficher'}
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded ${
                          src.visible ? 'text-[#e8e8f2] hover:bg-[#2a2a40]' : 'text-[#6e6e88]'
                        }`}
                      >
                        {src.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Card 2: Mixeur Audio (all tracks with LED VU bars + violet sliders + dB) */}
          <section className="flex flex-col gap-2.5 rounded-xl bg-[#151520] p-3 ring-1 ring-[#27273a] xl:col-span-4">
            <div className="flex items-center justify-between border-b border-[#242438] pb-2">
              <button
                type="button"
                onClick={props.onOpenMixerTab}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f4f4f8] hover:text-[#a78bfa]"
              >
                <Headphones className="h-3.5 w-3.5 text-[#a78bfa]" />
                <span>Mixeur Audio</span>
              </button>
              <button
                type="button"
                onClick={props.onOpenMixerTab}
                title="Ouvrir la console complète (8 filtres DSP)"
                aria-label="Ouvrir le mixeur audio complet"
                className="text-[11px] font-medium text-[#a78bfa] hover:underline"
              >
                DSP →
              </button>
            </div>

            <div className="max-h-[210px] flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {mixerTracks.map((track) => (
                <div key={track.id} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => props.onToggleTrackMute(track.id)}
                      aria-label={
                        track.settings.muted
                          ? `Réactiver ${track.label}`
                          : `Couper ${track.label}`
                      }
                      className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-medium ${
                        track.settings.muted ? 'text-[#f87171]' : 'text-[#e8e8f2]'
                      }`}
                    >
                      {track.settings.muted ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : track.kind === 'mic' ? (
                        <Mic className="h-3.5 w-3.5 text-[#c4b5fd]" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[#c4b5fd]" />
                      )}
                      <span className="max-w-[74px] truncate">{track.label}</span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <LedVuBar
                        metrics={track.metrics}
                        muted={track.settings.muted}
                        active={track.active}
                        segments={14}
                      />
                    </div>

                    <span className="w-[46px] shrink-0 text-right font-mono text-[10px] tabular-nums text-[#c7c7dd]">
                      {linearToDbLabel(track.settings.volume, track.settings.muted)}
                    </span>

                    <button
                      type="button"
                      onClick={props.onOpenMixerTab}
                      aria-label={`Filtres de ${track.label}`}
                      className="text-[#8e8ea8] hover:text-white"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={Math.round(track.settings.volume * 100)}
                    onChange={(e) =>
                      props.onChangeTrackVolume(track.id, Number(e.target.value) / 100)
                    }
                    className="studio-slider w-full"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Card 3: Transitions */}
          <section className="flex flex-col justify-between gap-2.5 rounded-xl bg-[#151520] p-3 ring-1 ring-[#27273a] xl:col-span-3">
            <div className="flex items-center justify-between border-b border-[#242438] pb-2">
              <h2 className="text-xs font-semibold text-[#f4f4f8]">Transitions</h2>
              <button
                type="button"
                onClick={() => {
                  props.onSetInspectorTab('regie');
                  props.onSetInspectorOpen(true);
                }}
                className="text-[11px] font-medium text-[#a78bfa] hover:underline"
              >
                Avancé →
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {QUICK_TRANSITIONS.map((tr) => {
                const active = transitionConfig.type === tr.type;
                return (
                  <button
                    key={tr.type}
                    type="button"
                    onClick={() => props.onUpdateTransitionConfig({ type: tr.type })}
                    className={`min-h-[38px] rounded-lg text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[#7c3aed] text-white shadow-[0_0_12px_rgba(124,58,237,0.35)]'
                        : 'bg-[#202030] text-[#c7c7dd] hover:bg-[#2a2a40] hover:text-white'
                    }`}
                  >
                    {tr.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-xs text-[#b4b4cc]">
                Durée :{' '}
                <span className="font-mono font-semibold tabular-nums text-white">
                  {(transitionConfig.durationMs / 1000).toFixed(1)} s
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepDuration(-100)}
                  aria-label="Réduire la durée"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#232336] text-[#f4f4f8] hover:bg-[#32324d]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepDuration(100)}
                  aria-label="Augmenter la durée"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#232336] text-[#f4f4f8] hover:bg-[#32324d]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* Card 4: Sortie */}
          <section className="flex flex-col justify-between gap-2.5 rounded-xl bg-[#151520] p-3 ring-1 ring-[#27273a] xl:col-span-2">
            <div className="flex items-center gap-1.5 border-b border-[#242438] pb-2">
              <Radio className="h-3.5 w-3.5 text-[#a78bfa]" />
              <h2 className="text-xs font-semibold text-[#f4f4f8]">Sortie</h2>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <button
                type="button"
                onClick={props.onOpenStreamTab}
                className="flex w-full items-center justify-between gap-1 rounded-lg bg-[#1c1c2a] px-2 py-1.5 hover:bg-[#242438]"
              >
                <span className="truncate font-medium text-[#f4f4f8]">YouTube</span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                    youtubeConnected
                      ? 'bg-[#22c55e]/15 text-[#4ade80]'
                      : 'bg-[#2a2a3e] text-[#9ca3b8]'
                  }`}
                >
                  {youtubeConnected ? 'Actif' : 'Inactif'}
                </span>
              </button>

              <button
                type="button"
                onClick={props.onOpenStreamTab}
                className="flex w-full items-center justify-between gap-1 rounded-lg bg-[#1c1c2a] px-2 py-1.5 hover:bg-[#242438]"
              >
                <span className="truncate font-medium text-[#f4f4f8]">RTMP</span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                    rtmpConnected
                      ? 'bg-[#22c55e]/15 text-[#4ade80]'
                      : 'bg-[#2a2a3e] text-[#9ca3b8]'
                  }`}
                >
                  {rtmpConnected ? 'Actif' : isConnecting ? '…' : 'Inactif'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={props.onToggleRecord}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition-colors ${
                  isRecording
                    ? isRecordingPaused
                      ? 'bg-[#d97706] text-white'
                      : 'bg-[#dc2626] text-white'
                    : 'bg-[#1f1f2e] text-[#f4f4f8] ring-1 ring-[#303048] hover:bg-[#2a2a3e]'
                }`}
              >
                {isRecording ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#ef4444]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" />
                  </span>
                )}
                <span className="truncate">
                  {isRecording
                    ? isRecordingPaused
                      ? 'PAUSE'
                      : formatDuration(recordingSeconds)
                    : 'REC'}
                </span>
              </button>

              <button
                type="button"
                onClick={props.onOpenStreamTab}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold text-white transition-colors ${
                  isStreaming
                    ? 'bg-[#dc2626] shadow-[0_0_16px_rgba(220,38,38,0.45)]'
                    : 'bg-[#7c3aed] shadow-[0_0_16px_rgba(124,58,237,0.35)] hover:bg-[#6d28d9]'
                }`}
              >
                <Radio className="h-4 w-4" />
                <span>LIVE</span>
              </button>

              <button
                type="button"
                onClick={props.onCaptureSnapshot}
                className="flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl bg-[#1f1f2e] text-[10px] font-semibold text-[#f4f4f8] ring-1 ring-[#303048] transition-colors hover:bg-[#2a2a3e]"
              >
                <Camera className="h-4 w-4" />
                <span>Photo</span>
              </button>
            </div>

            {isRecording && (
              <button
                type="button"
                onClick={props.onTogglePauseRecord}
                className={`inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                  isRecordingPaused
                    ? 'bg-[#22c55e]/20 text-[#4ade80] ring-1 ring-[#22c55e]/40 hover:bg-[#22c55e]/30'
                    : 'bg-[#232336] text-[#e2e2f0] ring-1 ring-[#353550] hover:bg-[#32324d]'
                }`}
              >
                {isRecordingPaused ? (
                  <>
                    <Play className="h-3 w-3 fill-current" />
                    <span>Reprendre REC</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" />
                    <span>Pause REC</span>
                  </>
                )}
              </button>
            )}

            {/* Replay Buffer (Tampon de relecture instantanée) */}
            <div className="space-y-1.5 border-t border-[#242438] pt-2">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#c4b5fd]">
                  <RotateCcw className="h-3 w-3" />
                  Replay
                </span>
                <select
                  aria-label="Durée du tampon de relecture"
                  disabled={replayStatus.active}
                  value={replayWindowSec}
                  onChange={(e) => props.onChangeReplayWindow(Number(e.target.value))}
                  className="h-6 rounded bg-[#0c0c12] px-1 font-mono text-[10px] text-[#e2e2f0] ring-1 ring-[#2e2e44] disabled:opacity-50"
                >
                  <option value={15}>15 s</option>
                  <option value={30}>30 s</option>
                  <option value={60}>60 s</option>
                </select>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={props.onToggleReplayBuffer}
                  className={`min-h-[30px] flex-1 rounded-lg text-[10px] font-semibold transition-colors ${
                    replayStatus.active
                      ? 'bg-[#7c3aed]/25 text-[#ddd6fe] ring-1 ring-[#7c3aed]/60'
                      : 'bg-[#202030] text-[#b4b4cc] ring-1 ring-[#2e2e44] hover:text-white'
                  }`}
                >
                  {replayStatus.active
                    ? `Actif ${Math.round(replayStatus.bufferedSec)}s`
                    : 'Activer'}
                </button>
                {replayStatus.active && (
                  <button
                    type="button"
                    onClick={props.onSaveReplay}
                    className="min-h-[30px] rounded-lg bg-[#7c3aed] px-2 text-[10px] font-semibold text-white hover:bg-[#6d28d9]"
                  >
                    Sauver
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* --- SLIDE-OVER DETAILED INSPECTOR DRAWER (Scènes, Sources + 13 Filtres, Régie, Base) --- */}
      {inspectorOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[2px]"
          onClick={() => props.onSetInspectorOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-[400px] flex-col border-l border-[#27273a] bg-[#13131d] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#27273a] p-2">
              <div className="grid flex-1 grid-cols-4 gap-1">
                {(
                  [
                    { id: 'scenes', label: 'Scènes' },
                    { id: 'sources', label: 'Sources' },
                    { id: 'regie', label: 'Régie' },
                    { id: 'base', label: 'Base' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => props.onSetInspectorTab(tab.id)}
                    className={`min-h-[36px] rounded-lg px-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      inspectorTab === tab.id
                        ? 'bg-[#7c3aed] text-white'
                        : 'text-[#9ca3b8] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => props.onSetInspectorOpen(false)}
                aria-label="Fermer l’inspecteur"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#9ca3b8] hover:bg-[#232336] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pb-20 land-short:p-3 land-short:pb-4">
              {inspectorTab === 'scenes' && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f4f4f8]">
                        <FolderOpen className="h-3.5 w-3.5 text-[#a78bfa]" />
                        <span>Collection de scènes</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onCreateCollection(`Collection ${collections.length + 1}`)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#a78bfa] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Nouvelle</span>
                      </button>
                    </div>

                    {editingCollection ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (collectionDraft.trim()) {
                            props.onRenameCollection(activeCollection.id, collectionDraft.trim());
                          }
                          setEditingCollection(false);
                        }}
                        className="flex gap-2"
                      >
                        <input
                          autoFocus
                          type="text"
                          value={collectionDraft}
                          onChange={(e) => setCollectionDraft(e.target.value)}
                          className="h-9 flex-1 rounded-lg bg-[#0c0c12] px-3 text-xs text-white ring-1 ring-[#7c3aed]"
                        />
                        <button
                          type="submit"
                          className="h-9 rounded-lg bg-[#7c3aed] px-3 text-xs font-semibold text-white"
                        >
                          OK
                        </button>
                      </form>
                    ) : (
                      <select
                        value={activeCollection.id}
                        onChange={(e) => props.onSelectCollection(e.target.value)}
                        className="h-10 w-full rounded-lg bg-[#0c0c12] px-3 text-xs text-[#f4f4f8] ring-1 ring-[#27273a]"
                      >
                        {collections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.name} ({col.scenes.length} scènes)
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCollectionDraft(activeCollection.name);
                          setEditingCollection(true);
                        }}
                        className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#1d1d2d] text-[11px] font-medium text-[#f4f4f8] ring-1 ring-[#2e2e44]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Renommer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onDuplicateCollection(activeCollection.id)}
                        className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#1d1d2d] text-[11px] font-medium text-[#f4f4f8] ring-1 ring-[#2e2e44]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Dupliquer</span>
                      </button>
                      <button
                        type="button"
                        disabled={collections.length <= 1}
                        onClick={() => props.onDeleteCollection(activeCollection.id)}
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-[#1d1d2d] text-[#9ca3b8] ring-1 ring-[#2e2e44] hover:text-[#fca5a5] disabled:opacity-35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-[#27273a] pt-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-[#f4f4f8]">
                        Scènes ({activeCollection.scenes.length})
                      </h2>
                      <button
                        type="button"
                        onClick={props.onCreateScene}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#7c3aed] px-2.5 text-xs font-semibold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Créer</span>
                      </button>
                    </div>

                    <div className="divide-y divide-[#27273a] overflow-hidden rounded-lg bg-[#0e0e16] ring-1 ring-[#27273a]">
                      {activeCollection.scenes.map((scene, index) => {
                        const isProgram = scene.id === programScene.id;
                        const isPreview = scene.id === previewScene.id;
                        const isEditing = editingSceneId === scene.id;

                        return (
                          <div
                            key={scene.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                              isProgram ? 'bg-[#7c3aed]/15' : isPreview ? 'bg-[#22c55e]/12' : ''
                            }`}
                          >
                            {isEditing ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  commitRenameScene();
                                }}
                                className="flex flex-1 gap-1.5"
                              >
                                <input
                                  autoFocus
                                  type="text"
                                  value={editingSceneName}
                                  onChange={(e) => setEditingSceneName(e.target.value)}
                                  onBlur={commitRenameScene}
                                  className="h-8 flex-1 rounded bg-[#0c0c12] px-2 text-xs text-white ring-1 ring-[#7c3aed]"
                                />
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => props.onSelectScene(scene.id)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className="block truncate text-xs font-medium text-[#f4f4f8]">
                                  {scene.name}
                                </span>
                                <span className="text-[11px] text-[#8e8ea8]">
                                  {scene.sources.length} source{scene.sources.length > 1 ? 's' : ''}
                                  {isProgram ? ' · PGM' : ''}
                                  {isPreview && studioMode !== 'simple' ? ' · PVW' : ''}
                                </span>
                              </button>
                            )}

                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => props.onMoveScene(scene.id, -1)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:bg-[#27273a] disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === activeCollection.scenes.length - 1}
                                onClick={() => props.onMoveScene(scene.id, 1)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:bg-[#27273a] disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => beginRenameScene(scene)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:bg-[#27273a]"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => props.onDuplicateScene(scene.id)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:bg-[#27273a]"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={activeCollection.scenes.length <= 1}
                                onClick={() => props.onDeleteScene(scene.id)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:text-[#fca5a5] disabled:opacity-30"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {inspectorTab === 'sources' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate text-xs font-semibold text-[#f4f4f8]">
                      {studioMode === 'studio' ? 'Preview' : 'Program'} — {editableScene.name}
                    </h2>
                    <button
                      type="button"
                      onClick={props.onOpenAddSource}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-[#7c3aed] px-2.5 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Ajouter</span>
                    </button>
                  </div>

                  <div className="divide-y divide-[#27273a] overflow-hidden rounded-lg bg-[#0e0e16] ring-1 ring-[#27273a]">
                    {sourcesTopToBottom.map((src, visualIndex) => {
                      const isSelected = src.id === selectedSourceId;
                      return (
                        <div
                          key={src.id}
                          className={`flex items-center gap-1 px-2.5 py-2 ${
                            isSelected ? 'bg-[#7c3aed]/20' : 'hover:bg-[#1a1a28]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => props.onSelectSource(src.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span
                              className={`block truncate text-xs font-medium ${
                                src.visible ? 'text-[#f4f4f8]' : 'text-[#6e6e88] line-through'
                              }`}
                            >
                              {src.name}
                            </span>
                            <span className="block truncate text-[10px] text-[#8e8ea8]">
                              {getSourceTypeLabel(src.type)}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => props.onUpdateSource(src.id, { visible: !src.visible })}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#b4b4cc] hover:bg-[#27273a]"
                          >
                            {src.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onUpdateSource(src.id, { locked: !src.locked })}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded ${
                              src.locked ? 'text-[#eab308]' : 'text-[#6e6e88] hover:bg-[#27273a]'
                            }`}
                          >
                            {src.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            disabled={visualIndex === 0}
                            onClick={() => props.onMoveSourceOrder(src.id, 1)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:bg-[#27273a] disabled:opacity-25"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={visualIndex === sourcesTopToBottom.length - 1}
                            onClick={() => props.onMoveSourceOrder(src.id, -1)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:bg-[#27273a] disabled:opacity-25"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onDuplicateSource(src.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:bg-[#27273a]"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onDeleteSource(src.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9ca3b8] hover:text-[#fca5a5]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {selectedSource && (
                    <div className="border-t border-[#27273a] pt-4">
                      <SourceInspector
                        source={selectedSource}
                        activeScene={editableScene}
                        allScenes={activeCollection.scenes}
                        devices={devices}
                        onUpdateSource={props.onUpdateSource}
                        onUpdateTransform={props.onUpdateTransform}
                        onRefreshDevices={props.onRefreshDevices}
                        onStartCameraSource={props.onStartCameraSource}
                        onStopCameraSource={props.onStopMediaSource}
                        onStartScreenCapture={props.onStartScreenCapture}
                        onLoadImageFile={props.onLoadImageFile}
                        onLoadSlideshowFiles={props.onLoadSlideshowFiles}
                        onSlideshowStep={props.onSlideshowStep}
                        onLoadVideoFile={props.onLoadVideoFile}
                        onLoadAudioFile={props.onLoadAudioFile}
                        onToggleMediaPlay={props.onToggleMediaPlay}
                        onLoadNetworkStream={props.onLoadNetworkStream}
                        onLoadLutFile={props.onLoadLutFile}
                        onClearLutFile={props.onClearLutFile}
                        onLoadMaskFile={props.onLoadMaskFile}
                        onClearMaskFile={props.onClearMaskFile}
                      />
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'regie' && (
                <div className="space-y-5">
                  <TransitionPanel
                    config={transitionConfig}
                    hasCustomStinger={hasCustomStinger}
                    onChange={props.onUpdateTransitionConfig}
                    onLoadLumaMask={props.onLoadLumaMask}
                    onLoadStingerVideo={props.onLoadStingerVideo}
                    onClearStingerVideo={props.onClearStingerVideo}
                  />
                </div>
              )}

              {inspectorTab === 'base' && (
                <div className="space-y-6">
                  <div className="space-y-4">
                    <h2 className="text-sm font-semibold text-[#f4f4f8]">Audio principal</h2>
                    <VuMeter metrics={audioMetrics} muted={audioMuted} active={audioActive} />

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#9ca3b8]">Gain général</span>
                        <span className="font-mono tabular-nums text-white">
                          {Math.round(audioGain * 100)} %
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={Math.round(audioGain * 100)}
                        onChange={(e) => props.onChangeMicGain(Number(e.target.value) / 100)}
                        className="studio-slider w-full"
                      />
                    </div>

                    {devices.audioInputs.length > 0 && (
                      <label className="block space-y-1.5">
                        <span className="text-xs text-[#9ca3b8]">Microphone</span>
                        <select
                          value={selectedAudioDeviceId}
                          onChange={(e) => props.onSelectAudioDevice(e.target.value)}
                          disabled={isRecording}
                          className="h-10 w-full rounded-lg bg-[#0c0c12] px-3 text-xs text-white ring-1 ring-[#27273a]"
                        >
                          <option value="">Microphone par défaut</option>
                          {devices.audioInputs.map((d, idx) => (
                            <option key={d.deviceId} value={d.deviceId}>
                              {d.label || `Microphone ${idx + 1}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <button
                      type="button"
                      onClick={props.onToggleTestTone}
                      className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-3 text-xs font-medium ring-1 ${
                        testToneEnabled
                          ? 'bg-[#7c3aed]/20 text-[#ddd6fe] ring-[#7c3aed]/50'
                          : 'bg-[#1a1a28] text-[#9ca3b8] ring-[#27273a]'
                      }`}
                    >
                      <span>Tonalité de test 1 kHz</span>
                      <span>{testToneEnabled ? 'Active' : 'Coupée'}</span>
                    </button>
                  </div>

                  <div className="space-y-4 border-t border-[#27273a] pt-5">
                    <h2 className="text-sm font-semibold text-[#f4f4f8]">Format et encodage</h2>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isRecording}
                        onClick={() => props.onSelectOrientation('landscape')}
                        className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium ring-1 disabled:opacity-45 ${
                          orientation === 'landscape'
                            ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                            : 'bg-[#1a1a28] text-[#b4b4cc] ring-[#27273a]'
                        }`}
                      >
                        <RectangleHorizontal className="h-4 w-4" />
                        <span>Paysage</span>
                      </button>
                      <button
                        type="button"
                        disabled={isRecording}
                        onClick={() => props.onSelectOrientation('portrait')}
                        className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium ring-1 disabled:opacity-45 ${
                          orientation === 'portrait'
                            ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                            : 'bg-[#1a1a28] text-[#b4b4cc] ring-[#27273a]'
                        }`}
                      >
                        <RectangleVertical className="h-4 w-4" />
                        <span>Portrait</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {RESOLUTION_PRESETS.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          disabled={isRecording}
                          onClick={() => props.onSelectResolution(res.id)}
                          className={`min-h-[36px] rounded-lg font-mono text-xs font-medium ring-1 disabled:opacity-45 ${
                            resolution === res.id
                              ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                              : 'bg-[#1a1a28] text-[#b4b4cc] ring-[#27273a]'
                          }`}
                        >
                          {res.id}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {([24, 30, 60] as FrameRatePreset[]).map((fps) => (
                        <button
                          key={fps}
                          type="button"
                          disabled={isRecording}
                          onClick={() => props.onSelectFps(fps)}
                          className={`min-h-[36px] rounded-lg font-mono text-xs font-medium ring-1 disabled:opacity-45 ${
                            fpsPreset === fps
                              ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                              : 'bg-[#1a1a28] text-[#b4b4cc] ring-[#27273a]'
                          }`}
                        >
                          {fps} IPS
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {BITRATE_PRESETS.map((b) => (
                        <button
                          key={b.value}
                          type="button"
                          disabled={isRecording}
                          onClick={() => props.onSelectBitrate(b.value)}
                          className={`min-h-[36px] rounded-lg text-[11px] font-medium ring-1 disabled:opacity-45 ${
                            bitrate === b.value
                              ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                              : 'bg-[#1a1a28] text-[#b4b4cc] ring-[#27273a]'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>

                    {supportedCodecs.length > 0 && (
                      <label className="block space-y-1.5">
                        <span className="text-xs text-[#9ca3b8]">Conteneur / codec</span>
                        <select
                          value={selectedMimeType}
                          onChange={(e) => props.onSelectMimeType(e.target.value)}
                          disabled={isRecording}
                          className="h-10 w-full rounded-lg bg-[#0c0c12] px-3 text-xs text-white ring-1 ring-[#27273a]"
                        >
                          {supportedCodecs.map((codec) => (
                            <option key={codec.mimeType} value={codec.mimeType}>
                              {codec.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <label className="flex items-center justify-between text-xs text-[#c7c7dd]">
                      <span>Repères de cadrage</span>
                      <input
                        type="checkbox"
                        checked={showGuides}
                        onChange={props.onToggleGuides}
                        className="h-4 w-4 accent-[#7c3aed]"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => props.onSelectStudioMode('studio')}
                        className={`min-h-[34px] rounded-lg text-xs font-medium ring-1 ${
                          studioMode === 'studio'
                            ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                            : 'bg-[#1a1a28] text-[#b4b4cc] ring-[#27273a]'
                        }`}
                      >
                        Preview / Program
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onSelectStudioMode('simple')}
                        className={`min-h-[34px] rounded-lg text-xs font-medium ring-1 ${
                          studioMode === 'simple'
                            ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                            : 'bg-[#1a1a28] text-[#b4b4cc] ring-[#27273a]'
                        }`}
                      >
                        Simple
                      </button>
                    </div>

                    {!hasMp4Support && (
                      <p className="text-[11px] leading-relaxed text-[#eab308]">
                        MP4 natif non exposé par ce navigateur : enregistrement WebM réel. Sur
                        Android natif, MediaCodec + MediaMuxer produisent du MP4 H.264/AAC.
                      </p>
                    )}

                    <div className="space-y-1 border-t border-[#27273a] pt-3 text-[11px] text-[#8e8ea8]">
                      <p className="truncate font-mono">GPU : {glRendererName}</p>
                      <p className="font-mono">
                        Audio : {audioSampleRate ? `${audioSampleRate} Hz` : 'En attente'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
