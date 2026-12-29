import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpFromLine,
  Camera,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  Grid3x3,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
  Radio,
  RectangleHorizontal,
  RectangleVertical,
  Scissors,
  SlidersHorizontal,
  Square,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MixerTrackInfo } from '../types/audio';
import {
  getSourceTypeLabel,
  type SceneCollection,
  type SceneItem,
  type SourceTransform,
  type StudioSource,
} from '../types/scenes';
import type { StreamRuntimeState } from '../types/streaming';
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
} from '../types/transitions';
import { formatBytes, formatDuration } from '../engine/codecSupport';
import { CanvasTransformOverlay } from './CanvasTransformOverlay';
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
  deckLocked: boolean;
  collections: SceneCollection[];
  activeCollection: SceneCollection;
  programScene: SceneItem;
  previewScene: SceneItem;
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
  recordingSeconds: number;
  recordedBytes: number;
  recordingError: string | null;
  snapshotFeedback: string | null;
  streamState: StreamRuntimeState;
  onOpenStreamTab: () => void;
  onOpenMixerTab: () => void;
  onToggleTrackMute: (trackId: string) => void;
  // Transition / Régie props
  transitionConfig: TransitionConfig;
  tBarValue: number;
  hasCustomStinger: boolean;
  onUpdateTransitionConfig: (patch: Partial<TransitionConfig>) => void;
  onTriggerCut: () => void;
  onTriggerTransition: () => void;
  onTakeSceneDirect: (sceneId: string) => void;
  onChangeTBar: (value: number) => void;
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
  onStartScreenCapture: (source: StudioSource, audioOnly: boolean) => void;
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

/** Live mini-monitor thumbnail for the switcher bank grid */
function SceneBankTile({
  scene,
  isProgram,
  isPreview,
  locked,
  onRegister,
  onPreview,
  onTakeDirect,
}: {
  scene: SceneItem;
  isProgram: boolean;
  isPreview: boolean;
  locked: boolean;
  onRegister: (sceneId: string, canvas: HTMLCanvasElement | null) => void;
  onPreview: () => void;
  onTakeDirect: () => void;
}) {
  const tileRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onRegister(scene.id, tileRef.current);
    return () => onRegister(scene.id, null);
  }, [scene.id, onRegister]);

  return (
    <div
      className={`group relative aspect-video overflow-hidden rounded-lg bg-[#050608] transition-all ${
        isProgram
          ? 'ring-2 ring-[#ef4444]'
          : isPreview
            ? 'ring-2 ring-[#22c55e]'
            : 'ring-1 ring-[#232936] hover:ring-[#404b61]'
      }`}
    >
      <button
        type="button"
        disabled={locked}
        onClick={onPreview}
        onDoubleClick={onTakeDirect}
        className="block h-full w-full disabled:cursor-not-allowed"
        title={`${scene.name} — Clic : Aperçu · Double-clic : Antenne`}
      >
        <canvas
          ref={tileRef}
          width={320}
          height={180}
          className="block h-full w-full object-cover"
        />
      </button>

      {/* Top-left quick take button matching reference thumbnail deck */}
      <button
        type="button"
        disabled={locked || isProgram}
        onClick={onTakeDirect}
        title="Envoyer directement au Programme (PGM)"
        aria-label={`Envoyer ${scene.name} à l'antenne`}
        className="absolute left-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded bg-black/70 text-[#d8e0ec] ring-1 ring-white/15 backdrop-blur-sm transition-colors hover:bg-[#dc2626] hover:text-white disabled:opacity-35"
      >
        <ArrowUpFromLine className="h-3 w-3" />
      </button>

      {/* Bottom-left minimal dark label tag matching reference */}
      <div className="pointer-events-none absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-[#e8edf5] backdrop-blur-sm">
        {isProgram && <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" />}
        {!isProgram && isPreview && <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />}
        <span className="max-w-[110px] truncate">{scene.name}</span>
      </div>
    </div>
  );
}

