import React, { useRef, useState } from 'react';
import { History, Save, Play, Square, Gauge, ArrowUpRight, Download, Pause } from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';

const ReplayStudioPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [, setTick] = useState(0);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState(0.5);
  const [playing, setPlaying] = useState(false);
  const [inSec, setInSec] = useState(0);
  const [outSec, setOutSec] = useState(30);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const refresh = () => setTick((t) => t + 1);

  const replay = host.getReplayState();
  const recordings = host.getVideoRecordings();
  const activeClip = recordings.find((r) => r.url === selectedUrl) ?? recordings[0] ?? null;

  const handleTogglePlaySegment = () => {
    const el = videoRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
    if (el.paused) {
      if (el.currentTime < inSec || el.currentTime >= outSec) {
        el.currentTime = inSec;
      }
      void el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-violet-400" />
            <div>
              <h4 className="text-sm font-semibold text-white">Tampon de Replay Instantané</h4>
              <p className="text-xs text-zinc-400">
                {replay.active
                  ? `Actif · ${Math.round(replay.bufferedSec)} s / ${replay.windowSec} s (${(
                      replay.bufferedBytes /
                      (1024 * 1024)
                    ).toFixed(1)} Mo)`
                  : 'Inactif — démarrez le tampon pour capturer en continu.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                api.controlReplaySafe('toggle');
                refresh();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                replay.active
                  ? 'bg-red-500/20 text-red-200 border border-red-500/40'
                  : 'bg-violet-600 text-white hover:bg-violet-500'
              }`}
            >
              {replay.active ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {replay.active ? 'Arrêter' : 'Démarrer'}
            </button>

            <button
              type="button"
              disabled={!replay.active || replay.bufferedSec < 1}
              onClick={() => {
                api.controlReplaySafe('save');
                refresh();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-40 transition"
            >
              <Save className="h-3.5 w-3.5" />
              Sauvegarder replay
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-400">Fenêtre tampon :</span>
          {[15, 30, 60].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => {
                host.setReplayWindowSec(sec);
                refresh();
              }}
              className={`rounded-md border px-2.5 py-1 text-xs font-mono transition ${
                replay.windowSec === sec
                  ? 'border-violet-500 bg-violet-600/25 text-white'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {sec} s
            </button>
          ))}
        </div>

        {replay.error && (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {replay.error}
          </p>
        )}
      </div>

      {/* Lecteur ralenti & sélection In/Out + Export */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-violet-400" />
            <h4 className="text-sm font-semibold text-white">
              Séquences, Ralenti & Export ({recordings.length})
            </h4>
          </div>
          <div className="flex items-center gap-1">
            {[0.25, 0.5, 0.75, 1, 1.5, 2].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => {
                  setPlaybackRate(rate);
                  if (videoRef.current) videoRef.current.playbackRate = rate;
                }}
                className={`rounded px-2 py-1 text-[11px] font-mono ${
                  playbackRate === rate
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                {rate}×
              </button>
            ))}
          </div>
        </div>

        {activeClip ? (
          <div className="space-y-3">
            <video
              ref={videoRef}
              key={activeClip.url}
              src={activeClip.url}
              controls
              playsInline
              onLoadedMetadata={(e) => {
                e.currentTarget.playbackRate = playbackRate;
                const d = Math.max(1, Math.round(e.currentTarget.duration || activeClip.durationSec || 30));
                setInSec(0);
                setOutSec(d);
              }}
              onTimeUpdate={(e) => {
                if (outSec > inSec && e.currentTarget.currentTime >= outSec) {
                  e.currentTarget.currentTime = inSec;
                }
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              className="w-full max-h-60 rounded-lg border border-white/10 bg-black"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-zinc-300">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Point d’entrée (In)</span>
                  <span className="font-mono">{inSec}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.round(activeClip.durationSec || 30))}
                  value={inSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setInSec(Math.min(v, outSec - 1));
                  }}
                  className="w-full accent-violet-500"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Point de sortie (Out)</span>
                  <span className="font-mono">{outSec}s</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, Math.round(activeClip.durationSec || 30))}
                  value={outSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setOutSec(Math.max(v, inSec + 1));
                  }}
                  className="w-full accent-violet-500"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleTogglePlaySegment}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playing ? 'Pause séquence' : `Lire boucle (${playbackRate}×)`}
                </button>
                <a
                  href={activeClip.url}
                  download={activeClip.filename}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exporter ({activeClip.formatLabel})
                </a>
              </div>

              <button
                type="button"
                onClick={() => host.openAppTab('recordings')}
                className="inline-flex items-center gap-1 text-xs text-violet-300 hover:text-violet-200"
              >
                Galerie complète
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {recordings.slice(0, 8).map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => setSelectedUrl(clip.url)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] transition ${
                    activeClip.id === clip.id
                      ? 'border-violet-500 bg-violet-600/20 text-white'
                      : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {clip.filename}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-400">
            Aucune séquence vidéo enregistrée pour cette session. Démarrez le tampon puis cliquez sur <strong>Sauvegarder replay</strong>.
          </p>
        )}
      </div>
    </div>
  );
};

export const ReplayStudioPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.replay-studio',
    name: 'Replay Studio Pro',
    description:
      'Replay instantané, tampon glissant 15/30/60 s, sélection de séquence In/Out, lecture différée au ralenti (0,25× à 2×) et exportation directe des clips.',
    author: 'Studio Mobile Core',
    version: '2.0.0',
    minAppVersion: '2.0.0',
    category: 'replay',
    permissions: ['replay:control', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/ReplayStudio/index.tsx',
    files: ['src/plugins/ReplayStudio/index.tsx'],
    pricing: 'free',
    tags: ['replay', 'ralenti', 'in-out', 'export', 'sport'],
    builtin: true,
    screenshots: [
      { title: 'Tampon glissant', caption: 'Capture continue 15, 30 ou 60 secondes', accent: '#f59e0b' },
      { title: 'Ralenti & Export', caption: 'Boucle In/Out 0,25×–2× et téléchargement', accent: '#ef4444' },
    ],
    commands: [
      {
        id: 'toggle-replay',
        label: 'Démarrer / Arrêter le tampon',
        description: 'Active ou coupe le tampon de replay instantané.',
      },
      {
        id: 'save-replay',
        label: 'Sauvegarder le replay maintenant',
        description: 'Extrait immédiatement le clip tamponné.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'toggle-replay',
        label: 'Démarrer / Arrêter le tampon',
        description: 'Active ou coupe le tampon de replay.',
      },
      () => {
        const res = api.controlReplaySafe('toggle');
        return res.ok ? { ok: true, message: 'État du tampon replay basculé.' } : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
    api.registerCommand(
      {
        id: 'save-replay',
        label: 'Sauvegarder le replay maintenant',
        description: 'Extrait immédiatement le clip tamponné.',
      },
      () => {
        const res = api.controlReplaySafe('save');
        return res.ok ? { ok: true, message: 'Sauvegarde du replay demandée.' } : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
  },
  PanelComponent: ReplayStudioPanel,
};
