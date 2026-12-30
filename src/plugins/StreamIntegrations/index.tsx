import React, { useState } from 'react';
import {
  Radio,
  ArrowUpRight,
  CheckCircle2,
  Globe,
  Eye,
  EyeOff,
  Play,
  Square,
  AlertTriangle,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import { STREAM_PLATFORM_PRESETS, type StreamPlatformId } from '../../types/streaming';

const StreamIntegrationsPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [, setTick] = useState(0);
  const [showKey, setShowKey] = useState(false);
  const refresh = () => setTick((t) => t + 1);

  const cfg = host.getStreamConfig();
  const state = host.getStreamState();

  const selectPlatform = (id: StreamPlatformId) => {
    host.setStreamPlatform(id);
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-violet-400" />
            <div>
              <h4 className="text-sm font-semibold text-white">Destinations & Transport</h4>
              <p className="text-xs text-zinc-400">
                Statut : <strong className="text-zinc-200">{state.status}</strong> ·{' '}
                {state.status === 'live'
                  ? `${state.measuredKbps} kbps · ${Math.round(state.elapsedSeconds)} s`
                  : cfg.transport === 'whip'
                  ? 'WebRTC WHIP'
                  : 'Relais RTMP (WebSocket → FFmpeg)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void host.toggleStreaming().then(refresh);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              state.status === 'live' || state.status === 'connecting'
                ? 'bg-red-500/20 text-red-200 border border-red-500/40 hover:bg-red-500/30'
                : 'bg-violet-600 text-white hover:bg-violet-500'
            }`}
          >
            {state.status === 'live' || state.status === 'connecting' ? (
              <Square className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {state.status === 'live'
              ? 'Arrêter le direct'
              : state.status === 'connecting'
              ? 'Annuler'
              : 'Démarrer le direct'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {STREAM_PLATFORM_PRESETS.map((preset) => {
            const active = cfg.platform === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPlatform(preset.id)}
                className={`rounded-lg border p-3 text-left transition ${
                  active
                    ? 'border-violet-500 bg-violet-600/20'
                    : 'border-white/10 bg-white/[0.03] hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Globe className="h-3.5 w-3.5 text-violet-300" />
                    {preset.label}
                  </span>
                  {active && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                </div>
                <div className="mt-1 truncate font-mono text-[10px] text-zinc-400">
                  {preset.ingestUrl}
                </div>
              </button>
            );
          })}
        </div>

        {/* Configuration RTMP / Clé masquée / WHIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div className="space-y-1">
            <span className="text-xs text-zinc-300">Mode de transport</span>
            <div className="flex gap-2">
              {(['rtmp_relay', 'whip'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    api.configureStreamSafe({ transport: mode });
                    refresh();
                  }}
                  className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    cfg.transport === mode
                      ? 'border-violet-500 bg-violet-600/25 text-white'
                      : 'border-white/10 bg-white/5 text-zinc-300'
                  }`}
                >
                  {mode === 'whip' ? 'WebRTC WHIP' : 'Relais RTMP'}
                </button>
              ))}
            </div>
          </div>

          {cfg.transport === 'rtmp_relay' ? (
            <>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">URL Ingest RTMP</span>
                <input
                  type="text"
                  value={cfg.rtmpUrl}
                  onChange={(e) => {
                    api.configureStreamSafe({ rtmpUrl: e.target.value });
                    refresh();
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs font-mono text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">Clé de diffusion (masquée par défaut)</span>
                <div className="flex gap-1.5">
                  <input
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    value={cfg.streamKey}
                    onChange={(e) => {
                      api.configureStreamSafe({ streamKey: e.target.value });
                      refresh();
                    }}
                    placeholder="Collez votre clé RTMP..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 text-zinc-300 hover:text-white"
                    title={showKey ? 'Masquer' : 'Afficher'}
                  >
                    {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-zinc-300">Relais WebSocket local/FFmpeg</span>
                <input
                  type="text"
                  value={cfg.relayWsUrl}
                  onChange={(e) => {
                    api.configureStreamSafe({ relayWsUrl: e.target.value });
                    refresh();
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs font-mono text-white"
                />
              </label>
            </>
          ) : (
            <label className="block space-y-1">
              <span className="text-xs text-zinc-300">Point d’entrée HTTPS WHIP</span>
              <input
                type="url"
                value={cfg.whipUrl}
                onChange={(e) => {
                  api.configureStreamSafe({ whipUrl: e.target.value });
                  refresh();
                }}
                placeholder="https://serveur-whip/endpoint"
                className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs font-mono text-white"
              />
            </label>
          )}
        </div>
      </div>

      {state.error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{state.error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#101018] p-4">
        <div className="text-xs text-zinc-400">
          Multistream simultané : nécessite un relais FFmpeg/MediaMTX multi-sorties (le navigateur envoie un seul flux vers le relais).
        </div>
        <button
          type="button"
          onClick={() => host.openAppTab('stream')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 transition"
        >
          Ouvrir Streaming complet
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export const StreamIntegrationsPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.stream-integrations',
    name: 'Stream Integrations Pro',
    description:
      'Destinations YouTube, Twitch, Kick, Facebook et RTMP/WHIP avec saisie masquée sécurisée des clés, statistiques réseau en direct et contrôle Start/Stop.',
    author: 'Studio Mobile Core',
    version: '2.0.0',
    minAppVersion: '2.0.0',
    category: 'streaming',
    permissions: ['streaming:read', 'streaming:configure', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/StreamIntegrations/index.tsx',
    files: ['src/plugins/StreamIntegrations/index.tsx'],
    pricing: 'free',
    tags: ['youtube', 'twitch', 'kick', 'rtmp', 'whip', 'live'],
    builtin: true,
    screenshots: [
      { title: 'Plateformes RTMP/WHIP', caption: 'Préconfigurations YouTube, Twitch, Kick, Facebook', accent: '#9333ea' },
      { title: 'Télémétrie & Clé masquée', caption: 'Débit mesuré en direct et erreurs réseau réelles', accent: '#3b82f6' },
    ],
    commands: [
      {
        id: 'mode-whip',
        label: 'Basculer en WebRTC WHIP',
        description: 'Sélectionne le transport faible latence WHIP.',
      },
      {
        id: 'mode-rtmp',
        label: 'Basculer en Relais RTMP',
        description: 'Sélectionne le relais WebSocket → FFmpeg → RTMP.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      { id: 'mode-whip', label: 'Basculer en WebRTC WHIP', description: 'Sélectionne le transport WHIP.' },
      () => {
        const res = api.configureStreamSafe({ transport: 'whip' });
        return res.ok ? { ok: true, message: 'Transport streaming : WebRTC WHIP.' } : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
    api.registerCommand(
      { id: 'mode-rtmp', label: 'Basculer en Relais RTMP', description: 'Sélectionne le relais RTMP.' },
      () => {
        const res = api.configureStreamSafe({ transport: 'rtmp_relay' });
        return res.ok ? { ok: true, message: 'Transport streaming : Relais RTMP.' } : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
  },
  PanelComponent: StreamIntegrationsPanel,
};
