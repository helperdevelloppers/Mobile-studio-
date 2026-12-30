import { Code2, Film, Home, Radio, SlidersHorizontal } from 'lucide-react';
import type { AppTab } from '../types/studio';

interface MobileBottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  recordingsCount: number;
  isStreaming: boolean;
}

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  recordingsCount,
  isStreaming,
}: MobileBottomNavProps) {
  const items: { id: AppTab; label: string; icon: typeof Home; badge?: number; live?: boolean }[] = [
    { id: 'studio', label: 'Studio', icon: Home },
    { id: 'mixer', label: 'Audio', icon: SlidersHorizontal },
    { id: 'stream', label: 'Stream', icon: Radio, live: isStreaming },
    { id: 'recordings', label: 'Enreg.', icon: Film, badge: recordingsCount },
    { id: 'android', label: 'Android', icon: Code2 },
  ];

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed bottom-0 left-0 right-0 z-30 grid h-14 grid-cols-5 border-t border-[#232336] bg-[#11111a]/95 backdrop-blur-md md:hidden land-short:hidden"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              active ? 'text-[#a78bfa]' : 'text-[#9090a8]'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
            <span>
              {item.label}
              {item.badge && item.badge > 0 ? ` (${item.badge})` : ''}
            </span>
            {item.live && (
              <span className="absolute right-3 top-2 h-2 w-2 rounded-full bg-[#ef4444]" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
