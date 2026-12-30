import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  ChevronDown,
  Clapperboard,
  Cloud,
  Code2,
  Film,
  Home,
  Keyboard,
  Layers,
  Menu,
  Puzzle,
  QrCode,
  Radio,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { AppTab } from '../types/studio';
import type { StudioMode } from '../types/transitions';
import type { InspectorTab } from './StudioWorkspace';

interface HeaderMenuProps {
  activeTab: AppTab;
  studioMode: StudioMode;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  isStreaming: boolean;
  recordingsCount: number;
  wifiCamerasCount?: number;
  pluginsActiveCount?: number;
  statsOpen: boolean;
  cloudSyncState?: 'local' | 'syncing' | 'synced' | 'error';
  onSelectTab: (tab: AppTab) => void;
  onSelectMulticam: () => void;
  onOpenInspector: (tab: InspectorTab) => void;
  onToggleStats: () => void;
  onOpenHotkeys: () => void;
  onOpenCloudData: () => void;
  onOpenTutorial: () => void;
}

const ACTIVE_TAB_LABELS: Record<AppTab, string> = {
  studio: 'Studio',
  multicam: 'Wi-Fi',
  mixer: 'Audio',
  stream: 'Stream',
  recordings: 'Enreg.',
  android: 'Android',
  plugins: 'Plugins',
};

