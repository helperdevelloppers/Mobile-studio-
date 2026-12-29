import {
  Code2,
  Film,
  Home,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Radio,
  SlidersHorizontal,
  Tv,
  Unlock,
} from 'lucide-react';
import type { AppTab } from '../types/studio';

interface LeftRailProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  recordingsCount: number;
  isStreaming: boolean;
  showTestCard: boolean;
  deckLocked: boolean;
  isFullscreen: boolean;
  onToggleTestCard: () => void;
  onOpenScenesDrawer: () => void;
  onToggleDeckLock: () => void;
  onToggleFullscreen: () => void;
}

export function LeftRail({
  activeTab,
  onSelectTab,
  recordingsCount,
  isStreaming,
  showTestCard,
  deckLocked,
  isFullscreen,
  onToggleTestCard,
  onOpenScenesDrawer,
  onToggleDeckLock,
  onToggleFullscreen,
}: LeftRailProps) {
  const navItems: { id: AppTab; label: string; icon: typeof Home; dot?: boolean }[] = [
    { id: 'studio', label: 'Régie', icon: Home },
    { id: 'mixer', label: 'Audio', icon: SlidersHorizontal },
    { id: 'stream', label: 'Direct', icon: Radio, dot: isStreaming },
    {
      id: 'recordings',
      label: recordingsCount > 0 ? `Fichiers (${recordingsCount})` : 'Fichiers',
      icon: Film,
    },
    { id: 'android', label: 'Android', icon: Code2 },
  ];

  return (
    <aside
      aria-label="Barre de navigation régie"
      className="hidden w-[62px] shrink-0 flex-col items-center justify-between border-r border-[#1f2531] bg-[#0a0c10] py-2.5 md:flex"
    >
      {/* Top utilities (mirrors reference tablet rail) */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            onSelectTab('studio');
            onOpenScenesDrawer();
          }}
          title="Scènes & Sources"
          aria-label="Ouvrir les scènes et sources"
          className="flex h-10 w-11 flex-col items-center justify-center rounded-lg text-[#7d889c] transition-colors hover:bg-[#171c26] hover:text-[#e8edf5]"
        >
          <Layers className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTab('studio');
            onToggleTestCard();
          }}
          title="Mire de test SMPTE"
          aria-pressed={showTestCard}
          aria-label="Basculer la mire de test"
          className={`flex h-10 w-11 flex-col items-center justify-center rounded-lg transition-colors ${
            showTestCard
              ? 'bg-[#3b82f6]/18 text-[#93c5fd] ring-1 ring-[#3b82f6]/40'
              : 'text-[#7d889c] hover:bg-[#171c26] hover:text-[#e8edf5]'
          }`}
        >
          <Tv className="h-4 w-4" />
        </button>
      </div>

      {/* Main navigation stack with amber/gold highlight on active Régie */}
      <nav className="flex flex-col items-center gap-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              className={`relative flex w-12 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[9px] font-semibold leading-none transition-colors ${
                active
                  ? 'bg-[#d97706]/18 text-[#fbbf24] ring-1 ring-[#d97706]/40'
                  : 'text-[#7d889c] hover:bg-[#171c26] hover:text-[#e8edf5]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-full truncate px-0.5">
                {item.id === 'recordings' ? 'Fichiers' : item.label}
              </span>
              {item.id === 'recordings' && recordingsCount > 0 && (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#3b82f6]" />
              )}
              {item.dot && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#ef4444]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom utilities: Lock deck & Fullscreen */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleDeckLock}
          title={deckLocked ? 'Déverrouiller la régie' : 'Verrouiller la régie'}
          aria-pressed={deckLocked}
          aria-label={deckLocked ? 'Déverrouiller la régie' : 'Verrouiller la régie'}
          className={`flex h-10 w-11 items-center justify-center rounded-lg transition-colors ${
            deckLocked
              ? 'bg-[#eab308]/18 text-[#fde047] ring-1 ring-[#eab308]/40'
              : 'text-[#7d889c] hover:bg-[#171c26] hover:text-[#e8edf5]'
          }`}
        >
          {deckLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
          aria-label={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
          className="flex h-10 w-11 items-center justify-center rounded-lg text-[#7d889c] transition-colors hover:bg-[#171c26] hover:text-[#e8edf5]"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
}
