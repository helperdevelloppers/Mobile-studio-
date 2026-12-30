import { useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Camera,
  ChevronLeft,
  ChevronRight,
  FlipHorizontal2,
  FolderPlus,
  Globe,
  Maximize2,
  Minimize2,
  MonitorUp,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  alignTransform,
  getSourceTypeLabel,
  isAudioOnlySource,
  type AlignmentPreset,
  type SceneItem,
  type SourceTransform,
  type StudioSource,
} from '../types/scenes';
import type { StudioDeviceList } from '../types/studio';
import {
  countActiveVideoFilters,
  type VideoFilterChain,
} from '../types/videoFilters';
import { VideoFiltersPanel } from './VideoFiltersPanel';

interface SourceInspectorProps {
  source: StudioSource;
  activeScene: SceneItem;
  allScenes: SceneItem[];
  devices: StudioDeviceList;
  onUpdateSource: (id: string, patch: Partial<StudioSource>) => void;
  onUpdateTransform: (id: string, patch: Partial<SourceTransform>) => void;
  onRefreshDevices: () => void;
  onStartCameraSource: (source: StudioSource) => void;
  onStopCameraSource: (sourceId: string) => void;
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
}

const ALIGN_BUTTONS: { id: AlignmentPreset; label: string; icon: typeof AlignStartHorizontal }[] = [
  { id: 'left', label: 'Aligner à gauche', icon: AlignStartHorizontal },
  { id: 'centerX', label: 'Centrer horizontalement', icon: AlignCenterHorizontal },
  { id: 'right', label: 'Aligner à droite', icon: AlignEndHorizontal },
  { id: 'top', label: 'Aligner en haut', icon: AlignStartVertical },
  { id: 'centerY', label: 'Centrer verticalement', icon: AlignCenterVertical },
  { id: 'bottom', label: 'Aligner en bas', icon: AlignEndVertical },
  { id: 'fit', label: 'Ajuster (85 %)', icon: Minimize2 },
  { id: 'fill', label: 'Plein écran', icon: Maximize2 },
  { id: 'reset', label: 'Réinitialiser', icon: RotateCcw },
];

