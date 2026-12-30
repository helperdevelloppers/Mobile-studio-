import React, { useEffect, useState } from 'react';
import {
  Disc,
  Square,
  Pause,
  Play,
  Camera,
  Download,
  FolderOpen,
  AlertCircle,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import type {
  BitratePreset,
  FrameRatePreset,
  ResolutionPreset,
  VideoOrientation,
} from '../../types/studio';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const RecordingProPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const rec = host.getRecordingSettings();
  const recordings = host.getAllRecordings();

  useEffect(() => {
    if (!rec.isRecording) return;
    const id = window.setInterval(refresh, 500);
    return () => window.clearInterval(id);
  }, [rec.isRecording]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Disc className={`h-4 w-4 ${rec.isRecording ? 'text-red-400 animate-pulse' : 'text-violet-400'}`} />
            <h4 className="text-sm font-semibold text-white">Enregistrement Audio / Vidéo (MediaRecorder)</h4>
          </div>
          <span className="font-mono text-xs text-zinc-300">
            {rec.isRecording
              ? `${rec.isRecordingPaused ? 'EN PAUSE' : 'REC'} · ${formatDuration(rec.recordingSeconds)} · ${formatBytes(rec.recordedBytes)}`
              : 'Prêt'}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const res = api.controlRecordingSafe('toggle');
              if (!res.ok) api.logNotice(res.error ?? 'Permission refusée.');
              refresh();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white transition ${
              rec.isRecording ? 'bg-red-600 hover:bg-red-500' : 'bg-violet-600 hover:bg-violet-500'
            }`}
          >
            {rec.isRecording ? <Square className="h-3.5 w-3.5" /> : <Disc className="h-3.5 w-3.5" />}
            {rec.isRecording ? 'Arrêter l’enregistrement' : 'Démarrer REC'}
          </button>

          {rec.isRecording && (
            <button
              type="button"
              onClick={() => {
                api.controlRecordingSafe('pause');
                refresh();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            >
              {rec.isRecordingPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {rec.isRecordingPaused ? 'Reprendre' : 'Pause'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              api.controlRecordingSafe('snapshot');
              refresh();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10"
          >
            <Camera className="h-3.5 w-3.5" />
            Capture PNG
          </button>

          <button
            type="button"
            onClick={() => host.openAppTab('recordings')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Ouvrir bibliothèque ({recordings.length})
          </button>
        </div>

        {rec.recordingError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{rec.recordingError}</span>
          </div>
        )}
      </div>

      {/* Réglages d'encodage */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Qualité, Résolution & Format
          </h4>
          {rec.isRecording && (
            <span className="text-[11px] text-amber-300">Verrouillé pendant l’enregistrement</span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs text-zinc-300">
            <span>Orientation</span>
            <select
              disabled={rec.isRecording}
              value={rec.orientation}
              onChange={(e) => {
                host.updateRecordingSettings({ orientation: e.target.value as VideoOrientation });
                refresh();
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
            >
              <option value="landscape">Paysage (16:9)</option>
              <option value="portrait">Portrait (9:16)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <span>Résolution</span>
            <select
              disabled={rec.isRecording}
              value={rec.resolution}
              onChange={(e) => {
                host.updateRecordingSettings({ resolution: e.target.value as ResolutionPreset });
                refresh();
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
            >
              <option value="360p">360p (Léger)</option>
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <span>Images / seconde (FPS)</span>
            <select
              disabled={rec.isRecording}
              value={rec.fps}
              onChange={(e) => {
                host.updateRecordingSettings({ fps: Number(e.target.value) as FrameRatePreset });
                refresh();
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
            >
              <option value={24}>24 fps (Cinéma)</option>
              <option value={30}>30 fps (Standard)</option>
              <option value={60}>60 fps (Fluide)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <span>Débit vidéo (Bitrate)</span>
            <select
              disabled={rec.isRecording}
              value={rec.bitrate}
              onChange={(e) => {
                host.updateRecordingSettings({ bitrate: Number(e.target.value) as BitratePreset });
                refresh();
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
            >
              <option value={2500000}>2,5 Mbps</option>
              <option value={4500000}>4,5 Mbps (Équilibré)</option>
              <option value={8000000}>8,0 Mbps (Haute qualité)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-zinc-300 sm:col-span-2">
            <span>Format & Codec matériel compatible</span>
            <select
              disabled={rec.isRecording}
              value={rec.selectedMimeType}
              onChange={(e) => {
                host.updateRecordingSettings({ mimeType: e.target.value });
                refresh();
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
            >
              {rec.supportedCodecs.map((c) => (
                <option key={c.mimeType || 'default'} value={c.mimeType}>
                  {c.label} ({c.shortLabel})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Fichiers enregistrés */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Fichiers enregistrés ({recordings.length})
        </h4>
        {recordings.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Aucun enregistrement pour cette session. Lancez un enregistrement ou une capture PNG ci-dessus.
          </p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {recordings.slice(0, 12).map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-white">{a.filename}</div>
                  <div className="text-[11px] text-zinc-400">
                    {a.kind === 'image' ? 'Photo PNG' : `${formatDuration(a.durationSec)}`} ·{' '}
                    {a.width}×{a.height} · {formatBytes(a.sizeBytes)}
                  </div>
                </div>
                <a
                  href={a.url}
                  download={a.filename}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/10"
                >
                  <Download className="h-3 w-3" />
                  Exporter
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const RecordingProPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.recording',
    name: 'Recording Pro',
    description:
      'Contrôle avancé d’enregistrement audio/vidéo : résolution, FPS, bitrate, sélection de codec compatible, pause/reprise, photo PNG et gestion des fichiers.',
    author: 'Studio Mobile Core',
    version: '1.0.0',
    minAppVersion: '2.1.0',
    category: 'recording',
    permissions: ['recording:control', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/RecordingPro/index.tsx',
    files: ['src/plugins/RecordingPro/index.tsx'],
    pricing: 'free',
    tags: ['enregistrement', 'mp4', 'webm', 'bitrate', 'fps', 'codec'],
    builtin: true,
    screenshots: [
      { title: 'Encodage sur mesure', caption: '360p/720p/1080p, 24/30/60 fps et codecs détectés', accent: '#ef4444' },
      { title: 'Gestion des exports', caption: 'Pause/reprise et téléchargement direct', accent: '#7c3aed' },
    ],
    commands: [
      {
        id: 'toggle-rec',
        label: 'Démarrer / Arrêter REC',
        description: 'Lance ou arrête l’enregistrement audio/vidéo du Studio.',
      },
      {
        id: 'snapshot-png',
        label: 'Prendre une photo PNG',
        description: 'Capture instantanément la sortie Programme en PNG.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'toggle-rec',
        label: 'Démarrer / Arrêter REC',
        description: 'Lance ou arrête l’enregistrement audio/vidéo du Studio.',
      },
      () => {
        const res = api.controlRecordingSafe('toggle');
        return { ok: res.ok, message: res.ok ? 'Enregistrement basculé.' : res.error ?? 'Refusé.' };
      }
    );
    api.registerCommand(
      {
        id: 'snapshot-png',
        label: 'Prendre une photo PNG',
        description: 'Capture instantanément la sortie Programme en PNG.',
      },
      () => {
        const res = api.controlRecordingSafe('snapshot');
        return { ok: res.ok, message: res.ok ? 'Capture PNG enregistrée.' : res.error ?? 'Refusé.' };
      }
    );
  },
  PanelComponent: RecordingProPanel,
};