export function HeaderMenu({
  activeTab,
  studioMode,
  inspectorOpen,
  inspectorTab,
  isStreaming,
  recordingsCount,
  wifiCamerasCount = 0,
  pluginsActiveCount = 0,
  statsOpen,
  cloudSyncState = 'local',
  onSelectTab,
  onSelectMulticam,
  onOpenInspector,
  onToggleStats,
  onOpenHotkeys,
  onOpenCloudData,
  onOpenTutorial,
}: HeaderMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const currentLabel =
    activeTab === 'studio' && studioMode === 'multiview'
      ? 'Multicam'
      : activeTab === 'studio' && inspectorOpen
        ? inspectorTab === 'scenes'
          ? 'Scènes'
          : inspectorTab === 'sources'
            ? 'Sources'
            : inspectorTab === 'regie'
              ? 'Régie'
              : 'Réglages'
        : ACTIVE_TAB_LABELS[activeTab];

  const runAction = (action: () => void) => {
    action();
    setOpen(false);
  };

  const navItems: {
    id: string;
    label: string;
    description: string;
    icon: typeof Home;
    active: boolean;
    badge?: string;
    live?: boolean;
    onClick: () => void;
  }[] = [
    {
      id: 'studio',
      label: 'Studio',
      description: 'Régie Preview / Program',
      icon: Home,
      active: activeTab === 'studio' && studioMode !== 'multiview' && !inspectorOpen,
      onClick: () => onSelectTab('studio'),
    },
    {
      id: 'multicam',
      label: 'Multicam',
      description: 'Mosaïque toutes scènes',
      icon: Video,
      active: activeTab === 'studio' && studioMode === 'multiview',
      onClick: onSelectMulticam,
    },
    {
      id: 'multicam-wifi',
      label: 'Caméras Wi-Fi (QR)',
      description: 'Appairer des téléphones WebRTC',
      icon: QrCode,
      active: activeTab === 'multicam',
      badge: wifiCamerasCount > 0 ? String(wifiCamerasCount) : undefined,
      onClick: () => onSelectTab('multicam'),
    },
    {
      id: 'mixer',
      label: 'Mixeur Audio',
      description: 'Pistes, vumètres et 8 filtres DSP',
      icon: SlidersHorizontal,
      active: activeTab === 'mixer',
      onClick: () => onSelectTab('mixer'),
    },
    {
      id: 'stream',
      label: 'Streaming',
      description: 'RTMP (YouTube, Twitch) & WHIP',
      icon: Radio,
      active: activeTab === 'stream',
      live: isStreaming,
      onClick: () => onSelectTab('stream'),
    },
    {
      id: 'recordings',
      label: 'Enregistrements',
      description: 'Vidéos et captures PNG',
      icon: Film,
      active: activeTab === 'recordings',
      badge: recordingsCount > 0 ? String(recordingsCount) : undefined,
      onClick: () => onSelectTab('recordings'),
    },
    {
      id: 'plugins',
      label: 'Plugins & Extensions',
      description: 'Gestionnaire, boutique, import ZIP et API',
      icon: Puzzle,
      active: activeTab === 'plugins',
      badge: pluginsActiveCount > 0 ? String(pluginsActiveCount) : undefined,
      onClick: () => onSelectTab('plugins'),
    },
    {
      id: 'android',
      label: 'Projet Android',
      description: 'Export Kotlin / Jetpack Compose',
      icon: Code2,
      active: activeTab === 'android',
      onClick: () => onSelectTab('android'),
    },
  ];

  const drawerItems: {
    id: InspectorTab;
    label: string;
    icon: typeof Layers;
    active: boolean;
  }[] = [
    {
      id: 'scenes',
      label: 'Scènes & collections',
      icon: Clapperboard,
      active: activeTab === 'studio' && inspectorOpen && inspectorTab === 'scenes',
    },
    {
      id: 'sources',
      label: 'Sources & filtres vidéo',
      icon: Layers,
      active: activeTab === 'studio' && inspectorOpen && inspectorTab === 'sources',
    },
    {
      id: 'regie',
      label: 'Régie & transitions',
      icon: Sparkles,
      active: activeTab === 'studio' && inspectorOpen && inspectorTab === 'regie',
    },
    {
      id: 'base',
      label: 'Réglages vidéo / encodeur',
      icon: Settings,
      active: activeTab === 'studio' && inspectorOpen && inspectorTab === 'base',
    },
  ];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Ouvrir le menu de navigation"
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors sm:px-3 land-short:h-7 land-short:px-2 ${
          open
            ? 'border-[#7c3aed] bg-[#7c3aed] text-white shadow-[0_0_16px_rgba(124,58,237,0.35)]'
            : 'border-[#2b2b42] bg-[#181826] text-[#f4f4f8] hover:border-[#7c3aed]/70 hover:bg-[#222235]'
        }`}
      >
        {open ? <X className="h-4 w-4 shrink-0" /> : <Menu className="h-4 w-4 shrink-0" />}
        <span className="hidden sm:inline">{currentLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
        {isStreaming && !open && (
          <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-[calc(100%+8px)] z-50 max-h-[calc(100dvh-56px)] w-[268px] overflow-y-auto rounded-xl border border-[#2c2c44] bg-[#141420] shadow-2xl land-short:top-[calc(100%+4px)] land-short:max-h-[calc(100dvh-48px)]"
        >
          <div className="p-1.5">
            <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8e8ea8]">
              Vues
            </p>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => runAction(item.onClick)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    item.active
                      ? 'bg-[#7c3aed] text-white'
                      : 'text-[#e2e2f0] hover:bg-[#202032]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{item.label}</span>
                    <span
                      className={`block truncate text-[10px] ${
                        item.active ? 'text-white/80' : 'text-[#8e8ea8]'
                      }`}
                    >
                      {item.description}
                    </span>
                  </div>
                  {item.live && (
                    <span className="rounded-full bg-[#ef4444] px-1.5 py-0.5 text-[9px] font-bold text-white">
                      LIVE
                    </span>
                  )}
                  {item.badge && !item.live && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        item.active ? 'bg-white/20 text-white' : 'bg-[#25253a] text-[#c4b5fd]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#242438] p-1.5">
            <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8e8ea8]">
              Inspecteur Studio
            </p>
            {drawerItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => runAction(() => onOpenInspector(item.id))}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    item.active
                      ? 'bg-[#7c3aed]/25 text-[#ddd6fe] ring-1 ring-[#7c3aed]/50'
                      : 'text-[#c7c7dd] hover:bg-[#202032] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#242438] p-1.5">
            <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8e8ea8]">
              Outils OBS
            </p>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onToggleStats)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                statsOpen
                  ? 'bg-[#7c3aed]/25 text-[#ddd6fe] ring-1 ring-[#7c3aed]/50'
                  : 'text-[#c7c7dd] hover:bg-[#202032] hover:text-white'
              }`}
            >
              <Activity className="h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
              <span className="flex-1 truncate">Statistiques en direct</span>
              {statsOpen && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
              )}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onOpenHotkeys)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#c7c7dd] transition-colors hover:bg-[#202032] hover:text-white"
            >
              <Keyboard className="h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
              <span className="truncate">Raccourcis clavier</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onOpenCloudData)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#c7c7dd] transition-colors hover:bg-[#202032] hover:text-white"
            >
              <Cloud className="h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
              <span className="flex-1 truncate">Données & Cloud</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  cloudSyncState === 'synced'
                    ? 'bg-[#4ade80]'
                    : cloudSyncState === 'syncing'
                      ? 'animate-pulse bg-[#c084fc]'
                      : cloudSyncState === 'error'
                        ? 'bg-[#f87171]'
                        : 'bg-[#5b5b75]'
                }`}
              />
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onOpenTutorial)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#c7c7dd] transition-colors hover:bg-[#202032] hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
              <span className="truncate">Tutoriel de démarrage</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
