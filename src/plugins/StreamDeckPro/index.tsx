import React, { useState } from 'react';
import {
  Grid,
  Edit3,
  Check,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';

type DeckActionType =
  | 'take_scene'
  | 'trigger_cut'
  | 'trigger_transition'
  | 'toggle_mute'
  | 'toggle_record'
  | 'pause_record'
  | 'capture_snapshot'
  | 'save_replay'
  | 'open_plugin'
  | 'run_command';

interface DeckPadConfig {
  id: string;
  label: string;
  color: string;
  action: DeckActionType;
  targetId?: string;
}

const DEFAULT_DECK_CONFIG: { pads: DeckPadConfig[] } = {
  pads: [
    { id: 'pad-1', label: 'COUPE (CUT)', color: '#dc2626', action: 'trigger_cut' },
    { id: 'pad-2', label: 'TRANSITION', color: '#7c3aed', action: 'trigger_transition' },
    { id: 'pad-3', label: 'MUTE MASTER', color: '#d97706', action: 'toggle_mute' },
    { id: 'pad-4', label: 'REC ON / OFF', color: '#e11d48', action: 'toggle_record' },
    { id: 'pad-5', label: 'PAUSE REC', color: '#ca8a04', action: 'pause_record' },
    { id: 'pad-6', label: 'PHOTO PNG', color: '#0284c7', action: 'capture_snapshot' },
    { id: 'pad-7', label: 'SAUVER REPLAY', color: '#ea580c', action: 'save_replay' },
    { id: 'pad-8', label: 'AUDIO FX PRO', color: '#4f46e5', action: 'open_plugin', targetId: 'studio.audio-fx' },
    { id: 'pad-9', label: 'CHROMA KEY', color: '#059669', action: 'open_plugin', targetId: 'studio.chroma-key' },
  ],
};

const PAD_COLORS = ['#7c3aed', '#dc2626', '#059669', '#0284c7', '#d97706', '#db2777', '#4f46e5', '#334155'];

const StreamDeckProPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const saved = api.getConfig<{ pads: DeckPadConfig[] }>(DEFAULT_DECK_CONFIG);
  const [editMode, setEditMode] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const scenes = host.getScenes();
  const commands = host.getAvailableCommands();
  const master = host.getMasterAudio();
  const rec = host.getRecordingSettings();
  const programId = host.getProgramSceneId();

  const updatePads = (next: DeckPadConfig[]) => {
    api.saveConfig({ pads: next });
    refresh();
  };

  const executePad = (pad: DeckPadConfig) => {
    switch (pad.action) {
      case 'take_scene': {
        const scene = scenes.find((s) => s.id === pad.targetId) ?? scenes[0];
        if (!scene) {
          setFeedback({ ok: false, text: 'Scène introuvable.' });
          return;
        }
        host.takeSceneLive(scene.id);
        setFeedback({ ok: true, text: `Scène « ${scene.name} » passée en direct.` });
        break;
      }
      case 'trigger_cut': {
        const res = api.triggerCutSafe();
        setFeedback({ ok: res.ok, text: res.ok ? 'Coupe directe exécutée.' : res.error ?? 'Refusé.' });
        break;
      }
      case 'trigger_transition': {
        const res = api.triggerTransitionSafe();
        setFeedback({ ok: res.ok, text: res.ok ? 'Transition lancée.' : res.error ?? 'Refusé.' });
        break;
      }
      case 'toggle_mute': {
        const res = api.setMasterMutedSafe(!master.muted);
        setFeedback({
          ok: res.ok,
          text: res.ok ? (!master.muted ? 'Master Audio coupé.' : 'Master Audio réactivé.') : res.error ?? 'Refusé.',
        });
        break;
      }
      case 'toggle_record': {
        const res = api.controlRecordingSafe('toggle');
        setFeedback({ ok: res.ok, text: res.ok ? 'Enregistrement basculé.' : res.error ?? 'Refusé.' });
        break;
      }
      case 'pause_record': {
        const res = api.controlRecordingSafe('pause');
        setFeedback({ ok: res.ok, text: res.ok ? 'Pause REC basculée.' : res.error ?? 'Refusé.' });
        break;
      }
      case 'capture_snapshot': {
        const res = api.controlRecordingSafe('snapshot');
        setFeedback({ ok: res.ok, text: res.ok ? 'Capture PNG déclenchée.' : res.error ?? 'Refusé.' });
        break;
      }
      case 'save_replay': {
        const res = api.controlReplaySafe('save');
        setFeedback({ ok: res.ok, text: res.ok ? 'Replay sauvegardé.' : res.error ?? 'Refusé.' });
        break;
      }
      case 'open_plugin': {
        if (pad.targetId) host.openPluginPanel(pad.targetId);
        break;
      }
      case 'run_command': {
        const cmd = commands.find((c) => c.id === pad.targetId);
        if (!cmd) {
          setFeedback({ ok: false, text: 'Commande introuvable (vérifiez que son plugin est actif).' });
          return;
        }
        const res = cmd.run();
        setFeedback({ ok: res.ok, text: res.message });
        break;
      }
    }
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#101018] p-4">
        <div className="flex items-center gap-2">
          <Grid className="h-4 w-4 text-violet-400" />
          <div>
            <h4 className="text-sm font-semibold text-white">Stream Deck Tactile Personnalisable</h4>
            <p className="text-xs text-zinc-400">
              Déclenchez vos scènes, transitions, enregistrements et commandes de plugins d’une touche.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {editMode && (
            <button
              type="button"
              onClick={() =>
                updatePads([
                  ...saved.pads,
                  {
                    id: `pad-${Date.now().toString(36)}`,
                    label: 'NOUVEAU BOUTON',
                    color: '#334155',
                    action: 'trigger_transition',
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter un pad
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              editMode
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
            }`}
          >
            {editMode ? <Check className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
            {editMode ? 'Terminer édition' : 'Personnaliser'}
          </button>
        </div>
      </div>

      {/* Grille de pads */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {saved.pads.map((pad) => {
          const isLit =
            (pad.action === 'toggle_mute' && master.muted) ||
            (pad.action === 'toggle_record' && rec.isRecording) ||
            (pad.action === 'take_scene' && pad.targetId === programId);

          if (!editMode) {
            return (
              <button
                key={pad.id}
                type="button"
                onClick={() => executePad(pad)}
                style={{ borderColor: `${pad.color}88` }}
                className={`relative flex min-h-[76px] flex-col items-center justify-center rounded-xl border-2 bg-[#141422] p-3 text-center transition active:scale-95 hover:bg-white/[0.06] ${
                  isLit ? 'ring-2 ring-white/60' : ''
                }`}
              >
                <span
                  className="mb-1.5 h-1.5 w-10 rounded-full"
                  style={{ backgroundColor: pad.color }}
                />
                <span className="text-xs font-bold tracking-wide text-white">{pad.label}</span>
                {isLit && <span className="mt-1 text-[10px] font-mono text-emerald-300">ACTIF</span>}
              </button>
            );
          }

          return (
            <div
              key={pad.id}
              className="rounded-xl border border-white/15 bg-[#101018] p-3 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-1">
                <input
                  type="text"
                  value={pad.label}
                  onChange={(e) =>
                    updatePads(
                      saved.pads.map((p) => (p.id === pad.id ? { ...p, label: e.target.value } : p))
                    )
                  }
                  className="w-full rounded border border-white/10 bg-[#0b0b12] px-2 py-1 text-xs font-semibold text-white"
                />
                <button
                  type="button"
                  onClick={() => updatePads(saved.pads.filter((p) => p.id !== pad.id))}
                  className="p-1 text-zinc-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <select
                value={pad.action}
                onChange={(e) =>
                  updatePads(
                    saved.pads.map((p) =>
                      p.id === pad.id ? { ...p, action: e.target.value as DeckActionType } : p
                    )
                  )
                }
                className="w-full rounded border border-white/10 bg-[#0b0b12] px-2 py-1 text-[11px] text-zinc-200"
              >
                <option value="trigger_cut">Coupe directe (CUT)</option>
                <option value="trigger_transition">Lancer transition</option>
                <option value="take_scene">Passer une scène en direct</option>
                <option value="toggle_mute">Mute / Unmute Master Audio</option>
                <option value="toggle_record">Démarrer / Arrêter REC</option>
                <option value="pause_record">Pause / Reprendre REC</option>
                <option value="capture_snapshot">Photo PNG instantanée</option>
                <option value="save_replay">Sauvegarder Replay</option>
                <option value="run_command">Commande de plugin</option>
                <option value="open_plugin">Ouvrir un plugin</option>
              </select>

              {pad.action === 'take_scene' && (
                <select
                  value={pad.targetId ?? ''}
                  onChange={(e) =>
                    updatePads(
                      saved.pads.map((p) => (p.id === pad.id ? { ...p, targetId: e.target.value } : p))
                    )
                  }
                  className="w-full rounded border border-white/10 bg-[#0b0b12] px-2 py-1 text-[11px] text-white"
                >
                  <option value="">Choisir une scène...</option>
                  {scenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}

              {pad.action === 'run_command' && (
                <select
                  value={pad.targetId ?? ''}
                  onChange={(e) =>
                    updatePads(
                      saved.pads.map((p) => (p.id === pad.id ? { ...p, targetId: e.target.value } : p))
                    )
                  }
                  className="w-full rounded border border-white/10 bg-[#0b0b12] px-2 py-1 text-[11px] text-white"
                >
                  <option value="">Choisir une commande...</option>
                  {commands.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}

              {pad.action === 'open_plugin' && (
                <input
                  type="text"
                  value={pad.targetId ?? ''}
                  onChange={(e) =>
                    updatePads(
                      saved.pads.map((p) => (p.id === pad.id ? { ...p, targetId: e.target.value } : p))
                    )
                  }
                  placeholder="ID plugin (ex. studio.audio-fx)"
                  className="w-full rounded border border-white/10 bg-[#0b0b12] px-2 py-1 text-[11px] text-white"
                />
              )}

              <div className="flex flex-wrap gap-1 pt-0.5">
                {PAD_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() =>
                      updatePads(saved.pads.map((p) => (p.id === pad.id ? { ...p, color: col } : p)))
                    }
                    className={`h-4 w-4 rounded-full border ${
                      pad.color === col ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
            </div>
          );
        })}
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

export const StreamDeckProPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.stream-deck',
    name: 'Stream Deck Pro',
    description:
      'Tableau de contrôle tactile personnalisable : raccourcis rapides vers vos scènes, transitions, enregistrements, replays, audio et commandes de plugins.',
    author: 'Studio Mobile Core',
    version: '1.0.0',
    minAppVersion: '2.1.0',
    category: 'deck',
    permissions: [
      'scenes:read',
      'scenes:write',
      'audio:write',
      'transitions:control',
      'recording:control',
      'replay:control',
      'commands:register',
      'ui:panel',
    ],
    entry: 'src/plugins/StreamDeckPro/index.tsx',
    files: ['src/plugins/StreamDeckPro/index.tsx'],
    pricing: 'free',
    tags: ['stream deck', 'macro', 'boutons', 'tactile', 'raccourcis'],
    builtin: true,
    screenshots: [
      { title: 'Grille tactile', caption: 'Pads personnalisables avec témoin d’état en direct', accent: '#7c3aed' },
      { title: 'Macros complètes', caption: 'Scènes, REC, Mute, Replay et commandes de plugins', accent: '#ec4899' },
    ],
  },
  PanelComponent: StreamDeckProPanel,
};
