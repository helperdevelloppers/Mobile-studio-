import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Radio,
  Server,
  Square,
  Wifi,
} from 'lucide-react';
import { formatBytes, formatDuration } from '../engine/codecSupport';
import {
  RTMP_RELAY_SERVER_SCRIPT,
  STREAM_PLATFORM_PRESETS,
  type StreamConfig,
  type StreamPlatformId,
  type StreamRuntimeState,
  type StreamTransportMode,
} from '../types/streaming';
import { BITRATE_PRESETS } from '../types/studio';

interface StreamingViewProps {
  config: StreamConfig;
  state: StreamRuntimeState;
  outputWidth: number;
  outputHeight: number;
  fps: number;
  onChangeConfig: (patch: Partial<StreamConfig>) => void;
  onToggleStream: () => void;
}

const STATUS_LABELS: Record<StreamRuntimeState['status'], { text: string; tone: string }> = {
  idle: { text: 'Hors ligne', tone: 'text-[#8e98aa]' },
  connecting: { text: 'Connexion en cours…', tone: 'text-[#fbbf24]' },
  live: { text: 'EN DIRECT', tone: 'text-[#f87171]' },
  error: { text: 'Erreur de connexion', tone: 'text-[#fca5a5]' },
  stopped: { text: 'Flux arrêté', tone: 'text-[#9aa5b8]' },
};

