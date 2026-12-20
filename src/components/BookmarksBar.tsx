import { Bookmark, Clock, Settings } from 'lucide-react';
import type { BookmarkItem } from '../types';
import { TabFavicon } from './TabFavicon';

interface BookmarksBarProps {
  bookmarks: BookmarkItem[];
  onNavigate: (url: string, newTab?: boolean) => void;
}

export function BookmarksBar({ bookmarks, onNavigate }: BookmarksBarProps) {
  return (
    <div className="flex items-center h-8 px-3 gap-1 bg-white dark:bg-[#161B22] border-b border-[#E3E6EC] dark:border-[#242B35] overflow-x-auto no-scrollbar">
      {bookmarks.slice(0, 12).map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={(event) => onNavigate(item.url, event.metaKey || event.ctrlKey)}
          onAuxClick={(event) => {
            if (event.button === 1) {
              event.preventDefault();
              onNavigate(item.url, true);
            }
          }}
          title={`${item.title} — ${item.url}`}
          className="flex items-center gap-1.5 h-6 px-2 rounded-md text-[12px] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F2F4F7] dark:hover:bg-[#222831] transition-colors whitespace-nowrap shrink-0 max-w-[160px]"
        >
          <TabFavicon url={item.url} favicon={item.favicon} className="w-3.5 h-3.5" />
          <span className="truncate">{item.title}</span>
        </button>
      ))}

      <div className="ml-auto flex items-center gap-0.5 shrink-0 pl-2">
        <button
          type="button"
          onClick={() => onNavigate('aperture://bookmarks')}
          title="All bookmarks"
          className="flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium text-[#64748B] dark:text-[#8B949E] hover:bg-[#F2F4F7] dark:hover:bg-[#222831] hover:text-[#111827] dark:hover:text-[#F0F3F6] whitespace-nowrap"
        >
          <Bookmark className="w-3 h-3" />
          <span className="hidden sm:inline">Bookmarks</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('aperture://history')}
          title="History"
          className="flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium text-[#64748B] dark:text-[#8B949E] hover:bg-[#F2F4F7] dark:hover:bg-[#222831] hover:text-[#111827] dark:hover:text-[#F0F3F6] whitespace-nowrap"
        >
          <Clock className="w-3 h-3" />
          <span className="hidden sm:inline">History</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('aperture://settings')}
          title="Settings"
          className="flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium text-[#64748B] dark:text-[#8B949E] hover:bg-[#F2F4F7] dark:hover:bg-[#222831] hover:text-[#111827] dark:hover:text-[#F0F3F6] whitespace-nowrap"
        >
          <Settings className="w-3 h-3" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </div>
  );
}