/** Tactile vertical broadcast T-Bar slider matching reference switcher deck */
function VerticalTBar({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = (clientY: number) => {
    const rect = railRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return;
    const norm = 1 - (clientY - rect.top) / rect.height;
    onChange(Math.max(0, Math.min(1, norm)));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  return (
    <div
      ref={railRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Barre de transition verticale T-Bar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative flex h-full min-h-[96px] w-10 touch-none select-none flex-col items-center justify-center rounded-xl bg-[#0b0d11] ring-1 ring-[#252b38] ${
        disabled ? 'cursor-not-allowed opacity-40' : 'cursor-ns-resize'
      }`}
    >
      {/* Center groove & tick */}
      <div className="h-[78%] w-1.5 rounded-full bg-[#1e2430]" />
      <div className="pointer-events-none absolute top-1/2 h-px w-4 -translate-y-1/2 bg-[#3d475c]" />
      <span className="pointer-events-none absolute top-1 text-[8px] font-mono text-[#7b869a]">
        PGM
      </span>
      <span className="pointer-events-none absolute bottom-1 text-[8px] font-mono text-[#7b869a]">
        PVW
      </span>

      {/* Tactile handle knob */}
      <div
        className="pointer-events-none absolute left-1 right-1 flex h-4 -translate-y-1/2 items-center justify-center rounded bg-[#2d3546] shadow-md ring-1 ring-white/25"
        style={{ top: `${(1 - value) * 76 + 12}%` }}
      >
        <div className="h-0.5 w-4 rounded-full bg-[#e8edf5]/80" />
      </div>
    </div>
  );
}

export function StudioWorkspace(props: StudioWorkspaceProps) {
  const {
    canvasRef,
    studioMode,
    inspectorOpen,
    inspectorTab,
    deckLocked,
    collections,
    activeCollection,
    programScene,
    previewScene,
    editableScene,
    selectedSourceId,
    showTestCard,
    showGuides,
    orientation,
    resolution,
    outputWidth,
    outputHeight,
    fpsPreset,
    measuredFps,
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
    recordingSeconds,
    recordedBytes,
    recordingError,
    snapshotFeedback,
    streamState,
    transitionConfig,
    tBarValue,
    hasCustomStinger,
  } = props;

  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [editingSceneName, setEditingSceneName] = useState('');
  const [editingCollection, setEditingCollection] = useState(false);
  const [collectionDraft, setCollectionDraft] = useState('');
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  );
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    props.onRegisterPreviewCanvas(studioMode === 'studio' ? previewCanvasRef.current : null);
    return () => {
      props.onRegisterPreviewCanvas(null);
    };
  }, [studioMode, props.onRegisterPreviewCanvas]);

  const activeCodec =
    supportedCodecs.find((c) => c.mimeType === selectedMimeType) ?? supportedCodecs[0] ?? null;
  const hasMp4Support = supportedCodecs.some((c) => c.isMp4);
  const selectedSource =
    editableScene.sources.find((s) => s.id === selectedSourceId) ?? null;
  const transitionInfo =
    TRANSITION_CATALOG.find((t) => t.type === transitionConfig.type) ?? TRANSITION_CATALOG[1];
  const sourcesTopToBottom = [...editableScene.sources].reverse();
  const canTransition = programScene.id !== previewScene.id;
  const isStreaming = streamState.status === 'live' || streamState.status === 'connecting';

  const currentColIdx = collections.findIndex((c) => c.id === activeCollection.id);
  const cycleCollection = (delta: -1 | 1) => {
    if (collections.length <= 1) return;
    const nextIdx = (currentColIdx + delta + collections.length) % collections.length;
    props.onSelectCollection(collections[nextIdx].id);
  };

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

  const previewW = orientation === 'landscape' ? 640 : 360;
  const previewH = orientation === 'landscape' ? 360 : 640;

  // Compact audio mute tiles for the left bottom deck module (up to 6 real tracks)
  const deckAudioTracks = mixerTracks.slice(0, 6);

  return (
    <div className="relative flex flex-1 min-h-0 flex-col bg-[#050608] lg:flex-row">
      {/* Main Broadcast Switcher Console */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-2.5 pb-16 sm:p-3 md:pb-3">
        {/* Ultra-slim tablet status strip (inspired by reference top edge) */}
        <header className="flex h-8 shrink-0 items-center justify-between gap-3 px-1 text-[11px] text-[#8e98aa]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="font-semibold text-[#e8edf5] whitespace-nowrap">Studio Mobile</span>
            <span className="hidden truncate text-[#6f7b91] sm:inline">
              {activeCollection.name}
            </span>
          </div>

          <div className="flex items-center gap-2.5 font-mono tabular-nums whitespace-nowrap">
            <span className="hidden sm:inline">
              {outputWidth}×{outputHeight}
            </span>
            <span>{measuredFps} IPS</span>
            <span className="hidden lg:inline">{activeCodec?.shortLabel ?? ''}</span>
            <span className="text-[#c7d0e0]">{clockText}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isRecording && (
              <span className="inline-flex items-center gap-1 rounded bg-[#dc2626] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                REC {formatDuration(recordingSeconds)}
              </span>
            )}
            {isStreaming && (
              <span className="inline-flex items-center gap-1 rounded bg-[#d97706] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0a0c10] tabular-nums">
                DIRECT {formatDuration(streamState.elapsedSeconds)}
              </span>
            )}
            <button
              type="button"
              onClick={() => props.onSetInspectorOpen(!inspectorOpen)}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium ring-1 transition-colors ${
                inspectorOpen
                  ? 'bg-[#1f2633] text-white ring-[#3b82f6]/50'
                  : 'bg-[#12151c] text-[#b4bed0] ring-[#252b38] hover:text-white'
              }`}
            >
              {inspectorOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Inspecteur</span>
            </button>
          </div>
        </header>

        {/* --- UPPER STAGE: DUAL PGM (LEFT) / PVW (RIGHT) MONITORS --- */}
        <div
          className={`grid w-full gap-2.5 ${
            studioMode === 'studio'
              ? 'grid-cols-1 sm:grid-cols-2'
              : studioMode === 'multiview'
                ? 'grid-cols-1 lg:grid-cols-12'
                : 'grid-cols-1 place-items-center'
          }`}
        >
          {/* PGM Monitor (ALWAYS mounted so recording & streaming never interrupt) */}
          <div
            className={`relative w-full overflow-hidden rounded-lg bg-black ${
              isRecording || isStreaming
                ? 'ring-2 ring-[#ef4444]'
                : 'ring-1 ring-[#dc2626]/75'
            } ${
              studioMode === 'multiview'
                ? 'lg:col-span-5'
                : studioMode === 'simple'
                  ? 'max-w-4xl'
                  : ''
            } ${orientation === 'landscape' ? 'aspect-video' : 'aspect-[9/16] max-h-[46vh] mx-auto max-w-[300px]'}`}
          >
            <canvas
              ref={canvasRef}
              width={outputWidth}
              height={outputHeight}
              className="block h-full w-full object-contain"
            />

            {studioMode === 'simple' && !showTestCard && !deckLocked && (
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

            {/* Minimal broadcast corner tags matching reference */}
            <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-black/75 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" />
              <span>PGM</span>
              <span className="font-normal text-[#cbd5e1]">
                {showTestCard ? 'Mire' : programScene.name}
              </span>
            </div>

            {isRecording && (
              <div className="pointer-events-none absolute right-2 top-2 rounded bg-[#dc2626]/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                REC · {formatBytes(recordedBytes)}
              </div>
            )}
          </div>

          {/* PVW Monitor (right side in Studio Mode — matching reference screenshot!) */}
          {studioMode === 'studio' && (
            <div
              className={`relative w-full overflow-hidden rounded-lg bg-black ring-1 ring-[#22c55e]/70 ${
                orientation === 'landscape'
                  ? 'aspect-video'
                  : 'aspect-[9/16] max-h-[46vh] mx-auto max-w-[300px]'
              }`}
            >
              <canvas
                ref={previewCanvasRef}
                width={previewW}
                height={previewH}
                className="block h-full w-full object-contain"
              />
              {!deckLocked && (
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
              )}

              <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-black/75 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                <span>PVW</span>
                <span className="font-normal text-[#cbd5e1]">{previewScene.name}</span>
              </div>
            </div>
          )}

          {/* Compact Multiview side list when explicitly switched to Multivue */}
          {studioMode === 'multiview' && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:col-span-7">
              {activeCollection.scenes.map((scene) => (
                <SceneBankTile
                  key={scene.id}
                  scene={scene}
                  isProgram={scene.id === programScene.id}
                  isPreview={scene.id === previewScene.id}
                  locked={deckLocked}
                  onRegister={props.onRegisterMultiviewCanvas}
                  onPreview={() => props.onSelectScene(scene.id)}
                  onTakeDirect={() => props.onTakeSceneDirect(scene.id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Inline error/snapshot feedback (only when active) */}
        {(recordingError || snapshotFeedback || streamState.error) && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            {(recordingError || streamState.error) && (
              <span className="rounded-md bg-[#dc2626]/15 px-3 py-1 text-[#fca5a5] ring-1 ring-[#dc2626]/35">
                {recordingError || streamState.error}
              </span>
            )}
            {snapshotFeedback && (
              <span className="text-[#86efac]">{snapshotFeedback}</span>
            )}
          </div>
        )}

        {/* --- MIDDLE STAGE: LIVE SCENE THUMBNAIL BANK (mirrors reference 2x4 switcher bank) --- */}
        {studioMode !== 'multiview' && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {activeCollection.scenes.map((scene) => (
              <SceneBankTile
                key={scene.id}
                scene={scene}
                isProgram={scene.id === programScene.id && !showTestCard}
                isPreview={scene.id === previewScene.id}
                locked={deckLocked}
                onRegister={props.onRegisterMultiviewCanvas}
                onPreview={() => props.onSelectScene(scene.id)}
                onTakeDirect={() => props.onTakeSceneDirect(scene.id)}
              />
            ))}

            {/* Built-in live SMPTE Bars tile (just like "Bars" in reference screenshot) */}
            <button
              type="button"
              disabled={deckLocked}
              onClick={props.onToggleTestCard}
              className={`relative aspect-video overflow-hidden rounded-lg transition-all disabled:opacity-45 ${
                showTestCard
                  ? 'ring-2 ring-[#ef4444]'
                  : 'ring-1 ring-[#232936] hover:ring-[#404b61]'
              }`}
              title="Basculer la mire SMPTE WebGL"
            >
              <div className="grid h-full w-full grid-cols-7">
                <div className="bg-[#bfbfbf]" />
                <div className="bg-[#bfbf00]" />
                <div className="bg-[#00bfbf]" />
                <div className="bg-[#00bf00]" />
                <div className="bg-[#bf00bf]" />
                <div className="bg-[#bf0000]" />
                <div className="bg-[#0000bf]" />
              </div>
              <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                Mire
              </span>
            </button>

            {/* Quick "+ Scène" slot */}
            <button
              type="button"
              disabled={deckLocked}
              onClick={props.onCreateScene}
              className="flex aspect-video flex-col items-center justify-center gap-1 rounded-lg bg-[#0d1016] text-[#7d889c] ring-1 ring-dashed ring-[#2a3140] transition-colors hover:bg-[#141923] hover:text-[#e8edf5] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span className="text-[10px] font-medium">Nouvelle scène</span>
            </button>
          </div>
        )}

        {/* --- BOTTOM STAGE: 4-MODULE TACTILE BROADCAST SWITCHER DECK --- */}
        <section
          aria-label="Console de régie"
          className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-12"
        >
          {/* Module 1: Audio Quick Mute Matrix + Crimson Master Audio Bar */}
          <div className="flex flex-col justify-between gap-2 rounded-xl bg-[#11141b] p-2.5 ring-1 ring-[#222836] xl:col-span-3">
            <div className="grid grid-cols-3 gap-1.5">
              {deckAudioTracks.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  disabled={deckLocked}
                  onClick={() => props.onToggleTrackMute(track.id)}
                  className={`flex min-h-[36px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[9px] font-medium transition-colors disabled:opacity-45 ${
                    track.settings.muted
                      ? 'bg-[#0b0d11] text-[#687387] ring-1 ring-[#1e2430]'
                      : track.active
                        ? 'bg-[#1c2230] text-[#e8edf5] ring-1 ring-[#303a4f]'
                        : 'bg-[#141820] text-[#8e98aa] ring-1 ring-[#232936]'
                  }`}
                >
                  {track.settings.muted ? (
                    <VolumeX className="h-3 w-3 text-[#f87171]" />
                  ) : (
                    <Volume2 className="h-3 w-3 text-[#c4b5fd]" />
                  )}
                  <span className="max-w-full truncate">{track.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={props.onOpenMixerTab}
                title="Ouvrir le mixeur complet (8 filtres DSP)"
                aria-label="Ouvrir le mixeur audio"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1c212b] text-[#b4bed0] ring-1 ring-[#2c3445] hover:text-white"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={props.onToggleMicMute}
                className={`relative flex h-9 flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-full text-[11px] font-semibold transition-colors ${
                  audioMuted
                    ? 'bg-[#2a1518] text-[#fca5a5] ring-1 ring-[#dc2626]/50'
                    : 'bg-[#e14b4b] text-white hover:bg-[#dc2626]'
                }`}
              >
                {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{audioMuted ? 'Master coupé' : 'Master Audio'}</span>
                {/* Live embedded VU bar */}
                {!audioMuted && audioActive && (
                  <span
                    className="pointer-events-none absolute bottom-0 left-0 h-1 bg-white/70 transition-all duration-75"
                    style={{ width: `${Math.round(audioMetrics.levelNormalized * 100)}%` }}
                  />
                )}
              </button>
            </div>
          </div>

          {/* Module 2: Outputs (Enregistrer / Diffuser / Sorties) */}
          <div className="flex flex-col justify-between gap-1.5 rounded-xl bg-[#11141b] p-2.5 ring-1 ring-[#222836] xl:col-span-2">
            <button
              type="button"
              onClick={props.onToggleRecord}
              className={`inline-flex min-h-[34px] w-full items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors ${
                isRecording
                  ? 'bg-[#dc2626] text-white hover:bg-[#b91c1c]'
                  : 'bg-[#1a1f29] text-[#e8edf5] ring-1 ring-[#2b3344] hover:bg-[#232a38]'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span className="font-mono tabular-nums">{formatDuration(recordingSeconds)}</span>
                </>
              ) : (
                <>
                  <Circle className="h-3 w-3 text-[#ef4444]" />
                  <span>Enregistrer</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={props.onOpenStreamTab}
              className={`inline-flex min-h-[34px] w-full items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors ${
                isStreaming
                  ? 'bg-[#d97706] text-[#0a0c10] hover:bg-[#f59e0b]'
                  : 'bg-[#1a1f29] text-[#e8edf5] ring-1 ring-[#2b3344] hover:bg-[#232a38]'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>{isStreaming ? 'En direct' : 'Diffuser'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                props.onSetInspectorTab('base');
                props.onSetInspectorOpen(true);
              }}
              className="inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#161a23] px-2 text-[11px] font-medium text-[#9aa5b8] ring-1 ring-[#252b38] hover:text-white"
            >
              <span>Sorties · {activeCodec?.shortLabel ?? 'Codec'}</span>
            </button>
          </div>

          {/* Module 3: Cut / Transition Pads + Vertical Broadcast T-Bar */}
          <div className="flex items-stretch gap-2 rounded-xl bg-[#11141b] p-2.5 ring-1 ring-[#222836] xl:col-span-4">
            <div className="grid flex-1 grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={deckLocked || !canTransition}
                onClick={props.onTriggerCut}
                className="flex flex-col items-center justify-center gap-1 rounded-xl bg-[#1c212b] text-xs font-semibold text-[#e8edf5] ring-1 ring-[#2d3647] transition-colors hover:bg-[#272f3f] disabled:opacity-40"
              >
                <Scissors className="h-4 w-4 text-[#9aa5b8]" />
                <span>Cut</span>
              </button>

              <button
                type="button"
                disabled={deckLocked || !canTransition}
                onClick={props.onTriggerTransition}
                className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#1f293b] px-2 text-center text-xs font-semibold text-white ring-1 ring-[#3b82f6]/45 transition-colors hover:bg-[#26354d] disabled:opacity-40"
              >
                <span className="truncate">{transitionInfo.label}</span>
                {transitionConfig.type !== 'cut' && (
                  <span className="font-mono text-[10px] font-normal text-[#93c5fd]">
                    {transitionConfig.durationMs} ms
                  </span>
                )}
              </button>
            </div>

            <VerticalTBar
              value={tBarValue}
              disabled={deckLocked || !canTransition || !transitionInfo.supportsTBar}
              onChange={props.onChangeTBar}
            />

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => {
                  props.onSetInspectorTab('regie');
                  props.onSetInspectorOpen(true);
                }}
                title="Réglages des 7 transitions"
                className="inline-flex h-1/2 items-center justify-center rounded-lg bg-[#161a23] px-2.5 text-[10px] font-medium text-[#b4bed0] ring-1 ring-[#252b38] hover:text-white"
              >
                Régie
              </button>
              <button
                type="button"
                onClick={props.onCaptureSnapshot}
                title="Capture photo PNG"
                className="inline-flex h-1/2 items-center justify-center gap-1 rounded-lg bg-[#161a23] px-2.5 text-[10px] font-medium text-[#b4bed0] ring-1 ring-[#252b38] hover:text-white"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>PNG</span>
              </button>
            </div>
          </div>

          {/* Module 4: Collection Bank Switcher & Mode / Tools */}
          <div className="flex flex-col justify-between gap-1.5 rounded-xl bg-[#11141b] p-2.5 ring-1 ring-[#222836] xl:col-span-3">
            {/* < Collection > bank bar mirroring "< Bank A >" in reference */}
            <div className="flex items-center justify-between gap-1 rounded-lg bg-[#0b0d11] px-1 py-1 ring-1 ring-[#252b38]">
              <button
                type="button"
                disabled={collections.length <= 1}
                onClick={() => cycleCollection(-1)}
                aria-label="Collection précédente"
                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8e98aa] hover:bg-[#1c212b] hover:text-white disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-0 truncate text-[11px] font-semibold text-[#e8edf5]">
                {activeCollection.name}
              </span>
              <button
                type="button"
                disabled={collections.length <= 1}
                onClick={() => cycleCollection(1)}
                aria-label="Collection suivante"
                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8e98aa] hover:bg-[#1c212b] hover:text-white disabled:opacity-30"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Mode switcher pills */}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]">
              {(
                [
                  { id: 'studio', label: 'PGM/PVW' },
                  { id: 'simple', label: 'Simple' },
                  { id: 'multiview', label: 'Multi' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => props.onSelectStudioMode(m.id)}
                  className={`min-h-[28px] rounded-md text-[10px] font-semibold transition-colors ${
                    studioMode === m.id
                      ? 'bg-[#263042] text-white'
                      : 'text-[#8e98aa] hover:text-[#e8edf5]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Quick actions */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={props.onOpenAddSource}
                className="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg bg-[#3b82f6] text-[10px] font-semibold text-white hover:bg-[#2563eb]"
              >
                <Plus className="h-3 w-3" />
                <span>Source</span>
              </button>
              <button
                type="button"
                onClick={props.onToggleGuides}
                aria-pressed={showGuides}
                className={`inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg text-[10px] font-medium ring-1 ${
                  showGuides
                    ? 'bg-[#3b82f6]/18 text-[#93c5fd] ring-[#3b82f6]/45'
                    : 'bg-[#161a23] text-[#b4bed0] ring-[#252b38]'
                }`}
              >
                <Grid3x3 className="h-3 w-3" />
                <span>Repères</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  props.onSetInspectorTab('sources');
                  props.onSetInspectorOpen(!inspectorOpen);
                }}
                className="inline-flex min-h-[30px] items-center justify-center rounded-lg bg-[#161a23] text-[10px] font-medium text-[#e8edf5] ring-1 ring-[#252b38] hover:bg-[#1e2430]"
              >
                Calques
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* --- COLLAPSIBLE RIGHT BROADCAST INSPECTOR DRAWER --- */}
      {inspectorOpen && (
        <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[390px] flex-col border-l border-[#252b38] bg-[#12151c] shadow-2xl lg:static lg:z-auto lg:w-[376px] lg:max-w-none lg:shadow-none">
          <div className="flex items-center justify-between gap-2 border-b border-[#252b38] p-2">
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
                  className={`min-h-[36px] rounded-md px-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    inspectorTab === tab.id
                      ? 'bg-[#1f2633] text-white'
                      : 'text-[#8e98aa] hover:text-[#e8edf5]'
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
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#8e98aa] hover:bg-[#1f2633] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 pb-20 lg:max-h-[calc(100vh-52px)] lg:pb-4">
            {/* TAB 1: SCENES & COLLECTIONS */}
            {inspectorTab === 'scenes' && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e8edf5]">
                      <FolderOpen className="h-3.5 w-3.5 text-[#8e98aa]" />
                      <span>Collection de scènes</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => props.onCreateCollection(`Collection ${collections.length + 1}`)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#93c5fd] hover:underline"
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
                        className="h-9 flex-1 rounded-lg bg-[#0b0d11] px-3 text-xs text-[#e8edf5] ring-1 ring-[#3b82f6]"
                      />
                      <button
                        type="submit"
                        className="h-9 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold text-white"
                      >
                        OK
                      </button>
                    </form>
                  ) : (
                    <select
                      value={activeCollection.id}
                      onChange={(e) => props.onSelectCollection(e.target.value)}
                      aria-label="Sélectionner une collection de scènes"
                      className="h-10 w-full rounded-lg bg-[#0b0d11] px-3 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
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
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#151921] text-[11px] font-medium text-[#e8edf5] ring-1 ring-[#252b38]"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Renommer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onDuplicateCollection(activeCollection.id)}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#151921] text-[11px] font-medium text-[#e8edf5] ring-1 ring-[#252b38]"
                    >
                      <Copy className="h-3 w-3" />
                      <span>Dupliquer</span>
                    </button>
                    <button
                      type="button"
                      disabled={collections.length <= 1}
                      onClick={() => props.onDeleteCollection(activeCollection.id)}
                      aria-label="Supprimer la collection"
                      className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-[#151921] text-[#9aa5b8] ring-1 ring-[#252b38] hover:text-[#fca5a5] disabled:opacity-35"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3 border-t border-[#252b38] pt-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[#e8edf5]">
                      Scènes ({activeCollection.scenes.length})
                    </h2>
                    <button
                      type="button"
                      onClick={props.onCreateScene}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-[#3b82f6] px-2.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Créer</span>
                    </button>
                  </div>

                  <div className="divide-y divide-[#252b38] overflow-hidden rounded-lg bg-[#0e1014] ring-1 ring-[#252b38]">
                    {activeCollection.scenes.map((scene, index) => {
                      const isProgram = scene.id === programScene.id;
                      const isPreview = scene.id === previewScene.id;
                      const isEditing = editingSceneId === scene.id;

                      return (
                        <div
                          key={scene.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                            isProgram
                              ? 'bg-[#dc2626]/12'
                              : isPreview
                                ? 'bg-[#16a34a]/12'
                                : 'hover:bg-[#151921]'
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
                                className="h-8 flex-1 rounded bg-[#0b0d11] px-2 text-xs text-white ring-1 ring-[#3b82f6]"
                              />
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => props.onSelectScene(scene.id)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block truncate text-xs font-medium text-[#e8edf5]">
                                {scene.name}
                              </span>
                              <span className="text-[11px] text-[#7b869a] tabular-nums">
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
                              aria-label="Monter la scène"
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8e98aa] hover:bg-[#252b38] hover:text-white disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={index === activeCollection.scenes.length - 1}
                              onClick={() => props.onMoveScene(scene.id, 1)}
                              aria-label="Descendre la scène"
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8e98aa] hover:bg-[#252b38] hover:text-white disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => beginRenameScene(scene)}
                              aria-label="Renommer la scène"
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8e98aa] hover:bg-[#252b38] hover:text-white"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => props.onDuplicateScene(scene.id)}
                              aria-label="Dupliquer la scène"
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8e98aa] hover:bg-[#252b38] hover:text-white"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={activeCollection.scenes.length <= 1}
                              onClick={() => props.onDeleteScene(scene.id)}
                              aria-label="Supprimer la scène"
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8e98aa] hover:bg-[#dc2626]/20 hover:text-[#fca5a5] disabled:opacity-30"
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

            {/* TAB 2: SOURCES + 13 GPU VIDEO FILTERS */}
            {inspectorTab === 'sources' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate text-xs font-semibold text-[#e8edf5]">
                    {studioMode === 'studio' ? 'Aperçu' : 'Programme'} — {editableScene.name}
                  </h2>
                  <button
                    type="button"
                    onClick={props.onOpenAddSource}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md bg-[#3b82f6] px-2.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter</span>
                  </button>
                </div>

                {sourcesTopToBottom.length === 0 ? (
                  <p className="rounded-lg bg-[#0e1014] p-4 text-center text-xs text-[#8e98aa] ring-1 ring-[#252b38]">
                    Aucune source dans cette scène.
                  </p>
                ) : (
                  <div className="divide-y divide-[#252b38] overflow-hidden rounded-lg bg-[#0e1014] ring-1 ring-[#252b38]">
                    {sourcesTopToBottom.map((src, visualIndex) => {
                      const isSelected = src.id === selectedSourceId;
                      const parentGroup = src.parentGroupId
                        ? editableScene.sources.find((g) => g.id === src.parentGroupId)
                        : null;

                      return (
                        <div
                          key={src.id}
                          className={`flex items-center gap-1 px-2.5 py-2 transition-colors ${
                            isSelected ? 'bg-[#1c2331]' : 'hover:bg-[#151921]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => props.onSelectSource(src.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span
                              className={`block truncate text-xs font-medium ${
                                src.visible ? 'text-[#e8edf5]' : 'text-[#687387] line-through'
                              }`}
                            >
                              {parentGroup ? `↳ ${src.name}` : src.name}
                            </span>
                            <span className="block truncate text-[10px] text-[#7b869a]">
                              {getSourceTypeLabel(src.type)}
                              {parentGroup ? ` · ${parentGroup.name}` : ''}
                              {src.runtimeError ? ' · Erreur' : ''}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => props.onUpdateSource(src.id, { visible: !src.visible })}
                            aria-label={src.visible ? 'Masquer' : 'Afficher'}
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded ${
                              src.visible ? 'text-[#b4bed0] hover:bg-[#252b38]' : 'text-[#687387]'
                            }`}
                          >
                            {src.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onUpdateSource(src.id, { locked: !src.locked })}
                            aria-label={src.locked ? 'Déverrouiller' : 'Verrouiller'}
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded ${
                              src.locked ? 'text-[#eab308]' : 'text-[#687387] hover:bg-[#252b38]'
                            }`}
                          >
                            {src.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            disabled={visualIndex === 0}
                            onClick={() => props.onMoveSourceOrder(src.id, 1)}
                            aria-label="Monter la couche"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8e98aa] hover:bg-[#252b38] disabled:opacity-25"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={visualIndex === sourcesTopToBottom.length - 1}
                            onClick={() => props.onMoveSourceOrder(src.id, -1)}
                            aria-label="Descendre la couche"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8e98aa] hover:bg-[#252b38] disabled:opacity-25"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onDuplicateSource(src.id)}
                            aria-label="Dupliquer la source"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8e98aa] hover:bg-[#252b38]"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onDeleteSource(src.id)}
                            aria-label="Supprimer la source"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8e98aa] hover:bg-[#dc2626]/20 hover:text-[#fca5a5]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedSource && (
                  <div className="border-t border-[#252b38] pt-4">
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

            {/* TAB 3: RÉGIE & TRANSITIONS */}
            {inspectorTab === 'regie' && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-sm font-semibold text-[#e8edf5]">Transitions de régie</h2>
                  <p className="mt-1 text-xs text-[#8e98aa]">
                    Réglez les 7 transitions puis pilotez-les avec Cut, le bouton transition ou la
                    barre verticale T-Bar de la console.
                  </p>
                </div>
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

            {/* TAB 4: BASE AUDIO / FORMAT / ENCODER */}
            {inspectorTab === 'base' && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <h2 className="text-sm font-semibold text-[#e8edf5]">Audio principal</h2>
                  <VuMeter metrics={audioMetrics} muted={audioMuted} active={audioActive} />

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#9aa5b8]">Gain général</span>
                      <span className="font-mono tabular-nums text-[#e8edf5]">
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
                      <span className="text-xs text-[#8e98aa]">Microphone</span>
                      <select
                        value={selectedAudioDeviceId}
                        onChange={(e) => props.onSelectAudioDevice(e.target.value)}
                        disabled={isRecording}
                        className="h-10 w-full rounded-lg bg-[#0b0d11] px-3 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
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
                    aria-pressed={testToneEnabled}
                    className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-3 text-xs font-medium ring-1 ${
                      testToneEnabled
                        ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                        : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Tonalité de test 1 kHz (−18 dBFS)</span>
                    </span>
                    <span>{testToneEnabled ? 'Active' : 'Coupée'}</span>
                  </button>
                </div>

                <div className="space-y-4 border-t border-[#252b38] pt-5">
                  <h2 className="text-sm font-semibold text-[#e8edf5]">Format et encodage</h2>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isRecording}
                      onClick={() => props.onSelectOrientation('landscape')}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium ring-1 disabled:opacity-45 ${
                        orientation === 'landscape'
                          ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                          : 'bg-[#151921] text-[#b4bed0] ring-[#252b38]'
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
                          ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                          : 'bg-[#151921] text-[#b4bed0] ring-[#252b38]'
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
                            ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                            : 'bg-[#151921] text-[#b4bed0] ring-[#252b38]'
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
                            ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                            : 'bg-[#151921] text-[#b4bed0] ring-[#252b38]'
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
                            ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                            : 'bg-[#151921] text-[#b4bed0] ring-[#252b38]'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>

                  {supportedCodecs.length > 0 && (
                    <label className="block space-y-1.5">
                      <span className="text-xs text-[#8e98aa]">Conteneur / codec</span>
                      <select
                        value={selectedMimeType}
                        onChange={(e) => props.onSelectMimeType(e.target.value)}
                        disabled={isRecording}
                        className="h-10 w-full rounded-lg bg-[#0b0d11] px-3 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
                      >
                        {supportedCodecs.map((codec) => (
                          <option key={codec.mimeType} value={codec.mimeType}>
                            {codec.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {!hasMp4Support && (
                    <p className="text-[11px] leading-relaxed text-[#eab308]">
                      MP4 natif non exposé par ce navigateur : enregistrement WebM réel. Sur Android
                      natif, MediaCodec + MediaMuxer produisent du MP4 H.264/AAC matériel.
                    </p>
                  )}

                  <div className="space-y-1 border-t border-[#252b38] pt-3 text-[11px] text-[#7b869a]">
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
      )}
    </div>
  );
}
