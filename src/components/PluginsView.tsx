import React, { useMemo, useRef, useState } from 'react';
import {
  Puzzle,
  Store,
  Upload,
  Code2,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Power,
  Trash2,
  Download,
  ShieldCheck,
  Terminal,
  ArrowLeft,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
  Layers,
  Shield,
  Info,
} from 'lucide-react';
import type { PluginManager, UpdateCheckResult } from '../core/PluginManager';
import type {
  PluginCategory,
  PluginHostBridge,
  PluginPermission,
  PluginRecord,
} from '../core/types';
import type { ExternalPluginInspection } from '../core/PluginLoader';
import { PERMISSION_LABELS } from '../core/PluginSecurity';
import { SAMPLE_PLUGIN_MANIFEST_JSON } from '../core/PluginAPI';
import { createSource } from '../types/scenes';
import { getVideoFilters } from '../types/videoFilters';
import type { TransitionType } from '../types/transitions';

type SubTab = 'installed' | 'store' | 'import' | 'api';

const CATEGORY_LABELS: Record<PluginCategory | 'all', string> = {
  all: 'Toutes',
  audio: 'Audio',
  transitions: 'Transitions',
  graphics: 'Graphiques',
  multicam: 'Multicaméra',
  replay: 'Replay',
  video_filters: 'Filtres & Chroma',
  streaming: 'Streaming',
  camera: 'Caméra',
  recording: 'Enregistrement',
  subtitles: 'Sous-titres',
  network: 'Réseau / NDI',
  deck: 'Stream Deck',
  utility: 'Utilitaires',
};

const CATEGORY_ACCENT: Record<PluginCategory, string> = {
  audio: 'from-violet-600/30 to-sky-600/15',
  transitions: 'from-fuchsia-600/30 to-pink-600/15',
  graphics: 'from-indigo-600/30 to-violet-600/15',
  multicam: 'from-emerald-600/30 to-teal-600/15',
  replay: 'from-amber-600/30 to-orange-600/15',
  video_filters: 'from-cyan-600/30 to-blue-600/15',
  streaming: 'from-purple-600/30 to-red-600/15',
  camera: 'from-emerald-600/30 to-cyan-600/15',
  recording: 'from-rose-600/30 to-red-600/15',
  subtitles: 'from-sky-600/30 to-violet-600/15',
  network: 'from-blue-600/30 to-teal-600/15',
  deck: 'from-pink-600/30 to-violet-600/15',
  utility: 'from-zinc-600/30 to-slate-600/15',
};

class PluginPanelErrorBoundary extends React.Component<
  { pluginName: string; onCriticalError: (msg: string) => void; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { pluginName: string; onCriticalError: (msg: string) => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Erreur inattendue dans le panneau du plugin.' };
  }

  componentDidCatch(error: Error) {
    this.props.onCriticalError(error?.message || 'Erreur d’exécution du plugin');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
          Le plugin <strong>{this.props.pluginName}</strong> a été isolé suite à une erreur :{' '}
          <span className="font-mono">{this.state.message}</span>
        </div>
      );
    }
    return this.props.children;
  }
}

interface PluginsViewProps {
  manager: PluginManager;
  host: PluginHostBridge;
  revision: number;
  requestedPluginId?: string | null;
  onClearRequestedPlugin?: () => void;
  onBackToStudio: () => void;
}

