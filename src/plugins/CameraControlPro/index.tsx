import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  BookmarkPlus,
  Trash2,
  RefreshCw,
  Flashlight,
  SwitchCamera,
} from 'lucide-react';
import type {
  CameraControlHardwareInfo,
  StudioPluginModule,
  StudioPluginPanelProps,
} from '../../core/types';
import { createSource } from '../../types/scenes';

interface CameraProfile {
  id: string;
  name: string;
  zoom?: number;
  focusMode?: string;
  exposureMode?: string;
  exposureCompensation?: number;
  whiteBalanceMode?: string;
  colorTemperature?: number;
  torch?: boolean;
}

const DEFAULT_CAMERA_CONFIG: { profiles: CameraProfile[] } = {
  profiles: [],
};

const CameraControlProPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [hw, setHw] = useState<CameraControlHardwareInfo>(() => host.getActiveCameraHardware());
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [profileName, setProfileName] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [, setTick] = useState(0);
  const refresh = () => {
    setHw(host.getActiveCameraHardware());
    setTick((t) => t + 1);
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      setHw(host.getActiveCameraHardware());
    }, 900);
    return () => window.clearInterval(id);
  }, [host]);

  const videoDevices = host.listVideoDevices();
  const saved = api.getConfig<{ profiles: CameraProfile[] }>(DEFAULT_CAMERA_CONFIG);

  const applyConstraint = async (
    patch: Parameters<typeof api.applyCameraConstraintsSafe>[0],
    label: string
  ) => {
    const res = await api.applyCameraConstraintsSafe(patch);
    setFeedback(
      res.ok
        ? { ok: true, text: `Paramètre « ${label} » appliqué au capteur.` }
        : { ok: false, text: res.error ?? 'Réglage matériel refusé par cette caméra.' }
    );
    refresh();
  };

  const addQuickCamera = async (facing: 'user' | 'environment', deviceId?: string, label?: string) => {
    if (!api.hasPermission('sources:write')) {
      setFeedback({ ok: false, text: 'Permission sources:write refusée.' });
      return;
    }
    const isUvc = Boolean(deviceId);
    const src = createSource(isUvc ? 'uvc_camera' : 'camera', {
      name: label ?? (facing === 'user' ? 'Caméra Avant' : 'Caméra Arrière'),
      facing,
      deviceId,
      mirror: facing === 'user' && !isUvc,
    });
    host.addSourceToActiveScene(src);
    await host.startCameraSource(src);
    setFeedback({ ok: true, text: `${src.name} ajoutée et démarrée.` });
    refresh();
  };

  const handleSaveProfile = () => {
    const clean = profileName.trim();
    if (!clean || !hw.available) return;
    const next: CameraProfile[] = [
      ...saved.profiles,
      {
        id: `camprof-${Date.now().toString(36)}`,
        name: clean.slice(0, 40),
        zoom: hw.settings.zoom,
        focusMode: hw.settings.focusMode,
        exposureMode: hw.settings.exposureMode,
        exposureCompensation: hw.settings.exposureCompensation,
        whiteBalanceMode: hw.settings.whiteBalanceMode,
        colorTemperature: hw.settings.colorTemperature,
        torch: hw.settings.torch,
      },
    ];
    api.saveConfig({ profiles: next });
    setProfileName('');
    setFeedback({ ok: true, text: `Profil caméra « ${clean} » sauvegardé.` });
    refresh();
  };

  const applyProfile = async (p: CameraProfile) => {
    const patch: Parameters<typeof api.applyCameraConstraintsSafe>[0] = {};
    if (p.zoom !== undefined && hw.capabilities.zoom) patch.zoom = p.zoom;
    if (p.focusMode && hw.capabilities.focusMode?.includes(p.focusMode)) patch.focusMode = p.focusMode;
    if (p.exposureMode && hw.capabilities.exposureMode?.includes(p.exposureMode)) {
      patch.exposureMode = p.exposureMode;
    }
    if (p.exposureCompensation !== undefined && hw.capabilities.exposureCompensation) {
      patch.exposureCompensation = p.exposureCompensation;
    }
    if (p.whiteBalanceMode && hw.capabilities.whiteBalanceMode?.includes(p.whiteBalanceMode)) {
      patch.whiteBalanceMode = p.whiteBalanceMode;
    }
    if (p.colorTemperature !== undefined && hw.capabilities.colorTemperature) {
      patch.colorTemperature = p.colorTemperature;
    }
    if (p.torch !== undefined && hw.capabilities.torch) patch.torch = p.torch;

    if (Object.keys(patch).length === 0) {
      setFeedback({ ok: false, text: 'Aucun paramètre de ce profil n’est supporté par la caméra active.' });
      return;
    }
    await applyConstraint(patch, `Profil ${p.name}`);
  };

  const caps = hw.capabilities;
  const sets = hw.settings;
  const hasAnyHardwareControl = Boolean(
    caps.zoom ||
      caps.focusMode?.length ||
      caps.focusDistance ||
      caps.exposureMode?.length ||
      caps.exposureCompensation ||
      caps.whiteBalanceMode?.length ||
      caps.colorTemperature ||
      caps.torch
  );

  return (
    <div className="space-y-4">
      {/* Sélection & ajout rapide de caméras */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-violet-400" />
            <h4 className="text-sm font-semibold text-white">Sélection & Ajout de Caméras</h4>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
          >
            <RefreshCw className="h-3 w-3" />
            Actualiser capteur
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void addQuickCamera('user')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-100 hover:bg-white/10"
          >
            <SwitchCamera className="h-3.5 w-3.5 text-sky-400" />
            Démarrer Caméra Avant
          </button>
          <button
            type="button"
            onClick={() => void addQuickCamera('environment')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-100 hover:bg-white/10"
          >
            <SwitchCamera className="h-3.5 w-3.5 text-emerald-400" />
            Démarrer Caméra Arrière
          </button>
        </div>

        {videoDevices.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="flex-1 min-w-[200px] rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs text-white"
            >
              <option value="">Choisir un capteur matériel détecté ({videoDevices.length})...</option>
              {videoDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Caméra vidéo ${idx + 1}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedDeviceId}
              onClick={() => {
                const dev = videoDevices.find((d) => d.deviceId === selectedDeviceId);
                if (dev) void addQuickCamera('environment', dev.deviceId, dev.label || 'Caméra USB/Matérielle');
              }}
              className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-40"
            >
              Activer ce capteur
            </button>
          </div>
        )}
      </div>

      {/* Contrôles matériels réels du capteur actif */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-white">Contrôles Optiques & Capteur (WebRTC Capabilities)</h4>
            <p className="text-xs text-zinc-400">
              {hw.available
                ? `Source active : ${hw.sourceName} (${hw.deviceLabel ?? 'Capteur actif'})`
                : 'Aucune source caméra active détectée dans la scène.'}
            </p>
          </div>
          {caps.torch && (
            <button
              type="button"
              onClick={() => void applyConstraint({ torch: !sets.torch }, 'Torche / Flash')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                sets.torch
                  ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                  : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Flashlight className="h-3.5 w-3.5" />
              {sets.torch ? 'Torche ON' : 'Torche OFF'}
            </button>
          )}
        </div>

        {!hw.available ? (
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            Démarrez ou sélectionnez une caméra dans le Studio pour lire ses capacités optiques réelles (zoom, focus, exposition, balance des blancs).
          </div>
        ) : !hasAnyHardwareControl ? (
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs text-zinc-300">
            Ce navigateur ou ce capteur ne signale aucun contrôle optique manuel via{' '}
            <code className="font-mono text-violet-300">MediaStreamTrack.getCapabilities()</code>. Sur Android Chrome avec caméra arrière, le zoom, l’exposition et la torche apparaissent ici lorsqu’ils sont exposés par le matériel.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {caps.zoom && (
              <label className="space-y-1 text-xs text-zinc-300">
                <div className="flex justify-between">
                  <span>Zoom optique / numérique</span>
                  <span className="font-mono text-violet-300">
                    {(sets.zoom ?? caps.zoom.min).toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={caps.zoom.min}
                  max={caps.zoom.max}
                  step={caps.zoom.step || 0.1}
                  value={sets.zoom ?? caps.zoom.min}
                  onChange={(e) => void applyConstraint({ zoom: Number(e.target.value) }, 'Zoom')}
                  className="w-full accent-violet-500"
                />
              </label>
            )}

            {caps.focusMode && caps.focusMode.length > 0 && (
              <label className="space-y-1 text-xs text-zinc-300">
                <span>Mode de mise au point (Focus)</span>
                <select
                  value={sets.focusMode ?? caps.focusMode[0]}
                  onChange={(e) => void applyConstraint({ focusMode: e.target.value }, 'Mode Focus')}
                  className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
                >
                  {caps.focusMode.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {caps.focusDistance && (
              <label className="space-y-1 text-xs text-zinc-300">
                <div className="flex justify-between">
                  <span>Distance mise au point</span>
                  <span className="font-mono">{(sets.focusDistance ?? caps.focusDistance.min).toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={caps.focusDistance.min}
                  max={caps.focusDistance.max}
                  step={caps.focusDistance.step || 0.05}
                  value={sets.focusDistance ?? caps.focusDistance.min}
                  onChange={(e) =>
                    void applyConstraint({ focusDistance: Number(e.target.value), focusMode: 'manual' }, 'Distance Focus')
                  }
                  className="w-full accent-violet-500"
                />
              </label>
            )}

            {caps.exposureMode && caps.exposureMode.length > 0 && (
              <label className="space-y-1 text-xs text-zinc-300">
                <span>Mode d’exposition</span>
                <select
                  value={sets.exposureMode ?? caps.exposureMode[0]}
                  onChange={(e) => void applyConstraint({ exposureMode: e.target.value }, 'Exposition')}
                  className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
                >
                  {caps.exposureMode.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {caps.exposureCompensation && (
              <label className="space-y-1 text-xs text-zinc-300">
                <div className="flex justify-between">
                  <span>Compensation d’exposition</span>
                  <span className="font-mono">
                    {(sets.exposureCompensation ?? 0).toFixed(2)} EV
                  </span>
                </div>
                <input
                  type="range"
                  min={caps.exposureCompensation.min}
                  max={caps.exposureCompensation.max}
                  step={caps.exposureCompensation.step || 0.1}
                  value={sets.exposureCompensation ?? 0}
                  onChange={(e) =>
                    void applyConstraint({ exposureCompensation: Number(e.target.value) }, 'Compensation EV')
                  }
                  className="w-full accent-violet-500"
                />
              </label>
            )}

            {caps.whiteBalanceMode && caps.whiteBalanceMode.length > 0 && (
              <label className="space-y-1 text-xs text-zinc-300">
                <span>Balance des blancs</span>
                <select
                  value={sets.whiteBalanceMode ?? caps.whiteBalanceMode[0]}
                  onChange={(e) =>
                    void applyConstraint({ whiteBalanceMode: e.target.value }, 'Balance des blancs')
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
                >
                  {caps.whiteBalanceMode.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {caps.colorTemperature && (
              <label className="space-y-1 text-xs text-zinc-300">
                <div className="flex justify-between">
                  <span>Température couleur</span>
                  <span className="font-mono">{Math.round(sets.colorTemperature ?? caps.colorTemperature.min)} K</span>
                </div>
                <input
                  type="range"
                  min={caps.colorTemperature.min}
                  max={caps.colorTemperature.max}
                  step={caps.colorTemperature.step || 50}
                  value={sets.colorTemperature ?? caps.colorTemperature.min}
                  onChange={(e) =>
                    void applyConstraint(
                      { colorTemperature: Number(e.target.value), whiteBalanceMode: 'manual' },
                      'Température K'
                    )
                  }
                  className="w-full accent-violet-500"
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* Profils de caméra sauvegardés */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Profils de caméra sauvegardés ({saved.profiles.length})
        </h4>
        {saved.profiles.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {saved.profiles.map((p) => (
              <div key={p.id} className="inline-flex items-center rounded-lg border border-white/10 bg-white/5 text-xs">
                <button
                  type="button"
                  disabled={!hw.available}
                  onClick={() => void applyProfile(p)}
                  className="px-3 py-1.5 font-medium text-white hover:text-violet-300 disabled:opacity-45"
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    api.saveConfig({ profiles: saved.profiles.filter((x) => x.id !== p.id) });
                    refresh();
                  }}
                  className="px-2 py-1.5 text-zinc-400 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            placeholder="Nom du profil caméra (ex. Studio Jour 5600K)..."
            className="flex-1 rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            disabled={!hw.available || !profileName.trim()}
            onClick={handleSaveProfile}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-40"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Sauvegarder profil
          </button>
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

export const CameraControlProPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.camera-control',
    name: 'Camera Control Pro',
    description:
      'Contrôle avancé des capteurs caméra (zoom, mise au point, exposition, balance des blancs, torche), sélection caméras avant/arrière/USB et profils sauvegardés.',
    author: 'Studio Mobile Core',
    version: '1.0.0',
    minAppVersion: '2.1.0',
    category: 'camera',
    permissions: ['camera:control', 'sources:read', 'sources:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/CameraControlPro/index.tsx',
    files: ['src/plugins/CameraControlPro/index.tsx'],
    pricing: 'free',
    tags: ['camera', 'zoom', 'focus', 'exposition', 'balance des blancs', 'profils'],
    builtin: true,
    screenshots: [
      { title: 'Optique & Capteur', caption: 'Lecture réelle des capacités WebRTC du capteur actif', accent: '#10b981' },
      { title: 'Profils caméra', caption: 'Mémorisation locale et rappel rapide en production', accent: '#7c3aed' },
    ],
    commands: [
      {
        id: 'toggle-torch',
        label: 'Basculer la torche caméra',
        description: 'Active ou coupe le flash/torche sur la caméra active si supporté.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'toggle-torch',
        label: 'Basculer la torche caméra',
        description: 'Active ou coupe le flash/torche sur la caméra active si supporté.',
      },
      () => {
        void api.applyCameraConstraintsSafe({ torch: true });
        return { ok: true, message: 'Commande torche envoyée au capteur actif.' };
      }
    );
  },
  PanelComponent: CameraControlProPanel,
};
