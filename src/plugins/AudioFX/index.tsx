import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Sliders,
  ShieldAlert,
  ArrowUpRight,
  Mic,
  BookmarkPlus,
  Trash2,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import {
  DEFAULT_AUDIO_FILTERS,
  EQ_10_LABELS,
  type AudioFilterChain,
} from '../../types/audio';

interface AudioPresetSaved {
  id: string;
  name: string;
  bands10: number[];
  bassBoostDb: number;
  bassBoostEnabled: boolean;
  noiseSuppression: boolean;
  compressor: boolean;
}

const DEFAULT_SAVED_CONFIG: { presets: AudioPresetSaved[] } = {
  presets: [
    {
      id: 'broadcast-voice',
      name: 'Voix Studio Claire',
      bands10: [-4, -2, 0, 1, 2, 1, 2, 3, 2, 1],
      bassBoostDb: 2,
      bassBoostEnabled: false,
      noiseSuppression: true,
      compressor: true,
    },
    {
      id: 'podcast-warm',
      name: 'Podcast Chaleureux',
      bands10: [2, 4, 3, 1, -1, 0, 1, 2, 1, 0],
      bassBoostDb: 5,
      bassBoostEnabled: true,
      noiseSuppression: true,
      compressor: true,
    },
  ],
};

const AudioFXPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [, setTick] = useState(0);
  const [presetName, setPresetName] = useState('');
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelBarRef = useRef<HTMLDivElement | null>(null);
  const levelTextRef = useRef<HTMLSpanElement | null>(null);
  const refresh = () => setTick((t) => t + 1);

  const master = host.getMasterAudio();
  const micFilters: AudioFilterChain = host.getMicFilters() ?? DEFAULT_AUDIO_FILTERS;
  const bands10 = micFilters.eq.bands10 ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const bassBoost = micFilters.bassBoost ?? { enabled: false, db: 4 };
  const savedConfig = api.getConfig<{ presets: AudioPresetSaved[] }>(DEFAULT_SAVED_CONFIG);

  // Real-time 25 FPS audio FFT spectrum + VU meter visualizer (cleans up on unmount/disable)
  useEffect(() => {
    let raf = 0;
    let lastDraw = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - lastDraw < 40) return;
      lastDraw = now;

      const metrics = host.getMasterAudioMetrics();
      if (levelBarRef.current) {
        levelBarRef.current.style.width = `${Math.round(metrics.levelNormalized * 100)}%`;
      }
      if (levelTextRef.current) {
        levelTextRef.current.textContent = `${metrics.rmsDb.toFixed(1)} dBFS · Crête ${metrics.peakDb.toFixed(1)}`;
      }

      const canvas = spectrumCanvasRef.current;
      const fft = host.getMasterFrequencyData();
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#09090f';
      ctx.fillRect(0, 0, w, h);

      if (!fft || fft.length === 0) return;
      const bars = 40;
      const barW = w / bars;
      const step = Math.max(1, Math.floor((fft.length * 0.65) / bars));
      for (let i = 0; i < bars; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) {
          sum += fft[i * step + j] ?? 0;
        }
        const norm = sum / (step * 255);
        const bh = Math.max(2, norm * (h - 6));
        ctx.fillStyle = norm > 0.8 ? '#ef4444' : norm > 0.5 ? '#a855f7' : '#7c3aed';
        ctx.fillRect(i * barW + 1, h - bh, Math.max(2, barW - 2), bh);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [host]);

  const updateFilter = <K extends keyof AudioFilterChain>(
    key: K,
    patch: Partial<NonNullable<AudioFilterChain[K]>>
  ) => {
    const current = (micFilters[key] ?? {}) as Record<string, unknown>;
    const next = { ...current, ...patch };
    const res = api.updateMicFiltersSafe({ [key]: next } as Partial<AudioFilterChain>);
    if (!res.ok) api.logNotice(res.error ?? 'Action refusée.');
    refresh();
  };

  const updateBand10 = (idx: number, db: number) => {
    const next = [...bands10];
    next[idx] = db;
    updateFilter('eq', { enabled: true, bands10: next });
  };

  const handleSavePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const nextPresets: AudioPresetSaved[] = [
      ...savedConfig.presets,
      {
        id: `custom-${Date.now().toString(36)}`,
        name: name.slice(0, 40),
        bands10: [...bands10],
        bassBoostDb: bassBoost.db,
        bassBoostEnabled: bassBoost.enabled,
        noiseSuppression: micFilters.noiseSuppression.enabled,
        compressor: micFilters.compressor.enabled,
      },
    ];
    api.saveConfig({ presets: nextPresets });
    setPresetName('');
    refresh();
  };

  const applySavedPreset = (preset: AudioPresetSaved) => {
    api.updateMicFiltersSafe({
      eq: { ...micFilters.eq, enabled: true, bands10: [...preset.bands10] },
      bassBoost: { enabled: preset.bassBoostEnabled, db: preset.bassBoostDb },
      noiseSuppression: { ...micFilters.noiseSuppression, enabled: preset.noiseSuppression },
      compressor: { ...micFilters.compressor, enabled: preset.compressor },
    });
    refresh();
  };

  return (
    <div className="space-y-4">
      {/* Real-time Audio Visualizer & Master Bus */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-white">Bus Master, Vumètre & Spectre FFT</h4>
            <p className="text-xs text-zinc-400">
              Échantillonnage : {host.getAudioSampleRate() ?? 48000} Hz · Micro :{' '}
              {master.micActive ? 'Actif' : 'Inactif'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!master.micActive && (
              <button
                type="button"
                onClick={() => {
                  void host.startMicrophone().then(refresh);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 transition"
              >
                <Mic className="h-3.5 w-3.5" />
                Activer micro
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                api.setMasterMutedSafe(!master.muted);
                refresh();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                master.muted
                  ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                  : 'bg-white/5 text-zinc-200 border border-white/10 hover:bg-white/10'
              }`}
            >
              {master.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {master.muted ? 'Muet actif' : 'Couper le son'}
            </button>
          </div>
        </div>

        <canvas
          ref={spectrumCanvasRef}
          width={480}
          height={64}
          className="h-16 w-full rounded-lg border border-white/10 bg-[#09090f]"
        />

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-zinc-400">
            <span>Niveau RMS / Crête</span>
            <span ref={levelTextRef} className="font-mono text-zinc-200">
              -60.0 dBFS
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              ref={levelBarRef}
              className="h-full bg-gradient-to-r from-emerald-500 via-violet-500 to-red-500 transition-[width] duration-75"
              style={{ width: '0%' }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Volume principal</span>
              <span className="font-mono text-violet-300">{Math.round(master.gain * 100)} %</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.01}
              value={master.gain}
              onChange={(e) => {
                api.setMasterVolumeSafe(Number(e.target.value));
                refresh();
              }}
              className="w-full accent-violet-500"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Gain d’entrée micro</span>
              <span className="font-mono text-violet-300">
                {micFilters.gain.enabled ? `${micFilters.gain.db > 0 ? '+' : ''}${micFilters.gain.db} dB` : '0 dB'}
              </span>
            </div>
            <input
              type="range"
              min={-18}
              max={18}
              step={0.5}
              value={micFilters.gain.enabled ? micFilters.gain.db : 0}
              onChange={(e) => {
                const db = Number(e.target.value);
                updateFilter('gain', { enabled: db !== 0, db });
              }}
              className="w-full accent-violet-500"
            />
          </label>
        </div>
      </div>

      {/* Equalizer 10 bandes + Bass Boost */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-violet-400" />
            <h4 className="text-sm font-semibold text-white">Égaliseur Graphique 10 Bandes</h4>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => updateFilter('eq', { bands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })}
              className="text-[11px] text-zinc-400 hover:text-white"
            >
              Remettre à 0 dB
            </button>
            <input
              type="checkbox"
              checked={micFilters.eq.enabled}
              onChange={(e) => updateFilter('eq', { enabled: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {EQ_10_LABELS.map((freqLabel, idx) => (
            <div key={freqLabel} className="flex flex-col items-center gap-1 rounded-lg bg-white/[0.03] p-2">
              <span className="font-mono text-[10px] text-violet-300">
                {bands10[idx] > 0 ? `+${bands10[idx]}` : bands10[idx]}
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={bands10[idx]}
                onChange={(e) => updateBand10(idx, Number(e.target.value))}
                className="w-full accent-violet-500"
                title={`${freqLabel} Hz`}
              />
              <span className="text-[10px] font-medium text-zinc-400">{freqLabel}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <label className="flex items-center gap-2 text-xs font-medium text-white cursor-pointer">
            <input
              type="checkbox"
              checked={bassBoost.enabled}
              onChange={(e) => updateFilter('bassBoost', { enabled: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
            Bass Boost (75 Hz)
          </label>
          <div className="flex items-center gap-2 flex-1 max-w-xs">
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              disabled={!bassBoost.enabled}
              value={bassBoost.db}
              onChange={(e) => updateFilter('bassBoost', { enabled: true, db: Number(e.target.value) })}
              className="w-full accent-violet-500 disabled:opacity-40"
            />
            <span className="font-mono text-xs text-violet-300 w-14 text-right">+{bassBoost.db} dB</span>
          </div>
        </div>
      </div>

      {/* DSP Dynamics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#101018] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Réduction du bruit (Passe-haut/bas)</span>
            <input
              type="checkbox"
              checked={micFilters.noiseSuppression.enabled}
              onChange={(e) => updateFilter('noiseSuppression', { enabled: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Coupure grave</span>
              <span className="font-mono">{micFilters.noiseSuppression.highPassHz} Hz</span>
            </div>
            <input
              type="range"
              min={40}
              max={250}
              step={5}
              disabled={!micFilters.noiseSuppression.enabled}
              value={micFilters.noiseSuppression.highPassHz}
              onChange={(e) =>
                updateFilter('noiseSuppression', { highPassHz: Number(e.target.value) })
              }
              className="w-full accent-violet-500 disabled:opacity-40"
            />
          </label>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101018] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Noise Gate</span>
            <input
              type="checkbox"
              checked={micFilters.noiseGate.enabled}
              onChange={(e) => updateFilter('noiseGate', { enabled: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Seuil d’ouverture</span>
              <span className="font-mono">{micFilters.noiseGate.thresholdDb} dB</span>
            </div>
            <input
              type="range"
              min={-60}
              max={-10}
              step={1}
              disabled={!micFilters.noiseGate.enabled}
              value={micFilters.noiseGate.thresholdDb}
              onChange={(e) =>
                updateFilter('noiseGate', { thresholdDb: Number(e.target.value) })
              }
              className="w-full accent-violet-500 disabled:opacity-40"
            />
          </label>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101018] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Compresseur</span>
            <input
              type="checkbox"
              checked={micFilters.compressor.enabled}
              onChange={(e) => updateFilter('compressor', { enabled: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Ratio</span>
              <span className="font-mono">{micFilters.compressor.ratio}:1</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={0.5}
              disabled={!micFilters.compressor.enabled}
              value={micFilters.compressor.ratio}
              onChange={(e) => updateFilter('compressor', { ratio: Number(e.target.value) })}
              className="w-full accent-violet-500 disabled:opacity-40"
            />
          </label>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101018] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Limiteur de crête</span>
            <input
              type="checkbox"
              checked={micFilters.limiter.enabled}
              onChange={(e) => updateFilter('limiter', { enabled: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Plafond</span>
              <span className="font-mono">{micFilters.limiter.thresholdDb} dB</span>
            </div>
            <input
              type="range"
              min={-12}
              max={0}
              step={0.5}
              disabled={!micFilters.limiter.enabled}
              value={micFilters.limiter.thresholdDb}
              onChange={(e) => updateFilter('limiter', { thresholdDb: Number(e.target.value) })}
              className="w-full accent-violet-500 disabled:opacity-40"
            />
          </label>
        </div>
      </div>

      {/* Presets sauvegardés */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Presets Audio personnalisés
        </h4>
        <div className="flex flex-wrap gap-2">
          {savedConfig.presets.map((p) => (
            <div
              key={p.id}
              className="inline-flex items-center rounded-lg border border-white/10 bg-white/5 text-xs"
            >
              <button
                type="button"
                onClick={() => applySavedPreset(p)}
                className="px-3 py-1.5 font-medium text-white hover:text-violet-300"
              >
                {p.name}
              </button>
              {p.id.startsWith('custom-') && (
                <button
                  type="button"
                  onClick={() => {
                    api.saveConfig({
                      presets: savedConfig.presets.filter((x) => x.id !== p.id),
                    });
                    refresh();
                  }}
                  className="px-2 py-1.5 text-zinc-400 hover:text-red-300"
                  title="Supprimer ce preset"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Nom du nouveau preset..."
            className="flex-1 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSavePreset}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Sauvegarder
          </button>
        </div>
      </div>

      {!master.micActive && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Activez le microphone ci-dessus ou dans le Mixeur Audio pour entendre ces traitements DSP en direct.
          </span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => host.openAppTab('mixer')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 transition"
        >
          Ouvrir le Mixeur Audio complet
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export const AudioFXPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.audio-fx-pro',
    name: 'Audio FX Pro',
    description:
      'Égaliseur graphique 10 bandes, Bass Boost, Noise Gate, réduction de bruit, compresseur, limiteur, vumètres, spectre FFT en direct et presets personnalisés.',
    author: 'Studio Mobile Core',
    version: '2.0.0',
    minAppVersion: '2.0.0',
    category: 'audio',
    permissions: ['audio:read', 'audio:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/AudioFX/index.tsx',
    files: ['src/plugins/AudioFX/index.tsx'],
    pricing: 'free',
    tags: ['audio', 'eq-10', 'bass-boost', 'fft', 'dsp'],
    builtin: true,
    screenshots: [
      { title: 'EQ 10 bandes + Bass Boost', caption: '31 Hz à 16 kHz en temps réel Web Audio', accent: '#7c3aed' },
      { title: 'Spectre FFT & Presets', caption: 'Analyseur live et presets sauvegardés', accent: '#0ea5e9' },
    ],
    commands: [
      {
        id: 'voice-preset',
        label: 'Préréglage Voix Broadcast',
        description: 'Active passe-haut 90 Hz, compresseur doux et limiteur -1 dB.',
      },
      {
        id: 'toggle-mute',
        label: 'Couper le Muet Master',
        description: 'Coupe instantanément le bus de sortie principal.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'voice-preset',
        label: 'Préréglage Voix Broadcast',
        description: 'Active passe-haut 90 Hz, compresseur doux et limiteur -1 dB.',
      },
      () => {
        const res = api.updateMicFiltersSafe({
          noiseSuppression: { enabled: true, highPassHz: 90, lowPassHz: 14000 },
          compressor: { enabled: true, thresholdDb: -18, ratio: 3.5, attackMs: 8, releaseMs: 110 },
          limiter: { enabled: true, thresholdDb: -1, releaseMs: 60 },
        });
        return res.ok
          ? { ok: true, message: 'Préréglage Voix Broadcast appliqué au micro.' }
          : { ok: false, message: res.error ?? 'Échec.' };
      }
    );

    api.registerCommand(
      {
        id: 'toggle-mute',
        label: 'Couper le Muet Master',
        description: 'Coupe instantanément le bus de sortie principal.',
      },
      () => {
        const res = api.setMasterMutedSafe(true);
        return res.ok
          ? { ok: true, message: 'Sortie master coupée.' }
          : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
  },
  PanelComponent: AudioFXPanel,
};
