import React from 'react';
import { FolderKanban, LayoutGrid, MessageSquare, UserRound } from 'lucide-react';

export type MainTab = 'chat' | 'projects' | 'templates' | 'profile';

interface BottomNavProps {
  activeTab: MainTab;
  onChange: (tab: MainTab) => void;
  projectsCount?: number;
}

const NAV_ITEMS: { id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'chat', label: 'الدردشة', icon: MessageSquare },
  { id: 'projects', label: 'المشاريع', icon: FolderKanban },
  { id: 'templates', label: 'القوالب', icon: LayoutGrid },
  { id: 'profile', label: 'الشخصية', icon: UserRound },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChange, projectsCount }) => {
  return (
    <nav
      aria-label="التنقل السفلي"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.08] bg-[#0B0D11]/92 backdrop-blur-xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="mx-auto grid h-16 max-w-3xl grid-cols-4 items-center px-2 sm:px-4">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-14 min-w-[44px] flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                active ? 'text-[#E89B3C]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {active && (
                <span
                  className="absolute top-0 h-[2px] w-10 rounded-b-full bg-[#E89B3C]"
                  aria-hidden="true"
                />
              )}
              <span className="relative flex items-center justify-center">
                <Icon className={`h-5 w-5 transition-transform ${active ? 'scale-105' : ''}`} />
                {id === 'projects' && typeof projectsCount === 'number' && projectsCount > 0 && !active && (
                  <span className="sr-only">{projectsCount} مشروع</span>
                )}
              </span>
              <span className={`text-[11px] leading-none ${active ? 'font-semibold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
