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
    { id: 'studio', label: 'Régie', icon: Home },
    { id: 'mixer', label: 'Audio', icon: SlidersHorizontal },
    { id: 'stream', label: 'Direct', icon: Radio, live: isStreaming },
    { id: 'recordings', label: 'Fichiers', icon: Film, badge: recordingsCount },
    { id: 'android', label: 'Android', icon: Code2 },
  ];

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed bottom-0 left-0 right-0 z-30 grid h-14 grid-cols-5 border-t border-[#252b38] bg-[#0a0c10]/95 backdrop-blur-md md:hidden"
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
              active ? 'text-[#fbbf24]' : 'text-[#8e98aa]'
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
