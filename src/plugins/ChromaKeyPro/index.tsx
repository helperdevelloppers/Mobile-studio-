import React, { useRef, useState } from 'react';
import {
  Pipette,
  Image as ImageIcon,
  Film,
  Palette,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import { createSource } from '../../types/scenes';
import { CHROMA_COLOR_PRESETS, getVideoFilters } from '../../types/videoFilters';

const ChromaKeyProPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [bgColor, setBgColor] = useState('#0f172a');
  const [, setTick] = useState(0);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const refresh = () => setTick((t) => t + 1);

  const activeScene = host.getActiveScene();
  const keyableSources = activeScene.sources.filter(
    (s) => s.type === 'camera' || s.type === 'uvc_camera' || s.type === 'video' || s.type === 'screen'
  );
  const selected = host.getSelectedSource();
  const target =
    (selected && keyableSources.some((s) => s.id === selected.id) ? selected : null) ??
    keyableSources[0] ??
    null;

  const filters = getVideoFilters(target?.videoFilters);
  const chroma = filters.chromaKey;

  const updateChroma = (patch: Partial<typeof chroma>, label: string) => {
    if (!target) {
      setFeedback({ ok: false, text: 'Ajoutez d’abord une caméra ou vidéo dans la scène.' });
      return;
    }
    const res = api.updateSourceFiltersByIdSafe(target.id, {
      chromaKey: { ...chroma, ...patch },
    });
    setFeedback(
      res.ok
        ? { ok: true, text: `Fond vert (${label}) mis à jour sur « ${target.name} ».` }
        : { ok: false, text: res.error ?? 'Permission refusée.' }
    );
    refresh();
  };

  const handleImportBgImage = async (file: File) => {
    const src = createSource('image', {
      name: `Décor · ${file.name}`,
      scaleMode: 'cover',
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
    const res = api.addGraphicsSourceSafe(src, { sendToBack: true });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Permission sources:write requise.' });
      return;
    }
    await host.loadSourceImageFile(src.id, file);
    if (target) host.selectSource(target.id);
    setFeedback({ ok: true, text: `Image décor « ${file.name} » placée derrière la source.` });
    refresh();
  };

  const handleImportBgVideo = async (file: File) => {
    const src = createSource('video', {
      name: `Vidéo Décor · ${file.name}`,
      loop: true,
      muted: true,
      scaleMode: 'cover',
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
    const res = api.addGraphicsSourceSafe(src, { sendToBack: true });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Permission sources:write requise.' });
      return;
    }
    await host.loadSourceVideoFile(src.id, file);
    if (target) host.selectSource(target.id);
    setFeedback({ ok: true, text: `Vidéo décor « ${file.name} » placée derrière la source.` });
    refresh();
  };

  const handleAddColorBg = () => {
    const src = createSource('color', {
      name: 'Décor Couleur',
      colorHex: bgColor,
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
    const res = api.addGraphicsSourceSafe(src, { sendToBack: true });
    if (target) host.selectSource(target.id);
    setFeedback(
      res.ok
        ? { ok: true, text: 'Arrière-plan couleur inséré sous la caméra.' }
        : { ok: false, text: res.error ?? 'Permission refusée.' }
    );
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pipette className="h-4 w-4 text-emerald-400" />
            <h4 className="text-sm font-semibold text-white">Incrustation Chroma Key (Shader WebGL YCbCr)</h4>
          </div>

          {target && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-white cursor-pointer">
              <input
                type="checkbox"
                checked={chroma.enabled}
                onChange={(e) => updateChroma({ enabled: e.target.checked }, e.target.checked ? 'Activé' : 'Désactivé')}
                className="h-4 w-4 accent-emerald-500"
              />
              Suppression fond {chroma.enabled ? 'ACTIVE' : 'OFF'}
            </label>
          )}
        </div>

        {keyableSources.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-400">Source découpée (aperçu direct sur le canevas) :</span>
            <select
              value={target?.id ?? ''}
              onChange={(e) => {
                host.selectSource(e.target.value);
                refresh();
              }}
              className="rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
            >
              {keyableSources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            Ajoutez une caméra, vidéo ou capture d’écran à la scène active pour activer le fond vert.
          </div>
        )}
      </div>

      {target && (
        <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-300 mr-1">Couleur clé :</span>
            {CHROMA_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.hex}
                type="button"
                onClick={() => updateChroma({ enabled: true, colorHex: preset.hex }, preset.label)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                  chroma.colorHex.toLowerCase() === preset.hex.toLowerCase()
                    ? 'border-emerald-400 bg-emerald-500/20 text-white'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: preset.hex }} />
                {preset.label}
              </button>
            ))}
            <input
              type="color"
              value={chroma.colorHex}
              onChange={(e) => updateChroma({ enabled: true, colorHex: e.target.value }, 'Couleur personnalisée')}
              className="h-8 w-12 cursor-pointer rounded border border-white/10 bg-transparent"
              title="Pipette couleur personnalisée"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span>Tolérance (Similarité)</span>
                <span className="font-mono text-emerald-300">{Math.round(chroma.similarity * 100)} %</span>
              </div>
              <input
                type="range"
                min={0.02}
                max={0.75}
                step={0.01}
                value={chroma.similarity}
                onChange={(e) => updateChroma({ enabled: true, similarity: Number(e.target.value) }, 'Tolérance')}
                className="w-full accent-emerald-500"
              />
            </label>

            <label className="space-y-1 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span>Lissage des contours</span>
                <span className="font-mono text-emerald-300">{Math.round(chroma.smoothness * 100)} %</span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.35}
                step={0.01}
                value={chroma.smoothness}
                onChange={(e) => updateChroma({ enabled: true, smoothness: Number(e.target.value) }, 'Contours')}
                className="w-full accent-emerald-500"
              />
            </label>

            <label className="space-y-1 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span>Anti-débordement (Spill)</span>
                <span className="font-mono text-emerald-300">{Math.round(chroma.spill * 100)} %</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={chroma.spill}
                onChange={(e) => updateChroma({ enabled: true, spill: Number(e.target.value) }, 'Spill')}
                className="w-full accent-emerald-500"
              />
            </label>
          </div>
        </div>
      )}

      {/* Remplacement d'arrière-plan */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Remplacement de l’arrière-plan (placé automatiquement derrière la caméra)
        </h4>
        <input
          ref={imgInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportBgImage(f);
            e.target.value = '';
          }}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportBgVideo(f);
            e.target.value = '';
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Importer une Image décor
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10"
          >
            <Film className="h-3.5 w-3.5 text-sky-400" />
            Importer une Vidéo décor
          </button>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0b0b12] px-2 py-1">
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="h-6 w-8 cursor-pointer bg-transparent"
            />
            <button
              type="button"
              onClick={handleAddColorBg}
              className="inline-flex items-center gap-1 text-xs text-zinc-200 hover:text-white pr-1"
            >
              <Palette className="h-3.5 w-3.5" />
              Fond uni
            </button>
          </div>
        </div>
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

