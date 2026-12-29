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
} from './engine/codecSupport';
import { MediaSourceRegistry } from './engine/MediaSourceRegistry';
import { SceneCompositor } from './engine/SceneCompositor';
import { loadSceneCollections, saveSceneCollections } from './engine/sceneStorage';
import { AddSourceModal } from './components/AddSourceModal';
import { AndroidProjectView } from './components/AndroidProjectView';
import { AudioMixerView } from './components/AudioMixerView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { RecordingsView } from './components/RecordingsView';
import { StreamingView } from './components/StreamingView';
import { StudioSidebar } from './components/StudioSidebar';
import { StudioWorkspace, type InspectorTab } from './components/StudioWorkspace';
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
  type StreamConfig,
  type StreamRuntimeState,
} from './types/streaming';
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

export default function App() {
  const initialCollectionsRef = useRef<SceneCollection[] | null>(null);
  if (initialCollectionsRef.current === null) {
    initialCollectionsRef.current = loadSceneCollections();
  }
  const initCols = initialCollectionsRef.current;
  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [collections, setCollections] = useState<SceneCollection[]>(initCols);
  const [activeCollectionId, setActiveCollectionId] = useState<string>(initCols[0].id);
  const [studioMode, setStudioMode] = useState<StudioMode>('studio');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('sources');
  const [batteryInfo, setBatteryInfo] = useState<{ level: number; charging: boolean } | null>(null);
  const [streamConfig, setStreamConfig] = useState<StreamConfig>(INITIAL_STREAM_CONFIG);
  const [streamState, setStreamState] = useState<StreamRuntimeState>(INITIAL_STREAM_STATE);
  const [previewSceneId, setPreviewSceneId] = useState<string>(
    () => initCols[0].scenes[1]?.id ?? initCols[0].activeSceneId
  );
  const [transitionConfig, setTransitionConfig] = useState<TransitionConfig>(
    DEFAULT_TRANSITION_CONFIG
  );
  const [hasCustomStinger, setHasCustomStinger] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [addSourceOpen, setAddSourceOpen] = useState(false);

  const [showTestCard, setShowTestCard] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  const [orientation, setOrientation] = useState<VideoOrientation>('landscape');
  const [resolution, setResolution] = useState<ResolutionPreset>('720p');
  const [fpsPreset, setFpsPreset] = useState<FrameRatePreset>(30);
  const [measuredFps, setMeasuredFps] = useState(0);
  const [bitrate, setBitrate] = useState<BitratePreset>(4500000);

  const supportedCodecs = useMemo(() => detectSupportedCodecs(), []);
  const [selectedMimeType, setSelectedMimeType] = useState<string>(
    () => supportedCodecs[0]?.mimeType ?? ''
  );

  const [devices, setDevices] = useState<StudioDeviceList>({
    videoInputs: [],
    audioInputs: [],
  });
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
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
  >({
    mic: createDefaultTrackSettings('mic', 'Microphone'),
  });
  const [audioSampleRate, setAudioSampleRate] = useState<number | null>(null);
  const [glRendererName, setGlRendererName] = useState('WebGL 1.0');

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBytes, setRecordedBytes] = useState(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [snapshotFeedback, setSnapshotFeedback] = useState<string | null>(null);
  const [recordedAssets, setRecordedAssets] = useState<RecordedAsset[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const registryRef = useRef<MediaSourceRegistry>(new MediaSourceRegistry());
  const compositorRef = useRef<SceneCompositor | null>(null);
  const audioEngineRef = useRef<AudioCaptureEngine | null>(null);
  const streamEngineRef = useRef<StreamEngine>(new StreamEngine());
  const streamVideoTrackStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartTimeRef = useRef(0);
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

  const previewScene = useMemo(
    () =>
      activeCollection.scenes.find((s) => s.id === previewSceneId) ??
      activeCollection.scenes.find((s) => s.id !== programScene.id) ??
      programScene,
    [activeCollection.scenes, previewSceneId, programScene]
  );

  // In Studio Mode edits apply safely to Preview (off-air); otherwise to Program
  const activeScene = studioMode === 'studio' ? previewScene : programScene;

  const swapPreviewRef = useRef(transitionConfig.swapPreviewAfterTransition);
  useEffect(() => {
    swapPreviewRef.current = transitionConfig.swapPreviewAfterTransition;
  }, [transitionConfig.swapPreviewAfterTransition]);

  const { width: outputWidth, height: outputHeight } = useMemo(
    () => getOutputDimensions(resolution, orientation),
    [resolution, orientation]
  );

  // Persist collections to localStorage
  useEffect(() => {
    saveSceneCollections(collections);
  }, [collections]);

  useEffect(() => {
    assetsRef.current = recordedAssets;
  }, [recordedAssets]);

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
      });
    } catch {
      // Ignore enumeration errors
    }
  }, []);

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
            setCollections((prev) =>
              prev.map((col) =>
                col.scenes.some((s) => s.id === toSceneId)
                  ? { ...col, activeSceneId: toSceneId, updatedAt: Date.now() }
                  : col
              )
            );
            if (swapPreviewRef.current) {
              setPreviewSceneId(fromSceneId);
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
      void streamEngineRef.current.stop(true);
      streamVideoTrackStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      registryRef.current.disposeAll();
      compositorRef.current?.dispose();
      compositorRef.current = null;
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
      assetsRef.current.forEach((asset) => URL.revokeObjectURL(asset.url));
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
    compositor.updateState({
      scenes: activeCollection.scenes,
      programSceneId: programScene.id,
      previewSceneId: previewScene.id,
      showTestCard,
      studioMode,
    });
  }, [
    activeCollection.scenes,
    programScene.id,
    previewScene.id,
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
      const targetId = activeScene.id;
      mutateActiveCollection((col) => ({
        ...col,
        scenes: col.scenes.map((scn) => (scn.id === targetId ? updater(scn) : scn)),
      }));
    },
    [mutateActiveCollection, activeScene.id]
  );

  // --- Collection Actions ---
  const handleCreateCollection = useCallback((name: string) => {
    const fresh = createDefaultCollection();
    fresh.name = name;
    setCollections((prev) => [...prev, fresh]);
    setActiveCollectionId(fresh.id);
    setSelectedSourceId(null);
  }, []);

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
        return remaining;
      });
    },
    [activeCollectionId]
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
        setPreviewSceneId(sceneId);
      }
    },
    [studioMode, programScene.id, transitionConfig, mutateActiveCollection]
  );

  const handleTriggerCut = useCallback(() => {
    if (previewScene.id === programScene.id) return;
    compositorRef.current?.startTransition(programScene.id, previewScene.id, {
      ...transitionConfig,
      type: 'cut',
      durationMs: 0,
    });
  }, [previewScene.id, programScene.id, transitionConfig]);

  const handleTriggerTransition = useCallback(() => {
    if (previewScene.id === programScene.id) return;
    setShowTestCard(false);
    compositorRef.current?.startTransition(programScene.id, previewScene.id, transitionConfig);
  }, [previewScene.id, programScene.id, transitionConfig]);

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

      // Apply live audio/video properties immediately and keep Mixer in sync
      const runtime = registryRef.current.get(sourceId);
      if (patch.volume !== undefined || patch.muted !== undefined || patch.name !== undefined) {
        const src = activeScene.sources.find((s) => s.id === sourceId);
        const vol = patch.volume ?? src?.volume ?? 1;
        const muted = patch.muted ?? src?.muted ?? false;
        if (patch.volume !== undefined || patch.muted !== undefined) {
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
              volume: vol,
              muted,
            },
          };
        });
      }
      if (patch.loop !== undefined) {
        if (runtime?.video) runtime.video.loop = patch.loop;
        if (runtime?.audio) runtime.audio.loop = patch.loop;
      }
    },
    [mutateActiveScene, activeScene.sources]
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

  const handleAddSource = useCallback(
    (type: SourceType) => {
      const source = createSource(type);
      mutateActiveScene((scene) => ({
        ...scene,
        sources: [...scene.sources, source],
      }));
      setSelectedSourceId(source.id);
      setShowTestCard(false);
    },
    [mutateActiveScene]
  );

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
      registryRef.current.disposeSource(sourceId);
      audioEngineRef.current?.detachAux(sourceId);
      compositorRef.current?.clearSourceLut(sourceId);
      compositorRef.current?.clearSourceMask(sourceId);
      compositorRef.current?.clearSourceDelayBuffer(sourceId);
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
    [mutateActiveScene, selectedSourceId]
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
    async (source: StudioSource, audioOnly: boolean) => {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        handleUpdateSource(source.id, {
          runtimeError:
            'La capture d’écran / son interne (getDisplayMedia) n’est pas disponible sur ce navigateur mobile. Utilisez l’application Android native (MediaProjection / AudioPlaybackCapture).',
        });
        return;
      }

      handleUpdateSource(source.id, {
        runtimeError: null,
        runtimeStatus: 'Sélection en cours…',
      });

      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });

        const video = document.createElement('video');
        video.srcObject = stream;
        video.playsInline = true;
        video.muted = true;
        video.autoplay = true;
        await video.play();

        registryRef.current.setStream(source.id, stream, video);

        if (stream.getAudioTracks().length > 0) {
          const engine = ensureAudioEngine();
          await engine.resume();
          const initial =
            audioTracksSettingsRef.current[source.id] ??
            createDefaultTrackSettings(source.id, source.name);
          setAudioTracksSettings((prev) => ({ ...prev, [source.id]: initial }));
          engine.attachAuxStream(source.id, source.name, stream, initial);
        } else if (audioOnly) {
          handleUpdateSource(source.id, {
            runtimeError:
              'Aucune piste audio n’a été partagée. Relancez la capture en cochant « Partager l’audio ».',
            runtimeStatus: null,
          });
          return;
        }

        // Stop gracefully when user clicks browser "Stop sharing"
        stream.getTracks().forEach((track) => {
          track.onended = () => {
            registryRef.current.disposeSource(source.id);
            audioEngineRef.current?.detachAux(source.id);
            handleUpdateSource(source.id, { runtimeStatus: 'Partage arrêté' });
          };
        });

        handleUpdateSource(source.id, {
          runtimeError: null,
          runtimeStatus:
            stream.getAudioTracks().length > 0
              ? 'Capture active (vidéo + audio)'
              : 'Capture vidéo active',
        });
      } catch (err) {
        handleUpdateSource(source.id, {
          runtimeError: formatMediaError(err, 'Capture d’écran annulée ou refusée.'),
          runtimeStatus: null,
        });
      }
    },
    [handleUpdateSource, ensureAudioEngine]
  );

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
      const videoStream = canvas.captureStream(fpsPreset);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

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
      recordStartTimeRef.current = performance.now();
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
        const duration = (performance.now() - recordStartTimeRef.current) / 1000;
        const blob = new Blob(chunksRef.current, { type: activeCodec.mimeType });
        chunksRef.current = [];
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          setRecordedAssets((prev) => [
            {
              id: generateId('rec'),
              kind: 'video',
              filename: buildRecordingFilename(activeCodec.extension),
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
            },
            ...prev,
          ]);
        }
        videoStream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        setRecordingSeconds(0);
        setRecordedBytes(0);
        recorderRef.current = null;
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((performance.now() - recordStartTimeRef.current) / 1000);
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
  ]);

  const handleCaptureSnapshot = useCallback(async () => {
    const compositor = compositorRef.current;
    if (!compositor) return;
    const blob = await compositor.captureSnapshot();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const filename = buildRecordingFilename('png');
    setRecordedAssets((prev) => [
      {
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
      },
      ...prev,
    ]);
    setSnapshotFeedback(`Capture enregistrée : ${filename}`);
    window.setTimeout(() => setSnapshotFeedback(null), 3000);
  }, [outputWidth, outputHeight, fpsPreset]);

  const handleDeleteAsset = useCallback((id: string) => {
    setRecordedAssets((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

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

  const handleToggleStream = useCallback(async () => {
    const engine = streamEngineRef.current;
    if (engine.isActive() || streamState.status === 'connecting') {
      await engine.stop(false);
      streamVideoTrackStreamRef.current?.getTracks().forEach((t) => t.stop());
      streamVideoTrackStreamRef.current = null;
      setStreamState((prev) => ({ ...prev, status: 'stopped', measuredKbps: 0 }));
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const audioEngine = ensureAudioEngine();
    await audioEngine.resume();
    const videoStream = canvas.captureStream(fpsPreset);
    streamVideoTrackStreamRef.current = videoStream;
    const mixed = new MediaStream([
      ...videoStream.getVideoTracks(),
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
          streamVideoTrackStreamRef.current?.getTracks().forEach((t) => t.stop());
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

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0c0c12] text-[#f4f4f8]">
      {/* Top Broadcast Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#202032] bg-[#11111a] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7c3aed] shadow-[0_0_16px_rgba(124,58,237,0.45)]">
            <Play className="h-4 w-4 fill-white text-white" />
          </div>
          <span className="truncate text-[15px] font-bold tracking-tight text-white sm:text-[17px]">
            Studio Mobile
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Real status pill */}
          {isLive ? (
            <button
              type="button"
              onClick={() => setActiveTab('stream')}
              className="flex items-center gap-1.5 rounded-full border border-[#22c55e]/30 bg-[#10291c] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#4ade80] transition-colors hover:bg-[#143524] sm:px-3"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#22c55e]" />
              EN DIRECT
            </button>
          ) : streamState.status === 'connecting' ? (
            <button
              type="button"
              onClick={() => setActiveTab('stream')}
              className="flex items-center gap-1.5 rounded-full border border-[#f59e0b]/35 bg-[#2a2010] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#fbbf24] sm:px-3"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#f59e0b]" />
              CONNEXION
            </button>
          ) : isRecording ? (
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className="flex items-center gap-1.5 rounded-full border border-[#ef4444]/40 bg-[#2d1418] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#f87171] sm:px-3"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#ef4444]" />
              REC
            </button>
          ) : (
            <span className="flex items-center gap-1.5 rounded-full border border-[#27273b] bg-[#181824] px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#9898b0] sm:px-3">
              <span className="h-2 w-2 rounded-full bg-[#5b5b75]" />
              <span className="hidden sm:inline">HORS LIGNE</span>
              <span className="sm:hidden">PRÊT</span>
            </span>
          )}

          {/* Real duration timer */}
          <span
            className={`hidden rounded-full border border-[#27273b] bg-[#181824] px-3 py-1 font-mono text-[12px] tabular-nums sm:inline-flex ${
              headerTimerSec > 0 ? 'text-white' : 'text-[#7c7c96]'
            }`}
          >
            {formatDuration(headerTimerSec)}
          </span>

          {/* Real resolution & FPS */}
          <span className="hidden rounded-full border border-[#27273b] bg-[#181824] px-3 py-1 text-[12px] font-medium tabular-nums text-[#e2e2f0] lg:inline-flex">
            {resolution} · {displayFps} FPS
          </span>

          {/* Measured bitrate when live, encoder target otherwise */}
          <span
            title={
              isLive
                ? 'Débit montant mesuré en temps réel'
                : 'Débit vidéo configuré pour l’encodage'
            }
            className="hidden items-center gap-1 rounded-full border border-[#27273b] bg-[#181824] px-3 py-1 text-[12px] font-medium tabular-nums text-[#e2e2f0] md:inline-flex"
          >
            <Upload
              className={`h-3.5 w-3.5 ${
                isLive || isRecording ? 'text-[#22c55e]' : 'text-[#7c7c96]'
              }`}
            />
            {headerBitrateMbps} Mbps
          </span>

          {/* Real battery readout via Battery Status API — hidden if unsupported */}
          {batteryInfo !== null && (
            <span
              title="Niveau de batterie réel de l’appareil"
              className="hidden items-center gap-1.5 rounded-full border border-[#27273b] bg-[#181824] px-2.5 py-1 text-[12px] font-medium tabular-nums text-[#e2e2f0] sm:inline-flex"
            >
              {batteryInfo.charging ? (
                <BatteryCharging className="h-4 w-4 text-[#22c55e]" />
              ) : (
                <Battery
                  className={`h-4 w-4 ${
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
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#27273b] bg-[#181824] text-[#b4b4cc] transition-colors hover:border-[#7c3aed]/60 hover:bg-[#202033] hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <StudioSidebar
          activeTab={activeTab}
          studioMode={studioMode}
          inspectorOpen={inspectorOpen}
          inspectorTab={inspectorTab}
          isStreaming={isStreaming}
          recordingsCount={recordedAssets.length}
          onSelectTab={handleSelectSidebarTab}
          onSelectMulticam={handleSelectMulticam}
          onOpenInspector={openInspectorAt}
        />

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
            recordingSeconds={recordingSeconds}
            recordedBytes={recordedBytes}
            recordingError={recordingError}
            snapshotFeedback={snapshotFeedback}
            streamConfig={streamConfig}
            streamState={streamState}
            onOpenStreamTab={() => setActiveTab('stream')}
            onOpenMixerTab={() => setActiveTab('mixer')}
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
          onStartScreenCapture={(src, audioOnly) => void handleStartScreenCapture(src, audioOnly)}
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
            onStartMic={() => void ensureMicAttached(selectedAudioDeviceId || undefined)}
            onToggleTestTone={() => void handleToggleTestTone()}
            onChangeMasterGain={setAudioGain}
            onToggleMasterMute={() => setAudioMuted((v) => !v)}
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
            onDelete={handleDeleteAsset}
            onGoToStudio={() => setActiveTab('studio')}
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
    </div>
  );
}