export const PluginsView: React.FC<PluginsViewProps> = ({
  manager,
  host,
  revision,
  requestedPluginId,
  onClearRequestedPlugin,
  onBackToStudio,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('installed');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<PluginCategory | 'all'>('all');
  const [openPluginId, setOpenPluginId] = useState<string | null>(null);
  const [inspectRecordId, setInspectRecordId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [updateCheck, setUpdateCheck] = useState<UpdateCheckResult | null>(() =>
    manager.getLastUpdateCheck()
  );

  React.useEffect(() => {
    if (!requestedPluginId) return;
    const rec = manager.getRecord(requestedPluginId);
    if (rec?.installed && rec.enabled) {
      setSubTab('installed');
      setOpenPluginId(requestedPluginId);
    } else if (rec && !rec.installed) {
      setSubTab('store');
      setSearch(rec.manifest.name);
    }
    onClearRequestedPlugin?.();
  }, [requestedPluginId, manager, onClearRequestedPlugin]);

  // External import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inspection, setInspection] = useState<ExternalPluginInspection | null>(null);
  const [approvedPerms, setApprovedPerms] = useState<PluginPermission[]>([]);
  const [importing, setImporting] = useState(false);
  const [copiedApi, setCopiedApi] = useState(false);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  };

  // Recompute reactively when manager emits revision updates
  const allRecords = useMemo(
    () => manager.getAllRecords({ search, category }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [manager, search, category, revision]
  );

  const installedRecords = useMemo(
    () => allRecords.filter((r) => r.installed),
    [allRecords]
  );

  const activeCommands = useMemo(
    () => manager.getCommands(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [manager, revision]
  );

  const notices = useMemo(
    () => manager.getNotices(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [manager, revision]
  );

  const installedCount = manager.getInstalledCount();
  const activeCount = manager.getActiveCount();

  const openRecord: PluginRecord | null = useMemo(
    () => (openPluginId ? manager.getRecord(openPluginId) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [manager, openPluginId, revision]
  );

  const handleInstall = (id: string) => {
    const res = manager.install(id);
    showToast(res.ok, res.ok ? 'Plugin installé et activé.' : res.error ?? 'Échec installation.');
  };

  const handleUninstall = (id: string) => {
    const res = manager.uninstall(id);
    if (res.ok && openPluginId === id) setOpenPluginId(null);
    showToast(res.ok, res.ok ? 'Plugin désinstallé.' : res.error ?? 'Échec désinstallation.');
  };

  const handleToggleEnabled = (rec: PluginRecord) => {
    const res = manager.setEnabled(rec.manifest.id, !rec.enabled);
    if (!res.ok) {
      showToast(false, res.error ?? 'Impossible de modifier le statut.');
      return;
    }
    if (rec.enabled && openPluginId === rec.manifest.id) {
      setOpenPluginId(null);
    }
    showToast(
      true,
      rec.enabled ? `${rec.manifest.name} désactivé.` : `${rec.manifest.name} activé.`
    );
  };

  const handleUpdate = (id: string) => {
    const res = manager.updatePlugin(id);
    showToast(res.ok, res.ok ? 'Plugin mis à jour.' : res.error ?? 'Déjà à jour.');
  };

  const handleCheckUpdates = () => {
    const res = manager.checkForUpdates();
    setUpdateCheck(res);
    showToast(
      true,
      res.updatesAvailable.length > 0
        ? `${res.updatesAvailable.length} mise(s) à jour disponible(s).`
        : 'Tous vos plugins sont à jour.'
    );
  };

  const handleInspectFile = async (file: File) => {
    setImporting(true);
    try {
      const result = await manager.loader.inspectFile(file);
      setInspection(result);
      setApprovedPerms(result.report.grantedPermissions);
      if (!result.report.valid) {
        showToast(false, result.report.errors[0] ?? 'Fichier de plugin refusé.');
      } else {
        showToast(true, `Analyse terminée : « ${result.manifest?.name} » prêt à être installé.`);
      }
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmExternalInstall = () => {
    if (!inspection) return;
    const res = manager.installExternal(inspection, approvedPerms);
    if (!res.ok) {
      showToast(false, res.error ?? 'Échec de l’import.');
      return;
    }
    showToast(true, `Plugin externe « ${inspection.manifest?.name} » installé (isolé).`);
    setOpenPluginId(inspection.manifest?.id ?? null);
    setInspection(null);
    setApprovedPerms([]);
    setSubTab('installed');
  };

  const handleDownloadSampleZip = async () => {
    try {
      const blob = await manager.loader.buildSamplePluginZip(SAMPLE_PLUGIN_MANIFEST_JSON);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'studio-mobile-plugin-exemple.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(true, 'Archive exemple .zip téléchargée.');
    } catch {
      showToast(false, 'Impossible de générer le ZIP d’exemple.');
    }
  };

  const handleApplyDeclarativePreset = (
    pluginId: string,
    preset: NonNullable<PluginRecord['manifest']['declarativePresets']>[number]
  ) => {
    const api = manager.getApi(pluginId);
    if (!api) {
      showToast(false, 'Activez le plugin avant d’appliquer ses préréglages.');
      return;
    }

    if (preset.kind === 'filter') {
      const base = getVideoFilters(host.getSelectedSource()?.videoFilters);
      const contrast = typeof preset.payload.contrast === 'number' ? preset.payload.contrast : base.colorCorrection.contrast;
      const saturation =
        typeof preset.payload.saturation === 'number'
          ? preset.payload.saturation
          : base.colorCorrection.saturation;
      const sharpen = typeof preset.payload.sharpen === 'number' ? preset.payload.sharpen : 0;
      const res = api.updateFiltersSafe({
        colorCorrection: { ...base.colorCorrection, enabled: true, contrast, saturation },
        ...(sharpen > 0 ? { sharpen: { enabled: true, strength: Math.min(2, sharpen) } } : {}),
      });
      showToast(res.ok, res.ok ? `Préréglage « ${preset.label} » appliqué.` : res.error ?? 'Refusé.');
      return;
    }

    if (preset.kind === 'transition') {
      const rawType = String(preset.payload.type ?? 'fade');
      const allowedTypes: TransitionType[] = [
        'cut',
        'fade',
        'dissolve',
        'dip_color',
        'slide',
        'push',
        'wipe',
        'zoom',
        'luma_wipe',
        'stinger',
      ];
      const tType: TransitionType = allowedTypes.includes(rawType as TransitionType)
        ? (rawType as TransitionType)
        : 'fade';
      const durationMs =
        typeof preset.payload.durationMs === 'number'
          ? Math.max(100, Math.min(3000, preset.payload.durationMs))
          : 450;
      const res = api.updateTransitionSafe({ type: tType, durationMs });
      showToast(
        res.ok,
        res.ok ? `Transition « ${preset.label} » configurée.` : res.error ?? 'Refusé.'
      );
      return;
    }

    if (preset.kind === 'graphics_text') {
      const text = typeof preset.payload.text === 'string' ? preset.payload.text : preset.label;
      const color =
        typeof preset.payload.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(preset.payload.color)
          ? preset.payload.color
          : '#7c3aed';
      const src = createSource('browser', {
        name: `Plugin · ${preset.label}`,
        browserMode: 'html_card',
        browserTitle: text,
        browserSubtitle: 'Préréglage importé',
        bgColor: color,
        textColor: '#ffffff',
        transform: {
          x: 0.5,
          y: 0.84,
          width: 0.62,
          height: 0.14,
          rotation: 0,
          cropTop: 0,
          cropRight: 0,
          cropBottom: 0,
          cropLeft: 0,
          opacity: 0.96,
        },
      });
      const res = api.addGraphicsSourceSafe(src);
      showToast(
        res.ok,
        res.ok ? `Bandeau « ${preset.label} » inséré dans la scène active.` : res.error ?? 'Refusé.'
      );
      return;
    }

    if (preset.kind === 'audio') {
      const gain =
        typeof preset.payload.gain === 'number'
          ? Math.max(0, Math.min(2, preset.payload.gain))
          : undefined;
      if (gain !== undefined) {
        const res = api.setMasterVolumeSafe(gain);
        showToast(res.ok, res.ok ? `Volume master ajusté (${Math.round(gain * 100)} %).` : res.error ?? 'Refusé.');
      } else {
        showToast(true, `Préréglage audio « ${preset.label} » prêt.`);
      }
    }
  };

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_PLUGIN_MANIFEST_JSON);
      setCopiedApi(true);
      window.setTimeout(() => setCopiedApi(false), 1800);
    } catch {
      showToast(false, 'Copie impossible dans ce navigateur.');
    }
  };

  const renderOpenPluginPanel = (rec: PluginRecord) => {
    const builtinMod = manager.registry.getBuiltinModule(rec.manifest.id);
    const api = manager.getApi(rec.manifest.id);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151520] p-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setOpenPluginId(null)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
              title="Retour à la liste"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-bold text-white">{rec.manifest.name}</h3>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  v{rec.installedVersion ?? rec.manifest.version}
                </span>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                  {rec.source === 'builtin' ? 'Officiel intégré' : 'Externe isolé'}
                </span>
              </div>
              <p className="truncate text-xs text-zinc-400">{rec.manifest.description}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleToggleEnabled(rec)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
          >
            <Power className="h-3.5 w-3.5 text-emerald-400" />
            Désactiver
          </button>
        </div>

        {rec.isolatedScripts.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <strong>Isolation de sécurité active :</strong> les fichiers exécutables suivants ont été
              ignorés et ne sont jamais lancés :{' '}
              <span className="font-mono">{rec.isolatedScripts.join(', ')}</span>.
            </div>
          </div>
        )}

        {builtinMod?.PanelComponent && api ? (
          <div className="rounded-xl border border-white/10 bg-[#151520] p-4">
            <PluginPanelErrorBoundary
              pluginName={rec.manifest.name}
              onCriticalError={(msg) => {
                api.reportCriticalError(msg);
                setOpenPluginId(null);
                showToast(false, `Plugin ${rec.manifest.name} désactivé après erreur critique.`);
              }}
            >
              <builtinMod.PanelComponent api={api} host={host} manifest={rec.manifest} />
            </PluginPanelErrorBoundary>
          </div>
        ) : rec.manifest.declarativePresets && rec.manifest.declarativePresets.length > 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#151520] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <h4 className="text-sm font-semibold text-white">Préréglages déclaratifs importés</h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {rec.manifest.declarativePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyDeclarativePreset(rec.manifest.id, preset)}
                  className="rounded-xl border border-white/10 bg-[#101018] p-3 text-left hover:border-violet-500/60 hover:bg-violet-500/10 transition"
                >
                  <div className="text-xs font-semibold text-white">{preset.label}</div>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wider text-violet-300">
                    {preset.kind}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#151520] p-4 text-xs text-zinc-400">
            Ce plugin déclaratif ne contient aucun panneau ni préréglage interactif.
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-[#0c0c12] text-zinc-100">
      <div className="mx-auto w-full max-w-6xl space-y-4 p-3 sm:p-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#151520] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600/20 border border-violet-500/30 text-violet-300">
              <Puzzle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Plugins & Extensions
              </h2>
              <p className="text-xs text-zinc-400">
                {installedCount} installé{installedCount > 1 ? 's' : ''} · {activeCount} actif
                {activeCount > 1 ? 's' : ''} · API v{manager.getApiVersion()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCheckUpdates}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Vérifier les mises à jour
            </button>
            <button
              type="button"
              onClick={onBackToStudio}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Studio
            </button>
          </div>
        </div>

        {toast && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              toast.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/30 bg-red-500/10 text-red-200'
            }`}
          >
            {toast.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#151520] p-1.5">
          {(
            [
              { id: 'installed', label: `Installés (${installedCount})`, icon: Layers },
              { id: 'store', label: 'Boutique', icon: Store },
              { id: 'import', label: 'Importer (.zip / .json)', icon: Upload },
              { id: 'api', label: 'API Développeurs', icon: Code2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id);
                  if (tab.id !== 'installed') setOpenPluginId(null);
                }}
                className={`inline-flex flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Plugin Panel View */}
        {subTab === 'installed' && openRecord && openRecord.enabled ? (
          renderOpenPluginPanel(openRecord)
        ) : null}

        {/* Search & Category Filter for Installed / Store */}
        {(subTab === 'installed' && !openRecord) || subTab === 'store' ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un plugin (ex. Audio, Replay, Filtres, RTMP)..."
                  className="w-full rounded-xl border border-white/10 bg-[#151520] pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PluginCategory | 'all')}
                className="rounded-xl border border-white/10 bg-[#151520] px-3 py-2 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            {updateCheck && (
              <div className="text-[11px] text-zinc-400">
                Dernière vérification :{' '}
                {new Date(updateCheck.checkedAtMs).toLocaleTimeString('fr-FR')} —{' '}
                {updateCheck.updatesAvailable.length > 0
                  ? `${updateCheck.updatesAvailable.length} mise(s) à jour disponible(s)`
                  : 'aucune mise à jour en attente.'}
              </div>
            )}
          </div>
        ) : null}

        {/* TAB: INSTALLED */}
        {subTab === 'installed' && !openRecord && (
          <div className="space-y-4">
            {installedRecords.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-[#151520] p-8 text-center space-y-2">
                <Puzzle className="mx-auto h-8 w-8 text-zinc-500" />
                <p className="text-sm font-medium text-zinc-200">Aucun plugin installé trouvé</p>
                <p className="text-xs text-zinc-400">
                  Parcourez la Boutique ou importez un package externe (.zip / .json).
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {installedRecords.map((rec) => (
                  <div
                    key={rec.manifest.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition ${
                      rec.lastError
                        ? 'border-red-500/40 bg-red-500/[0.06]'
                        : rec.enabled
                        ? 'border-white/10 bg-[#151520]'
                        : 'border-white/5 bg-[#12121a] opacity-80'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-sm font-bold text-white">
                              {rec.manifest.name}
                            </h3>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                              v{rec.installedVersion ?? rec.manifest.version}
                            </span>
                            <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-400">
                              {CATEGORY_LABELS[rec.manifest.category]}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            Par {rec.manifest.author} ·{' '}
                            {rec.source === 'builtin' ? 'Module officiel' : 'Externe isolé'}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            rec.lastError
                              ? 'bg-red-500/20 text-red-200'
                              : !rec.compatible
                              ? 'bg-amber-500/20 text-amber-200'
                              : rec.enabled
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-zinc-700/50 text-zinc-300'
                          }`}
                        >
                          {rec.lastError
                            ? 'Erreur'
                            : !rec.compatible
                            ? 'Incompatible'
                            : rec.enabled
                            ? 'Actif'
                            : 'Désactivé'}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-zinc-300">
                        {rec.manifest.description}
                      </p>

                      {rec.lastError && (
                        <div className="flex items-start gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-[11px] text-red-200">
                          <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{rec.lastError}</span>
                        </div>
                      )}

                      {rec.isolatedScripts.length > 0 && (
                        <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>
                            {rec.isolatedScripts.length} script(s) isolé(s), non exécuté(s).
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1">
                        {rec.grantedPermissions.slice(0, 4).map((p) => (
                          <span
                            key={p}
                            className="rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                          >
                            {p}
                          </span>
                        ))}
                        {rec.grantedPermissions.length > 4 && (
                          <span className="text-[10px] text-zinc-500">
                            +{rec.grantedPermissions.length - 4}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        {rec.enabled && !rec.lastError && (
                          <button
                            type="button"
                            onClick={() => setOpenPluginId(rec.manifest.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 transition"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Ouvrir
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleEnabled(rec)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 transition"
                        >
                          <Power className="h-3.5 w-3.5" />
                          {rec.enabled ? 'Désactiver' : 'Activer'}
                        </button>
                        {rec.availableUpdate && (
                          <button
                            type="button"
                            onClick={() => handleUpdate(rec.manifest.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30"
                          >
                            <Download className="h-3.5 w-3.5" />
                            MAJ v{rec.availableUpdate}
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectRecordId((cur) =>
                              cur === rec.manifest.id ? null : rec.manifest.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/5"
                          title="Détails et permissions"
                        >
                          <Shield className="h-3.5 w-3.5 text-violet-400" />
                          Permissions
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUninstall(rec.manifest.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-red-500/40 hover:text-red-300 transition"
                          title="Désinstaller"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Désinstaller
                        </button>
                      </div>
                    </div>

                    {inspectRecordId === rec.manifest.id && (
                      <div className="mt-1 space-y-2 rounded-xl border border-white/10 bg-[#101018] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-semibold text-white">
                            <Info className="h-3.5 w-3.5 text-violet-400" />
                            Informations & Permissions
                          </span>
                          <span className="font-mono text-[10px] text-zinc-400">
                            {rec.manifest.id}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400 space-y-0.5">
                          <div>Entrée : <code className="text-zinc-200">{rec.manifest.entry}</code></div>
                          <div>Compatibilité : ≥ v{rec.manifest.minAppVersion}</div>
                          {rec.manifest.files && rec.manifest.files.length > 0 && (
                            <div>Fichiers : <span className="font-mono">{rec.manifest.files.join(', ')}</span></div>
                          )}
                        </div>
                        {rec.manifest.permissions.length > 0 && (
                          <div className="space-y-1 pt-1 border-t border-white/10">
                            <div className="text-[11px] font-medium text-zinc-300">
                              Autorisations accordées :
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {rec.manifest.permissions.map((perm) => {
                                const granted = rec.grantedPermissions.includes(perm);
                                return (
                                  <label
                                    key={perm}
                                    className="flex items-start gap-2 rounded-md border border-white/10 bg-[#0b0b12] p-1.5 text-[11px] cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={granted}
                                      onChange={(e) => {
                                        const nextPerms = e.target.checked
                                          ? [...rec.grantedPermissions, perm]
                                          : rec.grantedPermissions.filter((p) => p !== perm);
                                        const r = manager.updatePermissions(rec.manifest.id, nextPerms);
                                        showToast(
                                          r.ok,
                                          r.ok
                                            ? `Permission "${perm}" ${e.target.checked ? 'accordée' : 'retirée'}.`
                                            : r.error ?? 'Erreur.'
                                        );
                                      }}
                                      className="mt-0.5 h-3.5 w-3.5 accent-violet-500"
                                    />
                                    <span>
                                      <span className="block font-mono text-violet-300">{perm}</span>
                                      <span className="text-zinc-400">{PERMISSION_LABELS[perm]}</span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Quick Commands Registered by Active Plugins */}
            {activeCommands.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#151520] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-violet-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Commandes rapides des plugins actifs ({activeCommands.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {activeCommands.map((cmd) => (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => {
                        const res = cmd.run();
                        showToast(res.ok, res.message);
                      }}
                      className="rounded-xl border border-white/10 bg-[#101018] p-2.5 text-left hover:border-violet-500/60 hover:bg-violet-500/10 transition"
                    >
                      <div className="text-xs font-semibold text-white">{cmd.label}</div>
                      <div className="mt-0.5 text-[11px] text-zinc-400 line-clamp-2">
                        {cmd.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Plugin notices */}
            {notices.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#151520] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-zinc-200">Journal des plugins</h4>
                  <button
                    type="button"
                    onClick={() => manager.clearNotices()}
                    className="text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    Effacer
                  </button>
                </div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {notices.map((n) => (
                    <div key={n.id} className="text-[11px] text-zinc-400">
                      <span className="font-mono text-violet-300">[{n.pluginId}]</span> {n.message}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: STORE */}
        {subTab === 'store' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {allRecords.map((rec) => {
                const gradient = CATEGORY_ACCENT[rec.manifest.category];
                return (
                  <div
                    key={rec.manifest.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#151520]"
                  >
                    {/* Preview / Screenshot cards */}
                    <div className={`bg-gradient-to-br ${gradient} p-4 border-b border-white/10 space-y-2`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-black/35 px-2 py-0.5 text-[10px] font-medium text-white">
                          {CATEGORY_LABELS[rec.manifest.category]}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            rec.manifest.pricing === 'pro'
                              ? 'bg-amber-500/30 text-amber-100'
                              : 'bg-emerald-500/25 text-emerald-100'
                          }`}
                        >
                          {rec.manifest.pricing === 'pro'
                            ? rec.manifest.priceLabel ?? 'Pro (bientôt)'
                            : 'Gratuit'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white">{rec.manifest.name}</h3>
                      {rec.manifest.screenshots && rec.manifest.screenshots.length > 0 && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          {rec.manifest.screenshots.slice(0, 2).map((shot) => (
                            <div
                              key={shot.title}
                              className="rounded-lg border border-white/10 bg-black/35 p-2"
                            >
                              <div
                                className="h-1 w-8 rounded-full mb-1.5"
                                style={{ backgroundColor: shot.accent }}
                              />
                              <div className="text-[10px] font-semibold text-white truncate">
                                {shot.title}
                              </div>
                              <div className="text-[9px] text-zinc-300 line-clamp-2">
                                {shot.caption}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div className="space-y-2">
                        <p className="text-xs leading-relaxed text-zinc-300">
                          {rec.manifest.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                          <span className="font-mono text-zinc-300">v{rec.manifest.version}</span>
                          <span>·</span>
                          <span>Compat. ≥ v{rec.manifest.minAppVersion}</span>
                          <span>·</span>
                          <span>{rec.manifest.author}</span>
                        </div>
                        {!rec.compatible && rec.compatibilityReason && (
                          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                            {rec.compatibilityReason}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                        {!rec.installed ? (
                          <button
                            type="button"
                            disabled={!rec.compatible}
                            onClick={() => handleInstall(rec.manifest.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-40 transition"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Installer
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenPluginId(rec.manifest.id);
                                setSubTab('installed');
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 transition"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Installé · Ouvrir
                            </button>
                            {rec.availableUpdate && (
                              <button
                                type="button"
                                onClick={() => handleUpdate(rec.manifest.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-500/40 px-2.5 py-2 text-xs text-amber-200"
                              >
                                Mettre à jour
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleUninstall(rec.manifest.id)}
                              className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-zinc-400 hover:border-red-500/40 hover:text-red-300"
                              title="Désinstaller"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#151520] p-3.5 text-xs text-zinc-400">
              Architecture prête pour les plugins <strong>gratuits</strong> et <strong>Pro</strong>{' '}
              (champ <code className="font-mono text-zinc-200">pricing: &quot;free&quot; | &quot;pro&quot;</code> dans le manifest). Les paiements et licences cloud ne sont pas encore activés.
            </div>
          </div>
        )}

        {/* TAB: IMPORT EXTERNAL ZIP / JSON */}
        {subTab === 'import' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#151520] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Import sécurisé de plugins externes (.zip ou .json)
                  </h3>
                  <p className="text-xs text-zinc-400 max-w-2xl">
                    Aucun code externe (.js, .mjs, .wasm, .html) n’est jamais exécuté
                    automatiquement. L’archive est inspectée (manifest, version, compatibilité,
                    chemins sûrs et permissions) puis vous validez manuellement les accès autorisés.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadSampleZip}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  Télécharger un exemple (.zip)
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,.json,application/zip,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleInspectFile(file);
                  }
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-violet-500/40 bg-violet-500/[0.06] p-8 text-center hover:border-violet-400 hover:bg-violet-500/10 transition"
              >
                <Upload className="h-7 w-7 text-violet-300" />
                <span className="text-sm font-semibold text-white">
                  {importing ? 'Inspection de sécurité en cours...' : 'Choisir un fichier .zip ou manifest .json'}
                </span>
                <span className="text-xs text-zinc-400">
                  Taille max : 5 Mo · 64 fichiers max par archive ZIP
                </span>
              </button>
            </div>

            {inspection && (
              <div className="rounded-2xl border border-white/10 bg-[#151520] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Rapport de sécurité — {inspection.fileName}
                    </h4>
                    <p className="text-xs text-zinc-400">
                      {inspection.report.valid
                        ? 'Manifest valide et compatible avec Studio Mobile.'
                        : 'Import bloqué : corrigez les erreurs ci-dessous.'}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      inspection.report.valid
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-red-500/20 text-red-200'
                    }`}
                  >
                    {inspection.report.valid ? 'Validation OK' : 'Refusé'}
                  </span>
                </div>

                {inspection.report.errors.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                    {inspection.report.errors.map((err, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{err}</span>
                      </div>
                    ))}
                  </div>
                )}

                {inspection.report.warnings.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    {inspection.report.warnings.map((w, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {inspection.manifest && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#101018] p-3.5 text-xs">
                      <div>
                        <span className="text-zinc-400">Nom :</span>{' '}
                        <strong className="text-white">{inspection.manifest.name}</strong>
                      </div>
                      <div>
                        <span className="text-zinc-400">Identifiant :</span>{' '}
                        <code className="font-mono text-violet-300">{inspection.manifest.id}</code>
                      </div>
                      <div>
                        <span className="text-zinc-400">Auteur :</span>{' '}
                        <span className="text-zinc-200">{inspection.manifest.author}</span>
                      </div>
                      <div>
                        <span className="text-zinc-400">Version :</span>{' '}
                        <span className="font-mono text-zinc-200">
                          v{inspection.manifest.version} (min v{inspection.manifest.minAppVersion})
                        </span>
                      </div>
                      <div className="sm:col-span-2 text-zinc-300">
                        {inspection.manifest.description}
                      </div>
                    </div>

                    {inspection.report.grantedPermissions.length > 0 && (
                      <div className="space-y-2">
                        <h5 className="text-xs font-semibold text-white">
                          Permissions demandées (décochez celles à refuser) :
                        </h5>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {inspection.report.grantedPermissions.map((perm) => {
                            const checked = approvedPerms.includes(perm);
                            return (
                              <label
                                key={perm}
                                className="flex items-start gap-2 rounded-lg border border-white/10 bg-[#101018] p-2.5 text-xs cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    setApprovedPerms((prev) =>
                                      e.target.checked
                                        ? [...prev, perm]
                                        : prev.filter((p) => p !== perm)
                                    );
                                  }}
                                  className="mt-0.5 h-4 w-4 accent-violet-500"
                                />
                                <span>
                                  <span className="block font-mono text-[11px] text-violet-300">
                                    {perm}
                                  </span>
                                  <span className="text-zinc-400">{PERMISSION_LABELS[perm]}</span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setInspection(null)}
                        className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs text-zinc-200 hover:bg-white/10"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmExternalInstall}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Installer avec ces permissions
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB: DEVELOPER API */}
        {subTab === 'api' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#151520] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    API Développeurs Studio Mobile v{manager.getApiVersion()}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Architecture modulaire indépendante : ajoutez de nouveaux plugins sans
                    reconstruire le cœur de Studio Mobile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopySample}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                >
                  {copiedApi ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedApi ? 'Copié' : 'Copier manifest exemple'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#101018] p-3.5 space-y-1.5">
                  <div className="font-semibold text-violet-300">Noyau modulaire (src/core/)</div>
                  <ul className="space-y-1 font-mono text-[11px] text-zinc-300">
                    <li>PluginManager.ts — cycle de vie & persistance</li>
                    <li>PluginRegistry.ts — catalogue & recherche</li>
                    <li>PluginLoader.ts — import ZIP/JSON & isolation</li>
                    <li>PluginSecurity.ts — semver, chemins & permissions</li>
                    <li>PluginAPI.ts — API sécurisée ScopedPluginAPI</li>
                  </ul>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#101018] p-3.5 space-y-1.5">
                  <div className="font-semibold text-violet-300">13 modules officiels (src/plugins/)</div>
                  <ul className="space-y-1 font-mono text-[11px] text-zinc-300">
                    <li>AudioFX/ · TransitionsFX/ · GraphicsStudio/ · MulticamPro/</li>
                    <li>ReplayStudio/ · VideoFilters/ · StreamIntegrations/ · CameraControlPro/</li>
                    <li>ChromaKeyPro/ · RecordingPro/ · SubtitlesPro/ · NetworkVideoPro/ · StreamDeckPro/</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#151520] p-5 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Permissions contrôlées
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {Object.entries(PERMISSION_LABELS).map(([perm, label]) => (
                  <div
                    key={perm}
                    className="rounded-lg border border-white/10 bg-[#101018] p-2.5 text-xs"
                  >
                    <div className="font-mono text-[11px] text-violet-300">{perm}</div>
                    <div className="text-zinc-400">{label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#151520] p-5 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Exemple de manifest.json compatible
              </h4>
              <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#0b0b12] p-4 font-mono text-[11px] text-zinc-200 leading-relaxed">
                {SAMPLE_PLUGIN_MANIFEST_JSON}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
