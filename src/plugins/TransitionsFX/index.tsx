import React, { useState } from 'react';
import { Sparkles, Play, Scissors, SlidersHorizontal } from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import {
  DIRECTION_OPTIONS,
  TRANSITION_CATALOG,
  type TransitionDirection,
  type TransitionType,
} from '../../types/transitions';

const TransitionsFXPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [, setTick] = useState(0);
  const [tbarPct, setTbarPct] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const cfg = host.getTransitionConfig();
  const canTrans = host.canTransition();
  const activeMeta = TRANSITION_CATALOG.find((t) => t.type === cfg.type);

  const update = (patch: Partial<typeof cfg>) => {
    const res = api.updateTransitionSafe(patch);
    if (!res.ok) api.logNotice(res.error ?? 'Permission refusée.');
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-400" />
            <h4 className="text-sm font-semibold text-white">Moteur de transitions (10 effets réels)</h4>
          </div>
          <span className="text-[11px] font-mono text-violet-300">{activeMeta?.label ?? cfg.type}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {TRANSITION_CATALOG.map((item) => {
            const active = cfg.type === item.type;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => update({ type: item.type as TransitionType })}
                className={`rounded-lg border px-3 py-2 text-xs font-medium text-left transition ${
                  active
                    ? 'border-violet-500 bg-violet-600/20 text-white'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs text-zinc-300">
            <span>Durée de transition</span>
            <span className="font-mono text-violet-300">{cfg.durationMs} ms</span>
          </div>
          <input
            type="range"
            min={100}
            max={3000}
            step={50}
            value={cfg.durationMs}
            onChange={(e) => update({ durationMs: Number(e.target.value) })}
            className="w-full accent-violet-500"
          />
        </label>

        <div className="space-y-1.5">
          <span className="block text-xs text-zinc-300">Direction (Slide / Push / Wipe)</span>
          <div className="grid grid-cols-4 gap-1.5">
            {DIRECTION_OPTIONS.map((dir) => (
              <button
                key={dir.id}
                type="button"
                onClick={() => update({ direction: dir.id as TransitionDirection })}
                className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                  cfg.direction === dir.id
                    ? 'border-violet-500 bg-violet-600/25 text-white'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                {dir.label}
              </button>
            ))}
          </div>
        </div>

        {(cfg.type === 'dip_color' || cfg.type === 'stinger') && (
          <label className="flex items-center justify-between gap-3 text-xs text-zinc-300">
            <span>Couleur d’effet</span>
            <input
              type="color"
              value={cfg.type === 'dip_color' ? cfg.dipColorHex : cfg.stingerColorHex}
              onChange={(e) =>
                update(
                  cfg.type === 'dip_color'
                    ? { dipColorHex: e.target.value }
                    : { stingerColorHex: e.target.value }
                )
              }
              className="h-8 w-14 cursor-pointer rounded border border-white/10 bg-transparent"
            />
          </label>
        )}

        <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.swapPreviewAfterTransition}
            onChange={(e) => update({ swapPreviewAfterTransition: e.target.checked })}
            className="h-4 w-4 accent-violet-500"
          />
          Permuter Préview ↔ Programme après transition
        </label>
      </div>

      {/* Real T-Bar manual preview */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-zinc-300">
          <span className="flex items-center gap-1.5 font-semibold text-white">
            <SlidersHorizontal className="h-3.5 w-3.5 text-violet-400" />
            T-Bar / Prévisualisation manuelle en direct
          </span>
          <span className="font-mono text-violet-300">{tbarPct} %</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          disabled={!canTrans || !activeMeta?.supportsTBar}
          value={tbarPct}
          onChange={(e) => {
            const pct = Number(e.target.value);
            setTbarPct(pct);
            host.setManualTransitionProgress(pct / 100);
            if (pct >= 100 || pct <= 0) setTbarPct(0);
          }}
          className="w-full accent-violet-500 disabled:opacity-40"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!canTrans}
          onClick={() => {
            api.triggerCutSafe();
            refresh();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-40 transition"
        >
          <Scissors className="h-3.5 w-3.5" />
          Cut direct
        </button>
        <button
          type="button"
          disabled={!canTrans}
          onClick={() => {
            api.triggerTransitionSafe();
            refresh();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-40 transition"
        >
          <Play className="h-3.5 w-3.5" />
          Lancer la transition
        </button>
        <button
          type="button"
          onClick={() => host.openInspector('regie')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10"
        >
          Masques Luma & Stinger vidéo →
        </button>
        {!canTrans && (
          <span className="text-xs text-zinc-400">
            Sélectionnez une scène différente en prévisualisation pour déclencher une transition.
          </span>
        )}
      </div>
    </div>
  );
};

export const TransitionsFXPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.transitions-fx',
    name: 'Transitions FX Pro',
    description:
      'Moteur de transitions vidéo complet : Cut, Fondu/Crossfade, Dissolve, Slide, Push, Wipe, Zoom, Dip Couleur, Luma Wipe et Stinger avec T-Bar manuel.',
    author: 'Studio Mobile Core',
    version: '2.0.0',
    minAppVersion: '2.0.0',
    category: 'transitions',
    permissions: ['transitions:control', 'scenes:read', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/TransitionsFX/index.tsx',
    files: ['src/plugins/TransitionsFX/index.tsx'],
    pricing: 'free',
    tags: ['transitions', 'zoom', 'push', 'dissolve', 'crossfade', 't-bar'],
    builtin: true,
    screenshots: [
      { title: '10 transitions réelles', caption: 'Cut, Crossfade, Zoom, Push, Wipe, Stinger', accent: '#a855f7' },
      { title: 'T-Bar & Timing', caption: 'Prévisualisation manuelle au glissement', accent: '#ec4899' },
    ],
    commands: [
      {
        id: 'fade-600',
        label: 'Crossfade fluide (600 ms)',
        description: 'Configure un fondu enchaîné de 600 ms.',
      },
      {
        id: 'zoom-500',
        label: 'Transition Zoom (500 ms)',
        description: 'Configure un zoom fluide entre les scènes.',
      },
      {
        id: 'run-transition',
        label: 'Déclencher la transition active',
        description: 'Envoie la scène Préview vers le Programme.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      { id: 'fade-600', label: 'Crossfade fluide (600 ms)', description: 'Configure un fondu enchaîné de 600 ms.' },
      () => {
        const res = api.updateTransitionSafe({ type: 'fade', durationMs: 600 });
        return res.ok ? { ok: true, message: 'Transition configurée : Crossfade 600 ms.' } : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
    api.registerCommand(
      { id: 'zoom-500', label: 'Transition Zoom (500 ms)', description: 'Configure une transition Zoom 500 ms.' },
      () => {
        const res = api.updateTransitionSafe({ type: 'zoom', durationMs: 500 });
        return res.ok ? { ok: true, message: 'Transition configurée : Zoom 500 ms.' } : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
    api.registerCommand(
      { id: 'run-transition', label: 'Déclencher la transition active', description: 'Envoie Préview vers Programme.' },
      () => {
        const res = api.triggerTransitionSafe();
        return res.ok ? { ok: true, message: 'Transition déclenchée.' } : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
  },
  PanelComponent: TransitionsFXPanel,
};