export function SourceInspector({
  source,
  activeScene,
  allScenes,
  devices,
  onUpdateSource,
  onUpdateTransform,
  onRefreshDevices,
  onStartCameraSource,
  onStopCameraSource,
  onStartScreenCapture,
  onLoadImageFile,
  onLoadSlideshowFiles,
  onSlideshowStep,
  onLoadVideoFile,
  onLoadAudioFile,
  onToggleMediaPlay,
  onLoadNetworkStream,
  onLoadLutFile,
  onClearLutFile,
  onLoadMaskFile,
  onClearMaskFile,
}: SourceInspectorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [section, setSection] = useState<'props' | 'filters'>('props');
  const t = source.transform;
  const audioOnly = isAudioOnlySource(source.type);
  const supportsVideoFilters = !audioOnly && source.type !== 'group';
  const activeFilterCount = countActiveVideoFilters(source.videoFilters);
  const activeSection = supportsVideoFilters ? section : 'props';
  const availableGroups = activeScene.sources.filter(
    (s) => s.type === 'group' && s.id !== source.id
  );
  const otherScenes = allScenes.filter((s) => s.id !== activeScene.id);

  const handleFilePick = (accept: string, multiple = false) => {
    const input = fileInputRef.current;
    if (!input) return;
    input.accept = accept;
    input.multiple = multiple;
    input.value = '';
    input.click();
  };

  return (
    <div className="space-y-5">
      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length === 0) return;
          if (source.type === 'image') onLoadImageFile(source.id, files[0]);
          else if (source.type === 'slideshow') onLoadSlideshowFiles(source.id, files);
          else if (source.type === 'video') onLoadVideoFile(source.id, files[0]);
          else if (source.type === 'audio') onLoadAudioFile(source.id, files[0]);
        }}
      />

      {/* Name & Type Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[#8e98aa]">
          <span>{getSourceTypeLabel(source.type)}</span>
          {source.locked && <span className="text-[#eab308]">Verrouillée</span>}
        </div>
        <input
          type="text"
          value={source.name}
          onChange={(e) => onUpdateSource(source.id, { name: e.target.value })}
          aria-label="Nom de la source"
          className="h-9 w-full rounded-lg bg-[#0b0d11] px-3 text-xs font-medium text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6]"
        />
      </div>

      {/* Relink or runtime error banners */}
      {source.needsRelink && (
        <p className="rounded-lg bg-[#eab308]/12 px-3 py-2 text-[11px] leading-relaxed text-[#fde047] ring-1 ring-[#eab308]/30">
          Fichier précédent ({source.fileName}) à réassocier après rechargement de la page.
        </p>
      )}
      {source.runtimeError && (
        <p className="rounded-lg bg-[#dc2626]/12 px-3 py-2 text-[11px] leading-relaxed text-[#fca5a5] ring-1 ring-[#dc2626]/30">
          {source.runtimeError}
        </p>
      )}
      {source.runtimeStatus && !source.runtimeError && (
        <p className="text-[11px] text-[#93c5fd]">{source.runtimeStatus}</p>
      )}

      {/* Compact section switcher for visual layers: Properties | Video Filters */}
      {supportsVideoFilters && (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0b0d11] p-1 ring-1 ring-[#252b38]">
          <button
            type="button"
            onClick={() => setSection('props')}
            className={`min-h-[34px] rounded-md text-xs font-medium transition-colors ${
              activeSection === 'props'
                ? 'bg-[#1f2633] text-white'
                : 'text-[#8e98aa] hover:text-[#e8edf5]'
            }`}
          >
            Propriétés
          </button>
          <button
            type="button"
            onClick={() => setSection('filters')}
            className={`min-h-[34px] rounded-md text-xs font-medium transition-colors ${
              activeSection === 'filters'
                ? 'bg-[#1f2633] text-white'
                : 'text-[#8e98aa] hover:text-[#e8edf5]'
            }`}
          >
            Filtres vidéo{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>
        </div>
      )}

      {activeSection === 'filters' && supportsVideoFilters ? (
        <VideoFiltersPanel
          sourceId={source.id}
          filters={source.videoFilters}
          onChange={(nextFilters: VideoFilterChain) =>
            onUpdateSource(source.id, { videoFilters: nextFilters })
          }
          onLoadLutFile={onLoadLutFile}
          onClearLutFile={onClearLutFile}
          onLoadMaskFile={onLoadMaskFile}
          onClearMaskFile={onClearMaskFile}
        />
      ) : (
        <>
      {/* --- TYPE-SPECIFIC REAL CONTROLS --- */}
      {(source.type === 'camera' || source.type === 'uvc_camera') && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onStartCameraSource(source)}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold text-white hover:bg-[#2563eb]"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Activer</span>
            </button>
            <button
              type="button"
              onClick={() => onStopCameraSource(source.id)}
              className="min-h-[38px] rounded-lg bg-[#1c212b] px-3 text-xs font-medium text-[#e8edf5] hover:bg-[#252c39]"
            >
              Arrêter
            </button>
          </div>

          {source.type === 'camera' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const next: StudioSource = { ...source, facing: 'user', deviceId: '', mirror: true };
                  onUpdateSource(source.id, { facing: 'user', deviceId: '', mirror: true });
                  onStartCameraSource(next);
                }}
                className={`min-h-[36px] rounded-lg text-xs font-medium ring-1 ${
                  source.facing !== 'environment'
                    ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                    : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
                }`}
              >
                Avant
              </button>
              <button
                type="button"
                onClick={() => {
                  const next: StudioSource = {
                    ...source,
                    facing: 'environment',
                    deviceId: '',
                    mirror: false,
                  };
                  onUpdateSource(source.id, { facing: 'environment', deviceId: '', mirror: false });
                  onStartCameraSource(next);
                }}
                className={`min-h-[36px] rounded-lg text-xs font-medium ring-1 ${
                  source.facing === 'environment'
                    ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                    : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
                }`}
              >
                Arrière
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#8e98aa]">
              <span>{source.type === 'uvc_camera' ? 'Périphérique USB (UVC)' : 'Périphérique'}</span>
              <button
                type="button"
                onClick={onRefreshDevices}
                className="inline-flex items-center gap-1 text-[11px] text-[#93c5fd] hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Actualiser</span>
              </button>
            </div>
            <select
              value={source.deviceId ?? ''}
              onChange={(e) => {
                const nextId = e.target.value;
                onUpdateSource(source.id, { deviceId: nextId });
              }}
              className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
            >
              <option value="">
                {source.type === 'uvc_camera' ? 'Sélectionner une caméra USB…' : 'Automatique'}
              </option>
              {devices.videoInputs.map((d, idx) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Caméra ${idx + 1}`}
                </option>
              ))}
            </select>
            {source.type === 'uvc_camera' && devices.videoInputs.length === 0 && (
              <p className="text-[11px] text-[#8e98aa]">
                Aucune caméra USB détectée. Branchez une webcam/carte UVC (adaptateur OTG sur Android)
                puis cliquez sur Actualiser.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateSource(source.id, { mirror: !source.mirror })}
              className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-medium ring-1 ${
                source.mirror
                  ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                  : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              <span>Miroir</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSource(source.id, {
                  scaleMode: source.scaleMode === 'contain' ? 'cover' : 'contain',
                })
              }
              className="min-h-[36px] flex-1 rounded-lg bg-[#151921] text-xs font-medium text-[#e8edf5] ring-1 ring-[#252b38]"
            >
              {source.scaleMode === 'contain' ? 'Contenir' : 'Remplir'}
            </button>
          </div>
        </div>
      )}

      {source.type === 'image' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <button
            type="button"
            onClick={() => handleFilePick('image/*', false)}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold text-white hover:bg-[#2563eb]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{source.fileName ? 'Changer l’image' : 'Choisir une image locale'}</span>
          </button>
          {source.fileName && (
            <p className="truncate font-mono text-[11px] text-[#8e98aa]">{source.fileName}</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onUpdateSource(source.id, { mirror: !source.mirror })}
              className={`min-h-[36px] flex-1 rounded-lg text-xs font-medium ring-1 ${
                source.mirror
                  ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                  : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
              }`}
            >
              Miroir
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSource(source.id, {
                  scaleMode: source.scaleMode === 'contain' ? 'cover' : 'contain',
                })
              }
              className="min-h-[36px] flex-1 rounded-lg bg-[#151921] text-xs font-medium text-[#e8edf5] ring-1 ring-[#252b38]"
            >
              {source.scaleMode === 'contain' ? 'Contenir' : 'Remplir'}
            </button>
          </div>
        </div>
      )}

      {source.type === 'slideshow' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <button
            type="button"
            onClick={() => handleFilePick('image/*', true)}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold text-white hover:bg-[#2563eb]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Choisir les images du diaporama</span>
          </button>

          {(source.slideCount ?? 0) > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSlideshowStep(source.id, -1)}
                aria-label="Image précédente"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#1c212b] text-[#e8edf5]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateSource(source.id, { playing: source.playing === false })}
                className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1c212b] text-xs font-medium text-[#e8edf5]"
              >
                {source.playing === false ? (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Lire</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSlideshowStep(source.id, 1)}
                aria-label="Image suivante"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#1c212b] text-[#e8edf5]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs text-[#8e98aa]">
              <span>Intervalle</span>
              <span className="font-mono tabular-nums text-[#e8edf5]">
                {source.slideIntervalSec ?? 4} s
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              step={1}
              value={source.slideIntervalSec ?? 4}
              onChange={(e) =>
                onUpdateSource(source.id, { slideIntervalSec: Number(e.target.value) })
              }
              className="studio-slider w-full"
            />
          </label>
        </div>
      )}

      {(source.type === 'video' || source.type === 'audio') && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <button
            type="button"
            onClick={() =>
              handleFilePick(source.type === 'video' ? 'video/*' : 'audio/*', false)
            }
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold text-white hover:bg-[#2563eb]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>
              {source.fileName
                ? 'Changer le fichier'
                : source.type === 'video'
                  ? 'Importer une vidéo locale'
                  : 'Importer un fichier audio'}
            </span>
          </button>
          {source.fileName && (
            <p className="truncate font-mono text-[11px] text-[#8e98aa]">{source.fileName}</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onToggleMediaPlay(source)}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1c212b] text-xs font-medium text-[#e8edf5]"
            >
              {source.playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{source.playing ? 'Pause' : 'Lire'}</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSource(source.id, { loop: !source.loop })}
              className={`min-h-[36px] flex-1 rounded-lg text-xs font-medium ring-1 ${
                source.loop
                  ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                  : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
              }`}
            >
              Boucle : {source.loop ? 'Oui' : 'Non'}
            </button>
          </div>
          <AudioControlsRow source={source} onUpdateSource={onUpdateSource} />
        </div>
      )}

      {source.type === 'screen' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          {!navigator.mediaDevices?.getDisplayMedia ? (
            <p className="rounded-lg bg-[#f59e0b]/15 px-3 py-2 text-[11px] leading-relaxed text-[#fde68a] ring-1 ring-[#f59e0b]/35">
              La capture d’écran web n’est pas disponible sur ce navigateur mobile. Ouvrez Studio
              Mobile sur Chrome/Edge/Firefox ordinateur, ou utilisez l’app Android native (
              <span className="font-mono">MediaProjection</span>).
            </p>
          ) : (() => {
            try {
              return window.self !== window.top;
            } catch {
              return true;
            }
          })() ? (
            <p className="rounded-lg bg-[#38bdf8]/12 px-3 py-2 text-[11px] leading-relaxed text-[#bae6fd] ring-1 ring-[#38bdf8]/30">
              Si le navigateur bloque la fenêtre de choix dans l’aperçu intégré, ouvrez
              l’application dans un onglet Chrome / Edge / Firefox indépendant.
            </p>
          ) : (
            <p className="text-[11px] leading-relaxed text-[#9aa5b8]">
              Cliquez ci-dessous : Chrome, Edge et Firefox ouvrent directement le sélecteur
              (onglet, fenêtre ou écran entier).
            </p>
          )}
          <button
            type="button"
            onClick={() => onStartScreenCapture(source, false)}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#7c3aed] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9]"
          >
            <MonitorUp className="h-4 w-4" />
            <span>Partager écran / fenêtre / onglet</span>
          </button>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onStartScreenCapture(source, false, 'monitor')}
              className="inline-flex min-h-[36px] flex-col items-center justify-center gap-0.5 rounded-lg bg-[#232336] px-2 py-1 text-[10px] font-medium text-[#e8edf5] ring-1 ring-[#353550] transition-colors hover:bg-[#32324d]"
            >
              <span>Écran</span>
            </button>
            <button
              type="button"
              onClick={() => onStartScreenCapture(source, false, 'window')}
              className="inline-flex min-h-[36px] flex-col items-center justify-center gap-0.5 rounded-lg bg-[#232336] px-2 py-1 text-[10px] font-medium text-[#e8edf5] ring-1 ring-[#353550] transition-colors hover:bg-[#32324d]"
            >
              <span>Fenêtre</span>
            </button>
            <button
              type="button"
              onClick={() => onStartScreenCapture(source, false, 'browser')}
              className="inline-flex min-h-[36px] flex-col items-center justify-center gap-0.5 rounded-lg bg-[#232336] px-2 py-1 text-[10px] font-medium text-[#e8edf5] ring-1 ring-[#353550] transition-colors hover:bg-[#32324d]"
            >
              <span>Onglet</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onStopCameraSource(source.id)}
            className="min-h-[36px] w-full rounded-lg bg-[#1c212b] text-xs font-medium text-[#e8edf5] hover:bg-[#252b38]"
          >
            Arrêter la capture
          </button>
          <AudioControlsRow source={source} onUpdateSource={onUpdateSource} />
        </div>
      )}

      {source.type === 'internal_audio' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <p className="text-[11px] leading-relaxed text-[#9aa5b8]">
            Dans le navigateur, cochez « Partager l’audio » lors de la sélection de l’onglet. Sur
            Android natif : API <span className="font-mono">AudioPlaybackCapture</span> (Android 10+).
          </p>
          <button
            type="button"
            onClick={() => onStartScreenCapture(source, true, 'browser')}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#7c3aed] px-3 text-xs font-semibold text-white hover:bg-[#6d28d9]"
          >
            <Volume2 className="h-4 w-4" />
            <span>Capturer le son d’un onglet</span>
          </button>
          <button
            type="button"
            onClick={() => onStopCameraSource(source.id)}
            className="min-h-[36px] w-full rounded-lg bg-[#1c212b] text-xs font-medium text-[#e8edf5]"
          >
            Arrêter la capture audio
          </button>
          <AudioControlsRow source={source} onUpdateSource={onUpdateSource} />
        </div>
      )}

      {source.type === 'text' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#8e98aa]">Contenu texte</span>
            <textarea
              rows={2}
              value={source.textContent ?? ''}
              onChange={(e) => onUpdateSource(source.id, { textContent: e.target.value })}
              className="w-full rounded-lg bg-[#0b0d11] p-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#8e98aa]">Taille ({source.fontSize ?? 44}px)</span>
              <input
                type="range"
                min={16}
                max={120}
                value={source.fontSize ?? 44}
                onChange={(e) => onUpdateSource(source.id, { fontSize: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#8e98aa]">Fond ({Math.round((source.bgOpacity ?? 0.72) * 100)} %)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round((source.bgOpacity ?? 0.72) * 100)}
                onChange={(e) =>
                  onUpdateSource(source.id, { bgOpacity: Number(e.target.value) / 100 })
                }
                className="studio-slider w-full"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-[#8e98aa]">Texte</span>
              <input
                type="color"
                value={source.textColor ?? '#f8fafc'}
                onChange={(e) => onUpdateSource(source.id, { textColor: e.target.value })}
                className="h-9 w-full cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#8e98aa]">Fond</span>
              <input
                type="color"
                value={source.bgColor ?? '#0e1014'}
                onChange={(e) => onUpdateSource(source.id, { bgColor: e.target.value })}
                className="h-9 w-full cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#8e98aa]">Contour</span>
              <input
                type="color"
                value={source.outlineColor ?? '#000000'}
                onChange={(e) => onUpdateSource(source.id, { outlineColor: e.target.value })}
                className="h-9 w-full cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onUpdateSource(source.id, { fontBold: source.fontBold === false })}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ring-1 ${
                source.fontBold !== false
                  ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                  : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
              }`}
            >
              Gras
            </button>
            {(['left', 'center', 'right'] as const).map((al) => (
              <button
                key={al}
                type="button"
                onClick={() => onUpdateSource(source.id, { textAlign: al })}
                className={`min-h-[34px] flex-1 rounded-lg text-xs font-medium ring-1 ${
                  (source.textAlign ?? 'center') === al
                    ? 'bg-[#1c212b] text-white ring-[#3b82f6]/45'
                    : 'bg-[#151921] text-[#8e98aa] ring-[#252b38]'
                }`}
              >
                {al === 'left' ? 'G' : al === 'center' ? 'C' : 'D'}
              </button>
            ))}
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-[#8e98aa]">
              Épaisseur contour ({source.outlineWidth ?? 0}px)
            </span>
            <input
              type="range"
              min={0}
              max={6}
              step={0.5}
              value={source.outlineWidth ?? 0}
              onChange={(e) => onUpdateSource(source.id, { outlineWidth: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </label>
        </div>
      )}

      {source.type === 'color' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <label className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#8e98aa]">Couleur de l’aplat</span>
            <input
              type="color"
              value={source.colorHex ?? '#1d4ed8'}
              onChange={(e) => onUpdateSource(source.id, { colorHex: e.target.value })}
              className="h-9 w-20 cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
            />
          </label>
        </div>
      )}

      {source.type === 'browser' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0b0d11] p-1">
            <button
              type="button"
              onClick={() => onUpdateSource(source.id, { browserMode: 'html_card' })}
              className={`min-h-[34px] rounded-md text-xs font-medium ${
                source.browserMode !== 'tab_capture'
                  ? 'bg-[#1c212b] text-white'
                  : 'text-[#8e98aa]'
              }`}
            >
              Carte locale
            </button>
            <button
              type="button"
              onClick={() => onUpdateSource(source.id, { browserMode: 'tab_capture' })}
              className={`min-h-[34px] rounded-md text-xs font-medium ${
                source.browserMode === 'tab_capture'
                  ? 'bg-[#1c212b] text-white'
                  : 'text-[#8e98aa]'
              }`}
            >
              Onglet web
            </button>
          </div>
          {source.browserMode === 'tab_capture' ? (
            <div className="space-y-2">
              <p className="text-[11px] leading-relaxed text-[#9aa5b8]">
                Capture un vrai onglet Chrome/Edge/Firefox via <span className="font-mono">getDisplayMedia</span> pour contourner les blocages CORS des sites externes.
              </p>
              <button
                type="button"
                onClick={() => onStartScreenCapture(source, false, 'browser')}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-[#7c3aed] px-3 text-xs font-semibold text-white hover:bg-[#6d28d9]"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Sélectionner un onglet web</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <input
                type="text"
                placeholder="Titre principal"
                value={source.browserTitle ?? ''}
                onChange={(e) => onUpdateSource(source.id, { browserTitle: e.target.value })}
                className="h-9 w-full rounded-lg bg-[#0b0d11] px-3 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
              />
              <input
                type="text"
                placeholder="Sous-titre ou info"
                value={source.browserSubtitle ?? ''}
                onChange={(e) => onUpdateSource(source.id, { browserSubtitle: e.target.value })}
                className="h-9 w-full rounded-lg bg-[#0b0d11] px-3 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#8e98aa]">Fond</span>
                  <input
                    type="color"
                    value={source.bgColor ?? '#151921'}
                    onChange={(e) => onUpdateSource(source.id, { bgColor: e.target.value })}
                    className="h-8 w-full cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#8e98aa]">Texte</span>
                  <input
                    type="color"
                    value={source.textColor ?? '#f8fafc'}
                    onChange={(e) => onUpdateSource(source.id, { textColor: e.target.value })}
                    className="h-8 w-full cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {source.type === 'network_stream' && (
        <div className="space-y-3 border-t border-[#252b38] pt-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#8e98aa]">URL HLS (.m3u8) ou vidéo HTTP</span>
            <input
              type="url"
              placeholder="https://exemple.fr/flux/index.m3u8"
              value={source.streamUrl ?? ''}
              onChange={(e) => onUpdateSource(source.id, { streamUrl: e.target.value })}
              className="h-9 w-full rounded-lg bg-[#0b0d11] px-3 font-mono text-[11px] text-[#e8edf5] ring-1 ring-[#252b38]"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onLoadNetworkStream(source, source.streamUrl ?? '')}
              className="min-h-[38px] flex-1 rounded-lg bg-[#3b82f6] text-xs font-semibold text-white hover:bg-[#2563eb]"
            >
              Charger le flux
            </button>
            <button
              type="button"
              onClick={() => onStopCameraSource(source.id)}
              className="min-h-[38px] rounded-lg bg-[#1c212b] px-3 text-xs font-medium text-[#e8edf5]"
            >
              Stop
            </button>
          </div>
          <AudioControlsRow source={source} onUpdateSource={onUpdateSource} />
        </div>
      )}

      {source.type === 'nested_scene' && (
        <div className="space-y-2 border-t border-[#252b38] pt-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#8e98aa]">Scène source à imbriquer</span>
            <select
              value={source.targetSceneId ?? ''}
              onChange={(e) => onUpdateSource(source.id, { targetSceneId: e.target.value })}
              className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
            >
              <option value="">Choisir une scène…</option>
              {otherScenes.map((scn) => (
                <option key={scn.id} value={scn.id}>
                  {scn.name}
                </option>
              ))}
            </select>
          </label>
          {otherScenes.length === 0 && (
            <p className="text-[11px] text-[#8e98aa]">
              Créez une deuxième scène dans la liste des scènes pour l’imbriquer ici.
            </p>
          )}
        </div>
      )}

      {source.type === 'group' && (
        <div className="space-y-2 border-t border-[#252b38] pt-4">
          <div className="flex items-center gap-1.5 text-xs text-[#8e98aa]">
            <FolderPlus className="h-3.5 w-3.5" />
            <span>
              Sources dans ce groupe (
              {activeScene.sources.filter((s) => s.parentGroupId === source.id).length})
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[#8e98aa]">
            Sélectionnez une source de la scène puis choisissez « {source.name} » dans le menu
            Groupe pour la rattacher ici.
          </p>
        </div>
      )}

      {/* Assign to group selector for non-group sources */}
      {source.type !== 'group' && availableGroups.length > 0 && (
        <label className="block space-y-1.5 border-t border-[#252b38] pt-4">
          <span className="text-xs text-[#8e98aa]">Groupe parent</span>
          <select
            value={source.parentGroupId ?? ''}
            onChange={(e) =>
              onUpdateSource(source.id, { parentGroupId: e.target.value || null })
            }
            className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
          >
            <option value="">Aucun groupe (racine)</option>
            {availableGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {/* --- TRANSFORM / ALIGN / CROP (for visual layers) --- */}
      {!audioOnly && (
        <div className="space-y-4 border-t border-[#252b38] pt-4">
          <h3 className="text-xs font-semibold text-[#e8edf5]">Position et transformation</h3>

          {/* Alignment quick grid */}
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-9">
            {ALIGN_BUTTONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                disabled={source.locked}
                onClick={() => onUpdateTransform(source.id, alignTransform(t, id))}
                className="flex h-8 items-center justify-center rounded-md bg-[#151921] text-[#b4bed0] ring-1 ring-[#252b38] transition-colors hover:bg-[#1c212b] hover:text-white disabled:opacity-40"
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <NumericSlider
              label="X (%)"
              min={-50}
              max={150}
              value={Math.round(t.x * 100)}
              disabled={source.locked}
              onChange={(v) => onUpdateTransform(source.id, { x: v / 100 })}
            />
            <NumericSlider
              label="Y (%)"
              min={-50}
              max={150}
              value={Math.round(t.y * 100)}
              disabled={source.locked}
              onChange={(v) => onUpdateTransform(source.id, { y: v / 100 })}
            />
            <NumericSlider
              label="Largeur (%)"
              min={5}
              max={200}
              value={Math.round(t.width * 100)}
              disabled={source.locked}
              onChange={(v) => onUpdateTransform(source.id, { width: v / 100 })}
            />
            <NumericSlider
              label="Hauteur (%)"
              min={5}
              max={200}
              value={Math.round(t.height * 100)}
              disabled={source.locked}
              onChange={(v) => onUpdateTransform(source.id, { height: v / 100 })}
            />
            <NumericSlider
              label="Rotation (°)"
              min={-180}
              max={180}
              value={Math.round(t.rotation)}
              disabled={source.locked}
              onChange={(v) => onUpdateTransform(source.id, { rotation: v })}
            />
            <NumericSlider
              label="Opacité (%)"
              min={0}
              max={100}
              value={Math.round(t.opacity * 100)}
              disabled={source.locked}
              onChange={(v) => onUpdateTransform(source.id, { opacity: v / 100 })}
            />
          </div>

          {source.type !== 'group' && (
            <div className="space-y-2 pt-1">
              <h4 className="text-xs font-medium text-[#b4bed0]">Recadrage (%)</h4>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <NumericSlider
                  label="Haut"
                  min={0}
                  max={45}
                  value={Math.round(t.cropTop)}
                  disabled={source.locked}
                  onChange={(v) => onUpdateTransform(source.id, { cropTop: v })}
                />
                <NumericSlider
                  label="Bas"
                  min={0}
                  max={45}
                  value={Math.round(t.cropBottom)}
                  disabled={source.locked}
                  onChange={(v) => onUpdateTransform(source.id, { cropBottom: v })}
                />
                <NumericSlider
                  label="Gauche"
                  min={0}
                  max={45}
                  value={Math.round(t.cropLeft)}
                  disabled={source.locked}
                  onChange={(v) => onUpdateTransform(source.id, { cropLeft: v })}
                />
                <NumericSlider
                  label="Droite"
                  min={0}
                  max={45}
                  value={Math.round(t.cropRight)}
                  disabled={source.locked}
                  onChange={(v) => onUpdateTransform(source.id, { cropRight: v })}
                />
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}

function NumericSlider({
  label,
  min,
  max,
  value,
  disabled,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex justify-between text-[11px] text-[#8e98aa]">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-[#e8edf5]">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider w-full disabled:opacity-40"
      />
    </label>
  );
}

function AudioControlsRow({
  source,
  onUpdateSource,
}: {
  source: StudioSource;
  onUpdateSource: (id: string, patch: Partial<StudioSource>) => void;
}) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <button
        type="button"
        onClick={() => onUpdateSource(source.id, { muted: !source.muted })}
        aria-label={source.muted ? 'Réactiver le son' : 'Couper le son'}
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md ring-1 ${
          source.muted
            ? 'bg-[#dc2626]/15 text-[#fca5a5] ring-[#dc2626]/40'
            : 'bg-[#1c212b] text-[#e8edf5] ring-[#252b38]'
        }`}
      >
        {source.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round((source.volume ?? 1) * 100)}
        onChange={(e) => onUpdateSource(source.id, { volume: Number(e.target.value) / 100 })}
        className="studio-slider flex-1"
      />
      <span className="w-9 text-right font-mono text-[11px] tabular-nums text-[#e8edf5]">
        {Math.round((source.volume ?? 1) * 100)} %
      </span>
    </div>
  );
}
