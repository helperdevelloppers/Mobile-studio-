import React, { useState } from 'react';
import {
  Wifi,
  Globe,
  Plus,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Info,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import { createSource } from '../../types/scenes';

const NetworkVideoProPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [streamUrl, setStreamUrl] = useState('');
  const [streamName, setStreamName] = useState('Flux réseau HLS/HTTP');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const wifiCameras = host.getWifiCameras();
  const activeScene = host.getActiveScene();
  const networkSources = activeScene.sources.filter((s) => s.type === 'network_stream');

  const handleConnectStream = async () => {
    const cleanUrl = streamUrl.trim();
    let parsed: URL;
    try {
      parsed = new URL(cleanUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Seuls les protocoles HTTP/HTTPS (.m3u8, MP4, WebM) sont pris en charge.');
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Saisissez une URL HTTP ou HTTPS valide.',
      });
      return;
    }

    if (!api.hasPermission('sources:write')) {
      setFeedback({ ok: false, text: 'Permission sources:write refusée.' });
      return;
    }

    setBusy(true);
    try {
      const src = createSource('network_stream', {
        name: streamName.trim() || 'Flux réseau',
        streamUrl: parsed.toString(),
      });
      host.addSourceToActiveScene(src);
      await host.loadNetworkStream(src, parsed.toString());
      setFeedback({ ok: true, text: `Flux réseau connecté : ${src.name}` });
      setStreamUrl('');
      refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Erreur de lecture du flux réseau.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Flux HLS / HTTP réels */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-sky-400" />
          <h4 className="text-sm font-semibold text-white">Source Vidéo Réseau (HLS .m3u8 & HTTP MP4/WebM)</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={streamName}
            onChange={(e) => setStreamName(e.target.value)}
            placeholder="Nom de la source"
            className="rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs text-white"
          />
          <input
            type="url"
            value={streamUrl}
            onChange={(e) => setStreamUrl(e.target.value)}
            placeholder="https://exemple.com/live/flux.m3u8"
            className="sm:col-span-2 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs text-white"
          />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleConnectStream()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" />
          {busy ? 'Connexion en cours...' : 'Ajouter et connecter le flux'}
        </button>

        {networkSources.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold text-zinc-300">
              Flux actifs dans la scène ({networkSources.length})
            </div>
            {networkSources.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-white truncate">{s.name}</div>
                  <div className="truncate text-[11px] text-zinc-400">{s.streamUrl || s.runtimeStatus || 'Non lié'}</div>
                  {s.runtimeError && <div className="text-[11px] text-red-300">{s.runtimeError}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    host.selectSource(s.id);
                    host.openAppTab('studio');
                  }}
                  className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/10"
                >
                  Voir dans Studio
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Caméras réseau locales WebRTC Wi-Fi */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-emerald-400" />
            <h4 className="text-sm font-semibold text-white">
              Flux Caméras IP / Wi-Fi WebRTC locales ({wifiCameras.length})
            </h4>
          </div>
          <button
            type="button"
            onClick={() => host.openAppTab('multicam')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
          >
            <QrCode className="h-3.5 w-3.5" />
            Appairer un appareil par QR Code
          </button>
        </div>

        {wifiCameras.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Aucun appareil Wi-Fi WebRTC connecté actuellement. Utilisez le bouton d’appairage QR Code ci-dessus pour ajouter un autre téléphone comme source vidéo réseau locale.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {wifiCameras.map((cam) => (
              <div
                key={cam.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-medium text-white">{cam.label}</div>
                  <div className="text-[11px] text-emerald-300">
                    {cam.stats.width}×{cam.stats.height} · WebRTC connecté
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    host.addWifiCameraToActiveScene(cam.id);
                    setFeedback({ ok: true, text: `Caméra réseau « ${cam.label} » ajoutée à la scène.` });
                  }}
                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
                >
                  Ajouter à la scène
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Transparence technique NDI */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-100">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
        <div className="space-y-1">
          <div className="font-semibold">À propos de NDI® natif (NewTek / Vizrt)</div>
          <p className="text-amber-200/90 leading-relaxed">
            La découverte mDNS UDP et le codec propriétaire NDI® ne sont pas exécutables directement dans un navigateur web. Sur cette version web, utilisez des flux réseau <strong>HLS (.m3u8)</strong>, <strong>HTTP</strong> ou <strong>WebRTC Wi-Fi local</strong> (ou une passerelle NDI Bridge vers WebRTC/HLS). L’intégration NDI® directe nécessite le SDK NDI Android natif dans la couche Kotlin/C++.
          </p>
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

export const NetworkVideoProPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.network-video',
    name: 'NDI & Network Video Pro',
    description:
      'Réception et gestion de flux vidéo réseau HLS (.m3u8), HTTP MP4/WebM et caméras locales Wi-Fi WebRTC avec documentation transparente d’architecture NDI.',
    author: 'Studio Mobile Core',
    version: '1.0.0',
    minAppVersion: '2.1.0',
    category: 'network',
    permissions: ['sources:read', 'sources:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/NetworkVideoPro/index.tsx',
    files: ['src/plugins/NetworkVideoPro/index.tsx'],
    pricing: 'free',
    tags: ['ndi', 'reseau', 'hls', 'm3u8', 'webrtc', 'ip'],
    builtin: true,
    screenshots: [
      { title: 'Flux HLS & HTTP', caption: 'Décodage temps réel via hls.js dans le compositeur', accent: '#0ea5e9' },
      { title: 'Wi-Fi WebRTC LAN', caption: 'Découverte et injection des téléphones appairés', accent: '#10b981' },
    ],
  },
  PanelComponent: NetworkVideoProPanel,
};
