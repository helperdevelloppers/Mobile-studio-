import React, { useState } from 'react';
import { Wand2, RotateCcw, AlertCircle, CheckCircle2, BookmarkPlus, Trash2 } from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import {
  createDefaultVideoFilters,
  getVideoFilters,
  LUT_PRESETS,
  type LutPresetId,
  type VideoFilterChain,
} from '../../types/videoFilters';

interface SavedVideoPreset {
  id: string;
  name: string;
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  hue: number;
  blurRadius: number;
  sharpenStrength: number;
  lutPreset: LutPresetId;
}

const DEFAULT_FILTER_CONFIG: { presets: SavedVideoPreset[] } = {
  presets: [
    {
      id: 'cinema-pro',
      name: 'Cinéma Pro',
      brightness: -0.02,
      contrast: 1.18,
      saturation: 1.1,
      gamma: 1.0,
      hue: 0,
      blurRadius: 0,
      sharpenStrength: 0.35,
      lutPreset: 'cinema',
    },
    {
      id: 'bw-noir',
      name: 'Noir & Blanc',
      brightness: 0,
      contrast: 1.25,
      saturation: 0,
      gamma: 1.0,
      hue: 0,
      blurRadius: 0,
      sharpenStrength: 0.25,
      lutPreset: 'bw',
    },
  ],
};

const VideoFiltersPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [customName, setCustomName] = useState('');
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const selected = host.getSelectedSource();
  const current = getVideoFilters(selected?.videoFilters);
  const saved = api.getConfig<{ presets: SavedVideoPreset[] }>(DEFAULT_FILTER_CONFIG);

  const apply = (patch: Partial<VideoFilterChain>, label: string) => {
    const res = api.updateFiltersSafe(patch);
    setFeedback(
      res.ok
        ? { ok: true, text: `Filtre « ${label} » appliqué à ${selected?.name ?? 'la source'}.` }
        : { ok: false, text: res.error ?? 'Impossible d’appliquer le filtre.' }
    );
    refresh();
  };

  const applySaved = (p: SavedVideoPreset) => {
    apply(
      {
        colorCorrection: {
          ...current.colorCorrection,
          enabled: true,
          brightness: p.brightness,
          contrast: p.contrast,
          saturation: p.saturation,
          gamma: p.gamma,
          hue: p.hue,
        },
        blur: { enabled: p.blurRadius > 0, radius: p.blurRadius },
        sharpen: { enabled: p.sharpenStrength > 0, strength: p.sharpenStrength },
        lut: { enabled: p.lutPreset !== 'none', preset: p.lutPreset, intensity: 0.85 },
      },
      p.name
    );
  };

  const handleSaveCustom = () => {
    const name = customName.trim();
    if (!name) return;
    const next: SavedVideoPreset[] = [
      ...saved.presets,
      {
        id: `custom-${Date.now().toString(36)}`,
        name: name.slice(0, 40),
        brightness: current.colorCorrection.brightness,
        contrast: current.colorCorrection.contrast,
        saturation: current.colorCorrection.saturation,
        gamma: current.colorCorrection.gamma,
        hue: current.colorCorrection.hue,
        blurRadius: current.blur.enabled ? current.blur.radius : 0,
        sharpenStrength: current.sharpen.enabled ? current.sharpen.strength : 0,
        lutPreset: current.lut.enabled ? current.lut.preset : 'none',
      },
    ];
    api.saveConfig({ presets: next });
    setCustomName('');
    setFeedback({ ok: true, text: `Filtre personnalisé « ${name} » enregistré.` });
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wand2 className="h-4 w-4 text-violet-400" />
            <h4 className="text-sm font-semibold text-white">Étalonnage GPU & Correction Colorimétrique</h4>
          </div>
          <button
            type="button"
            disabled={!selected}
            onClick={() => apply(createDefaultVideoFilters(), 'Réinitialiser')}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10 disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" />
            Réinitialiser
          </button>
        </div>

        {selected ? (
          <p className="text-xs text-zinc-400">
            Source cible (prévisualisation en direct sur le canevas) : <strong className="text-white">{selected.name}</strong>
          </p>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2.5 text-xs text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Aucune source sélectionnée. Sélectionnez une caméra, vidéo ou image dans le Studio pour appliquer ces filtres GPU en temps réel.
            </span>
          </div>
        )}
      </div>

      {selected && (
        <div className="rounded-xl border border-white/10 bg-[#101018] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Luminosité</span>
              <span className="font-mono">{current.colorCorrection.brightness.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-0.5}
              max={0.5}
              step={0.02}
              value={current.colorCorrection.brightness}
              onChange={(e) =>
                apply(
                  { colorCorrection: { ...current.colorCorrection, enabled: true, brightness: Number(e.target.value) } },
                  'Luminosité'
                )
              }
              className="w-full accent-violet-500"
            />
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Contraste</span>
              <span className="font-mono">{current.colorCorrection.contrast.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.3}
              max={2.2}
              step={0.02}
              value={current.colorCorrection.contrast}
              onChange={(e) =>
                apply(
                  { colorCorrection: { ...current.colorCorrection, enabled: true, contrast: Number(e.target.value) } },
                  'Contraste'
                )
              }
              className="w-full accent-violet-500"
            />
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Saturation</span>
              <span className="font-mono">{current.colorCorrection.saturation.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={2.2}
              step={0.02}
              value={current.colorCorrection.saturation}
              onChange={(e) =>
                apply(
                  { colorCorrection: { ...current.colorCorrection, enabled: true, saturation: Number(e.target.value) } },
                  'Saturation'
                )
              }
              className="w-full accent-violet-500"
            />
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Gamma</span>
              <span className="font-mono">{current.colorCorrection.gamma.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.02}
              value={current.colorCorrection.gamma}
              onChange={(e) =>
                apply(
                  { colorCorrection: { ...current.colorCorrection, enabled: true, gamma: Number(e.target.value) } },
                  'Gamma'
                )
              }
              className="w-full accent-violet-500"
            />
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Balance / Teinte (Hue)</span>
              <span className="font-mono">{current.colorCorrection.hue}°</span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              step={2}
              value={current.colorCorrection.hue}
              onChange={(e) =>
                apply(
                  { colorCorrection: { ...current.colorCorrection, enabled: true, hue: Number(e.target.value) } },
                  'Teinte'
                )
              }
              className="w-full accent-violet-500"
            />
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Flou GPU</span>
              <span className="font-mono">{current.blur.enabled ? current.blur.radius.toFixed(1) : '0.0'} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={current.blur.enabled ? current.blur.radius : 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                apply({ blur: { enabled: v > 0, radius: v } }, 'Flou');
              }}
              className="w-full accent-violet-500"
            />
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Netteté (Sharpen)</span>
              <span className="font-mono">{current.sharpen.enabled ? current.sharpen.strength.toFixed(2) : '0.00'}</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={current.sharpen.enabled ? current.sharpen.strength : 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                apply({ sharpen: { enabled: v > 0, strength: v } }, 'Netteté');
              }}
              className="w-full accent-violet-500"
            />
          </label>

          <label className="space-y-1 text-xs text-zinc-300">
            <span>LUT 3D</span>
            <select
              value={current.lut.enabled ? current.lut.preset : 'none'}
              onChange={(e) => {
                const preset = e.target.value as LutPresetId;
                apply({ lut: { enabled: preset !== 'none', preset, intensity: 0.85 } }, 'LUT 3D');
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
            >
              {LUT_PRESETS.filter((p) => p.id !== 'custom').map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={current.chromaKey.enabled}
                onChange={(e) =>
                  apply({ chromaKey: { ...current.chromaKey, enabled: e.target.checked } }, 'Chroma Key')
                }
                className="h-4 w-4 accent-emerald-500"
              />
              Chroma Key vert rapide
            </label>
          </div>
        </div>
      )}

      {/* Filtres personnalisés sauvegardés */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Filtres personnalisés sauvegardés
        </h4>
        <div className="flex flex-wrap gap-2">
          {saved.presets.map((p) => (
            <div key={p.id} className="inline-flex items-center rounded-lg border border-white/10 bg-white/5 text-xs">
              <button
                type="button"
                disabled={!selected}
                onClick={() => applySaved(p)}
                className="px-3 py-1.5 font-medium text-white hover:text-violet-300 disabled:opacity-45"
              >
                {p.name}
              </button>
              {p.id.startsWith('custom-') && (
                <button
                  type="button"
                  onClick={() => {
                    api.saveConfig({ presets: saved.presets.filter((x) => x.id !== p.id) });
                    refresh();
                  }}
                  className="px-2 py-1.5 text-zinc-400 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
        {selected && (
          <div className="flex gap-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Nom du filtre personnalisé..."
              className="flex-1 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleSaveCustom}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Sauvegarder
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            feedback.ok
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/30 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};

export const VideoFiltersPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.video-filters',
    name: 'Video Filters Pro',
    description:
      'Correction des couleurs GPU complète : luminosité, contraste, saturation, gamma, balance/teinte, flou gaussien, netteté, LUT 3D, Chroma Key et filtres personnalisés sauvegardés.',
    author: 'Studio Mobile Core',
    version: '2.0.0',
    minAppVersion: '2.0.0',
    category: 'video_filters',
    permissions: ['sources:read', 'filters:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/VideoFilters/index.tsx',
    files: ['src/plugins/VideoFilters/index.tsx'],
    pricing: 'free',
    tags: ['filtres', 'gpu', 'luminosite', 'contraste', 'lut', 'nettete'],
    builtin: true,
    screenshots: [
      { title: 'Étalonnage GPU complet', caption: 'Luminosité, contraste, gamma, teinte, flou, netteté', accent: '#06b6d4' },
      { title: 'Filtres personnalisés', caption: 'Sauvegarde locale de vos looks vidéo', accent: '#22c55e' },
    ],
    commands: [
      {
        id: 'reset-filters',
        label: 'Réinitialiser les filtres vidéo',
        description: 'Désactive tous les filtres sur la source sélectionnée.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'reset-filters',
        label: 'Réinitialiser les filtres vidéo',
        description: 'Désactive tous les filtres sur la source sélectionnée.',
      },
      () => {
        const res = api.updateFiltersSafe(createDefaultVideoFilters());
        return res.ok
          ? { ok: true, message: 'Filtres vidéo réinitialisés.' }
          : { ok: false, message: res.error ?? 'Sélectionnez une source.' };
      }
    );
  },
  PanelComponent: VideoFiltersPanel,
};
