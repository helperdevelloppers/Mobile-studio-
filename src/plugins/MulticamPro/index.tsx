import React, { useState } from 'react';
import { Radio, QrCode, LayoutGrid, CheckCircle2, Camera, Usb, Plus } from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import { createSource } from '../../types/scenes';

const MulticamProPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [, setTick] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const refresh = () => setTick((t) => t + 1);

  const scenes = host.getScenes();
  const activeScene = host.getActiveScene();
  const programId = host.getProgramSceneId();
  const previewId = host.getPreviewSceneId();
  const wifiCameras = host.getWifiCameras();
  const videoDevices = host.listVideoDevices();

  const addLocalCamera = (facing: 'user' | 'environment') => {
    const src = createSource('camera', {
      name: facing === 'user' ? 'Caméra avant' : 'Caméra arrière',
      facing,
      mirror: facing === 'user',
      scaleMode: 'cover',
    });
    api.addGraphicsSourceSafe(src);
    void host.startCameraSource(src).then(refresh);
    setFeedback(`Caméra ${facing === 'user' ? 'avant' : 'arrière'} ajoutée à « ${activeScene.name} ».`);
  };

  const addUsbCamera = (dev: MediaDeviceInfo) => {
    const src = createSource('uvc_camera', {
      name: dev.label || 'Caméra USB (UVC)',
      deviceId: dev.deviceId,
      scaleMode: 'cover',
    });
    api.addGraphicsSourceSafe(src);
    void host.startCameraSource(src).then(refresh);
    setFeedback(`Entrée vidéo « ${src.name} » ajoutée.`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-white">Entrées Caméras locales & USB</h4>
            <p className="text-xs text-zinc-400">
              {videoDevices.length} périphérique(s) détecté(s) · Scène active :{' '}
              <strong className="text-zinc-200">{activeScene.name}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => addLocalCamera('user')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
            >
              <Camera className="h-3.5 w-3.5 text-violet-300" />
              + Caméra avant
            </button>
            <button
              type="button"
              onClick={() => addLocalCamera('environment')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
            >
              <Camera className="h-3.5 w-3.5 text-emerald-300" />
              + Caméra arrière
            </button>
          </div>
        </div>

        {videoDevices.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {videoDevices.map((dev, idx) => (
              <button
                key={dev.deviceId || idx}
                type="button"
                onClick={() => addUsbCamera(dev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-200 hover:border-violet-500"
              >
                <Usb className="h-3 w-3 text-violet-300" />
                {dev.label || `Entrée vidéo #${idx + 1}`}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Commutateur Scènes Préview / Programme */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-white">Commutateur Scènes & Multiview</h4>
            <p className="text-xs text-zinc-400">
              {scenes.length} scène{scenes.length > 1 ? 's' : ''} prête{scenes.length > 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => host.openMultiview()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 transition"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Multiview
            </button>
            <button
              type="button"
              onClick={() => host.openAppTab('multicam')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 transition"
            >
              <QrCode className="h-3.5 w-3.5" />
              Appairer Wi-Fi (QR)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {scenes.map((scene) => {
            const isProgram = scene.id === programId;
            const isPreview = scene.id === previewId;
            return (
              <div
                key={scene.id}
                className={`rounded-lg border p-3 flex items-center justify-between gap-2 ${
                  isProgram
                    ? 'border-red-500/60 bg-red-500/10'
                    : isPreview
                    ? 'border-emerald-500/50 bg-emerald-500/10'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">{scene.name}</div>
                  <div className="text-[11px] text-zinc-400">
                    {scene.sources.length} source{scene.sources.length > 1 ? 's' : ''}
                    {isProgram ? ' · EN DIRECT' : isPreview ? ' · PRÉVIEW' : ''}
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      host.selectScenePreview(scene.id);
                      refresh();
                    }}
                    className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                  >
                    PRV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      host.takeSceneLive(scene.id);
                      refresh();
                    }}
                    className="rounded-md border border-red-500/40 bg-red-500/20 px-2 py-1 text-[10px] font-medium text-red-200 hover:bg-red-500/30"
                  >
                    PGM
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Caméras Wi-Fi WebRTC */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-violet-400" />
          <h4 className="text-sm font-semibold text-white">
            Caméras Wi-Fi WebRTC ({wifiCameras.length})
          </h4>
        </div>

        {wifiCameras.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Aucun téléphone distant connecté pour l’instant. Cliquez sur <strong>Appairer Wi-Fi (QR)</strong> pour ajouter un smartphone externe.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {wifiCameras.map((cam) => (
              <div
                key={cam.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-white">{cam.label}</div>
                  <div className="text-[11px] text-zinc-400">
                    {cam.stats.width > 0 ? `${cam.stats.width}×${cam.stats.height}` : cam.connectionState}
                    {cam.stats.fps > 0 ? ` · ${cam.stats.fps} fps` : ''}
                    {cam.stats.rttMs !== null ? ` · ${cam.stats.rttMs} ms` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => host.addWifiCameraToActiveScene(cam.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/15 px-2 py-1 text-[10px] font-medium text-violet-200 hover:bg-violet-500/25"
                >
                  <Plus className="h-3 w-3" />
                  Scène
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
};

export const MulticamProPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.multicam-pro',
    name: 'Multicam Pro',
    description:
      'Production multicaméra : caméras avant/arrière, entrées USB UVC, smartphones distants Wi-Fi WebRTC, commutation PRV/PGM, synchronisation et Multiview.',
    author: 'Studio Mobile Core',
    version: '2.0.0',
    minAppVersion: '2.0.0',
    category: 'multicam',
    permissions: ['scenes:read', 'scenes:write', 'sources:read', 'sources:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/MulticamPro/index.tsx',
    files: ['src/plugins/MulticamPro/index.tsx'],
    pricing: 'free',
    tags: ['multicam', 'webrtc', 'uvc', 'camera-avant-arriere', 'multiview'],
    builtin: true,
    screenshots: [
      { title: 'Entrées Multiples', caption: 'Avant, arrière, USB UVC et Wi-Fi WebRTC', accent: '#ef4444' },
      { title: 'Switch PRV / PGM', caption: 'Commutation instantanée et Multiview', accent: '#10b981' },
    ],
    commands: [
      {
        id: 'list-scenes',
        label: 'Lister les scènes actives',
        description: 'Affiche les scènes disponibles dans le journal du plugin.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'list-scenes',
        label: 'Lister les scènes actives',
        description: 'Affiche les scènes disponibles.',
      },
      () => {
        const res = api.getScenesSafe();
        if (!res.ok) return { ok: false, message: res.error ?? 'Permission refusée.' };
        return {
          ok: true,
          message: `${res.scenes.length} scène(s) : ${res.scenes.map((s) => s.name).join(', ')}`,
        };
      }
    );
  },
  PanelComponent: MulticamProPanel,
};
