import { Plus } from 'lucide-react';
import type { AppTab } from '../types/world';

interface TopNavBarProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onOpenComposer: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'world', label: '3D 여행 지도' },
  { id: 'journal', label: '랭킹 · 타임라인' },
  { id: 'codex', label: '여행 스팟 도감' },
];

export function TopNavBar({ activeTab, onChangeTab, onOpenComposer }: TopNavBarProps) {
  return (
    <header className="fixed top-0 left-0 right-0 z-30 h-24 sm:h-14 px-4 md:px-7 grid grid-cols-[1fr_auto] grid-rows-[48px_48px] sm:flex items-center justify-between gap-x-3 md:gap-x-6 bg-[#0B1117]/95 border-b border-white/10">
      <button
        type="button"
        onClick={() => onChangeTab('world')}
        className="justify-self-start font-display text-base md:text-lg font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-white transition-colors"
      >
        여행샬롱
      </button>

      <nav aria-label="주 메뉴" className="col-span-2 row-start-2 flex items-center justify-between sm:justify-start gap-2 md:gap-7 overflow-x-auto overflow-y-hidden no-scrollbar py-1">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-11 sm:min-h-0 py-2 text-xs md:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-amber-400 rounded-full" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="col-start-2 row-start-1 shrink-0">
        <button
          type="button"
          onClick={onOpenComposer}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs md:text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>사진 · 공유마커</span>
        </button>
      </div>
    </header>
  );
}