export function StreamingView({
  config,
  state,
  outputWidth,
  outputHeight,
  fps,
  onChangeConfig,
  onToggleStream,
}: StreamingViewProps) {
  const [showKey, setShowKey] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [copiedRelay, setCopiedRelay] = useState(false);

  const isLive = state.status === 'live' || state.status === 'connecting';
  const activePreset =
    STREAM_PLATFORM_PRESETS.find((p) => p.id === config.platform) ?? STREAM_PLATFORM_PRESETS[0];
  const statusInfo = STATUS_LABELS[state.status];

  const handleSelectPlatform = (id: StreamPlatformId) => {
    const preset = STREAM_PLATFORM_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    onChangeConfig({
      platform: id,
      rtmpUrl: preset.ingestUrl,
    });
  };

  const handleDownloadRelay = () => {
    const blob = new Blob([RTMP_RELAY_SERVER_SCRIPT], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rtmp-relay-server.mjs';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyRelay = async () => {
    try {
      await navigator.clipboard.writeText(RTMP_RELAY_SERVER_SCRIPT);
      setCopiedRelay(true);
      window.setTimeout(() => setCopiedRelay(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-12">
      {/* Header & Main Live Action */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[#252b38] pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#e8edf5] sm:text-2xl">
            Diffusion en direct (RTMP / WHIP)
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#9aa5b8] sm:text-sm">
            Sortie active :{' '}
            <span className="font-mono text-[#e8edf5]">
              {outputWidth}×{outputHeight} · {fps} IPS
            </span>
            {' · '}
            <span className={`font-semibold ${statusInfo.tone}`}>{statusInfo.text}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleStream}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${
            isLive
              ? 'bg-[#dc2626] text-white hover:bg-[#b91c1c]'
              : 'bg-[#d97706] text-[#0a0c10] hover:bg-[#f59e0b]'
          }`}
        >
          {isLive ? (
            <>
              <Square className="h-4 w-4 fill-current" />
              <span>Arrêter le direct</span>
            </>
          ) : (
            <>
              <Radio className="h-4 w-4" />
              <span>Démarrer le direct</span>
            </>
          )}
        </button>
      </div>

      {/* Real live metrics when active or stopped with data */}
      {(state.status === 'live' || state.bytesSent > 0) && (
        <div className="mb-6 grid grid-cols-3 gap-3 rounded-xl bg-[#12151c] p-4 ring-1 ring-[#252b38]">
          <div>
            <span className="block text-[11px] text-[#8e98aa]">Durée</span>
            <span className="font-mono text-lg font-semibold tabular-nums text-[#e8edf5]">
              {formatDuration(state.elapsedSeconds)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[#8e98aa]">Débit mesuré</span>
            <span className="font-mono text-lg font-semibold tabular-nums text-[#e8edf5]">
              {state.measuredKbps > 0 ? `${state.measuredKbps} kbps` : '—'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[#8e98aa]">Données envoyées</span>
            <span className="font-mono text-lg font-semibold tabular-nums text-[#e8edf5]">
              {formatBytes(state.bytesSent)}
            </span>
          </div>
        </div>
      )}

      {state.error && (
        <div className="mb-6 rounded-xl bg-[#dc2626]/12 px-4 py-3 text-xs leading-relaxed text-[#fca5a5] ring-1 ring-[#dc2626]/35">
          {state.error}
        </div>
      )}

      {/* Honest Browser vs Android RTMP explanation */}
      <div className="mb-6 rounded-xl bg-[#141820] px-4 py-3 text-xs leading-relaxed text-[#b4bed0] ring-1 ring-[#252b38]">
        <strong className="text-[#e8edf5]">Transparence technique :</strong> un navigateur ne peut
        pas ouvrir de socket TCP brute vers <span className="font-mono">rtmp://</span>. Utilisez
        soit le <strong>relais WebSocket → RTMP</strong> (script open source Node + FFmpeg fourni
        ci-dessous ou MediaMTX), soit <strong>WHIP (WebRTC)</strong> en direct sans relais. Sur
        l’application <strong>Android native</strong>, <strong>RootEncoder</strong> (Apache 2.0,
        gratuit) diffuse directement en RTMP/RTMPS vers Twitch, YouTube, Kick et Facebook sans
        ordinateur.
      </div>

      {/* Transport Mode Tabs */}
      <div className="mb-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(
          [
            {
              id: 'rtmp_relay',
              title: 'Relais WebSocket → RTMP',
              desc: 'Twitch, YouTube, Kick, Facebook via pont FFmpeg / MediaMTX',
              icon: Server,
            },
            {
              id: 'whip',
              title: 'WHIP direct (WebRTC)',
              desc: 'Envoi direct depuis le navigateur sans relais Node.js',
              icon: Wifi,
            },
          ] as { id: StreamTransportMode; title: string; desc: string; icon: typeof Server }[]
        ).map((mode) => {
          const Icon = mode.icon;
          const active = config.transport === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              disabled={isLive}
              onClick={() => onChangeConfig({ transport: mode.id })}
              className={`flex items-start gap-3 rounded-xl p-4 text-left ring-1 transition-colors disabled:opacity-50 ${
                active
                  ? 'bg-[#1c2331] text-white ring-[#3b82f6]/60'
                  : 'bg-[#12151c] text-[#9aa5b8] ring-[#252b38] hover:bg-[#171c26]'
              }`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-[#60a5fa]' : 'text-[#687387]'}`} />
              <span>
                <span className="block text-sm font-semibold">{mode.title}</span>
                <span className="mt-0.5 block text-xs text-[#8e98aa]">{mode.desc}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Destination & Credentials */}
        <section className="space-y-5 rounded-xl bg-[#12151c] p-5 ring-1 ring-[#252b38] lg:col-span-7">
          {config.transport === 'rtmp_relay' ? (
            <>
              <div className="space-y-2">
                <span className="text-xs font-semibold text-[#e8edf5]">Plateforme RTMP</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {STREAM_PLATFORM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isLive}
                      onClick={() => handleSelectPlatform(preset.id)}
                      className={`min-h-[38px] rounded-lg px-2.5 text-xs font-medium ring-1 transition-colors disabled:opacity-50 ${
                        config.platform === preset.id
                          ? 'bg-[#d97706]/20 text-[#fbbf24] ring-[#d97706]/50'
                          : 'bg-[#0b0d11] text-[#b4bed0] ring-[#252b38] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#8e98aa]">{activePreset.helpHint}</p>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#c7d0e0]">URL du serveur RTMP / RTMPS</span>
                <input
                  type="text"
                  disabled={isLive}
                  value={config.rtmpUrl}
                  onChange={(e) => onChangeConfig({ rtmpUrl: e.target.value })}
                  placeholder="rtmp://live.twitch.tv/app/"
                  className="h-10 w-full rounded-lg bg-[#0b0d11] px-3 font-mono text-xs text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6] disabled:opacity-50"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#c7d0e0]">Clé de flux (Stream Key)</span>
                <div className="flex gap-2">
                  <input
                    type={showKey ? 'text' : 'password'}
                    disabled={isLive}
                    autoComplete="off"
                    value={config.streamKey}
                    onChange={(e) => onChangeConfig({ streamKey: e.target.value })}
                    placeholder="Saisissez votre clé secrète de diffusion…"
                    className="h-10 flex-1 rounded-lg bg-[#0b0d11] px-3 font-mono text-xs text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6] disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? 'Masquer la clé' : 'Afficher la clé'}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1c212b] text-[#b4bed0] ring-1 ring-[#252b38] hover:text-white"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-[#7b869a]">
                  Conservée uniquement en mémoire de session (jamais enregistrée ni partagée).
                </p>
              </label>

              <label className="block space-y-1.5 border-t border-[#252b38] pt-4">
                <span className="text-xs font-medium text-[#c7d0e0]">
                  Adresse du relais WebSocket (pont FFmpeg / MediaMTX)
                </span>
                <input
                  type="text"
                  disabled={isLive}
                  value={config.relayWsUrl}
                  onChange={(e) => onChangeConfig({ relayWsUrl: e.target.value })}
                  placeholder="ws://localhost:8080/relay"
                  className="h-10 w-full rounded-lg bg-[#0b0d11] px-3 font-mono text-xs text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6] disabled:opacity-50"
                />
              </label>
            </>
          ) : (
            <>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#c7d0e0]">Endpoint WHIP (HTTPS)</span>
                <input
                  type="url"
                  disabled={isLive}
                  value={config.whipUrl}
                  onChange={(e) => onChangeConfig({ whipUrl: e.target.value })}
                  placeholder="https://serveur-media.exemple/live/whip"
                  className="h-10 w-full rounded-lg bg-[#0b0d11] px-3 font-mono text-xs text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6] disabled:opacity-50"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#c7d0e0]">
                  Jeton Bearer (optionnel)
                </span>
                <div className="flex gap-2">
                  <input
                    type={showToken ? 'text' : 'password'}
                    disabled={isLive}
                    autoComplete="off"
                    value={config.whipToken}
                    onChange={(e) => onChangeConfig({ whipToken: e.target.value })}
                    placeholder="Laisser vide si non requis par le serveur"
                    className="h-10 flex-1 rounded-lg bg-[#0b0d11] px-3 font-mono text-xs text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6] disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    aria-label={showToken ? 'Masquer le jeton' : 'Afficher le jeton'}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1c212b] text-[#b4bed0] ring-1 ring-[#252b38] hover:text-white"
                  >
                    {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
            </>
          )}

          {/* Video Bitrate selector */}
          <div className="space-y-2 border-t border-[#252b38] pt-4">
            <span className="text-xs font-medium text-[#c7d0e0]">Débit vidéo cible</span>
            <div className="grid grid-cols-3 gap-2">
              {BITRATE_PRESETS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  disabled={isLive}
                  onClick={() => onChangeConfig({ videoBitrateBps: b.value })}
                  className={`min-h-[38px] rounded-lg font-mono text-xs font-medium ring-1 disabled:opacity-50 ${
                    config.videoBitrateBps === b.value
                      ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                      : 'bg-[#0b0d11] text-[#b4bed0] ring-[#252b38]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Open-source Relay Server Download */}
        <section className="flex flex-col justify-between space-y-4 rounded-xl bg-[#12151c] p-5 ring-1 ring-[#252b38] lg:col-span-5">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#e8edf5]">
              Script relais RTMP open source
            </h2>
            <p className="text-xs leading-relaxed text-[#9aa5b8]">
              Pour diffuser depuis ce navigateur vers Twitch, YouTube, Kick ou Facebook Live,
              hébergez ce petit pont gratuit (Node.js + <span className="font-mono">ws</span> +{' '}
              <span className="font-mono">ffmpeg</span>) sur un VPS, Raspberry Pi ou PC.
            </p>
            <div className="rounded-lg bg-[#0a0c10] p-3 font-mono text-[11px] leading-relaxed text-[#93c5fd] ring-1 ring-[#1e2430]">
              <div>npm install ws</div>
              <div>node rtmp-relay-server.mjs</div>
            </div>
            <p className="text-[11px] leading-relaxed text-[#8e98aa]">
              Sur l’application Android native (onglet <strong>Android</strong>), ce relais n’est
              pas nécessaire : <strong>RootEncoder</strong> (Apache 2.0) se connecte directement aux
              serveurs RTMP/RTMPS depuis votre téléphone.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDownloadRelay}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold text-white hover:bg-[#2563eb]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Télécharger .mjs</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyRelay()}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#1c212b] px-3 text-xs font-medium text-[#e8edf5] ring-1 ring-[#2e3646]"
            >
              {copiedRelay ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedRelay ? 'Copié' : 'Copier'}</span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
