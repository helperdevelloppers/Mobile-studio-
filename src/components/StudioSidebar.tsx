import {
  Clapperboard,
  Code2,
  Film,
  Home,
  Layers,
  Radio,
  Settings,
  SlidersHorizontal,
  Video,
} from 'lucide-react';
import type { AppTab } from '../types/studio';
import type { StudioMode } from '../types/transitions';
import type { InspectorTab } from './StudioWorkspace';

interface StudioSidebarProps {
  activeTab: AppTab;
  studioMode: StudioMode;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  isStreaming: boolean;
  recordingsCount: number;
  onSelectTab: (tab: AppTab) => void;
  onSelectMulticam: () => void;
  onOpenInspector: (tab: InspectorTab) => void;
}

export function StudioSidebar({
  activeTab,
  studioMode,
  inspectorOpen,
  inspectorTab,
  isStreaming,
  recordingsCount,
  onSelectTab,
  onSelectMulticam,
  onOpenInspector,
}: StudioSidebarProps) {
  const items: {
    id: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    dot?: 'live' | 'count';
    onClick: () => void;
  }[] = [
    {
      id: 'studio',
      label: 'Studio',
      icon: Home,
      active: activeTab === 'studio' && studioMode !== 'multiview' && !inspectorOpen,
      onClick: () => onSelectTab('studio'),
    },
    {
      id: 'scenes',
      label: 'Scènes',
      icon: Clapperboard,
      active: activeTab === 'studio' && inspectorOpen && inspectorTab === 'scenes',
      onClick: () => onOpenInspector('scenes'),
    },
    {
      id: 'sources',
      label: 'Sources',
      icon: Layers,
      active: activeTab === 'studio' && inspectorOpen && inspectorTab === 'sources',
      onClick: () => onOpenInspector('sources'),
    },
    {
      id: 'mixer',
      label: 'Audio',
      icon: SlidersHorizontal,
      active: activeTab === 'mixer',
      onClick: () => onSelectTab('mixer'),
    },
    {
      id: 'recordings',
      label: 'Enreg.',
      icon: Film,
      active: activeTab === 'recordings',
      dot: recordingsCount > 0 ? 'count' : undefined,
      onClick: () => onSelectTab('recordings'),
    },
    {
      id: 'stream',
      label: 'Stream',
      icon: Radio,
      active: activeTab === 'stream',
      dot: isStreaming ? 'live' : undefined,
      onClick: () => onSelectTab('stream'),
    },
    {
      id: 'multicam',
      label: 'Multicam',
      icon: Video,
      active: activeTab === 'studio' && studioMode === 'multiview',
      onClick: onSelectMulticam,
    },
    {
      id: 'android',
      label: 'Android',
      icon: Code2,
      active: activeTab === 'android',
      onClick: () => onSelectTab('android'),
    },
    {
      id: 'settings',
      label: 'Réglages',
      icon: Settings,
      active: activeTab === 'studio' && inspectorOpen && inspectorTab === 'base',
      onClick: () => onOpenInspector('base'),
    },
  ];

  return (
    <aside
      aria-label="Menu latéral Studio Mobile"
      className="hidden w-[78px] shrink-0 flex-col gap-1 border-r border-[#202032] bg-[#11111a] px-1.5 py-2.5 md:flex overflow-y-auto"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className={`relative flex min-h-[52px] w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-medium leading-none transition-colors ${
              item.active
                ? 'bg-[#7c3aed] text-white shadow-[0_0_16px_rgba(124,58,237,0.35)]'
                : 'text-[#a1a1b8] hover:bg-[#1a1a28] hover:text-white'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
            <span className="truncate">{item.label}</span>
            {item.dot === 'live' && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#ef4444]" />
            )}
            {item.dot === 'count' && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#a78bfa]" />
            )}
          </button>
        );
      })}
    </aside>
  );
}