export const ChromaKeyProPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.chroma-key',
    name: 'Chroma Key Pro',
    description:
      'Incrustation fond vert/bleu GPU temps réel (tolérance, lissage des contours, anti-spill) avec importation directe d’images et vidéos d’arrière-plan.',
    author: 'Studio Mobile Core',
    version: '1.0.0',
    minAppVersion: '2.1.0',
    category: 'video_filters',
    permissions: ['sources:read', 'sources:write', 'filters:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/ChromaKeyPro/index.tsx',
    files: ['src/plugins/ChromaKeyPro/index.tsx'],
    pricing: 'free',
    tags: ['chroma key', 'fond vert', 'incrustation', 'decor', 'webgl'],
    builtin: true,
    screenshots: [
      { title: 'Décor temps réel', caption: 'Image, vidéo ou couleur placée automatiquement sous la caméra', accent: '#22c55e' },
      { title: 'Précision YCbCr', caption: 'Tolérance, lissage des contours et réduction de reflet vert', accent: '#06b6d4' },
    ],
    commands: [
      {
        id: 'toggle-chroma-key',
        label: 'Activer / Couper le Chroma Key',
        description: 'Bascule le fond vert sur la source sélectionnée.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'toggle-chroma-key',
        label: 'Activer / Couper le Chroma Key',
        description: 'Bascule le fond vert sur la source sélectionnée.',
      },
      () => {
        const cur = api.getActiveSourceSafe();
        const f = getVideoFilters(cur.source?.videoFilters);
        const res = api.updateFiltersSafe({
          chromaKey: { ...f.chromaKey, enabled: !f.chromaKey.enabled },
        });
        return res.ok
          ? { ok: true, message: !f.chromaKey.enabled ? 'Chroma Key activé.' : 'Chroma Key coupé.' }
          : { ok: false, message: res.error ?? 'Sélectionnez une source.' };
      }
    );
  },
  PanelComponent: ChromaKeyProPanel,
};
