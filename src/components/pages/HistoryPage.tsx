import { useMemo, useState } from 'react';
import { ExternalLink, Search, Trash2, X } from 'lucide-react';
import type { HistoryEntry } from '../../types';
import { formatClockTime } from '../../utils/url';
import { TabFavicon } from '../TabFavicon';

interface HistoryPageProps {
  history: HistoryEntry[];
  onNavigate: (url: string, newTab?: boolean) => void;
  onRemoveEntry: (id: string) => void;
  onClearHistory: () => void;
}

function getDateGroupLabel(timestamp: number): string {
  const now = new Date();
  const date = new Date(timestamp);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  if (timestamp >= startOfToday) return 'Today';
  if (timestamp >= startOfYesterday) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function HistoryPage({
  history,
  onNavigate,
  onRemoveEntry,
  onClearHistory,
}: HistoryPageProps) {
  const [search, setSearch] = useState('');

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = history.filter((item) => {
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.url.toLowerCase().includes(q);
    });

    const groups: Array<{ label: string; items: HistoryEntry[] }> = [];
    const map = new Map<string, HistoryEntry[]>();
    for (const item of filtered) {
      const label = getDateGroupLabel(item.visitedAt);
      if (!map.has(label)) {
        const list: HistoryEntry[] = [];
        map.set(label, list);
        groups.push({ label, items: list });
      }
      map.get(label)!.push(item);
    }
    return groups;
  }, [history, search]);

  return (
    <div className="h-full w-full overflow-y-auto browser-scroll bg-[#F7F8FA] dark:bg-[#0B0E14] text-[#111827] dark:text-[#F0F3F6]">
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">History</h1>
            <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] mt-0.5 tabular-nums">
              {history.length} visited pages
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] bg-white dark:bg-[#161B22] text-[13px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear history
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 h-10 px-3.5 rounded-lg bg-white dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#242B35] mb-6">
          <Search className="w-4 h-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search browsing history..."
            className="flex-1 bg-transparent text-[13px] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="text-[#64748B] hover:text-[#111827] dark:hover:text-[#F0F3F6]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {grouped.length === 0 ? (
          <div className="p-10 text-center rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] text-[13px] text-[#525C6A] dark:text-[#8B949E]">
            {history.length === 0
              ? 'Pages you visit will appear here.'
              : 'No history entries match your search.'}
          </div>
        ) : (
          <div className="space-y-6">
            {grouped.map((group) => (
              <section key={group.label}>
                <h2 className="text-[12px] font-medium text-[#525C6A] dark:text-[#8B949E] mb-2 px-1">
                  {group.label}
                </h2>
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#242B35] rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] overflow-hidden">
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      className="group flex items-center gap-3 px-4 py-2.5 hover:bg-[#F7F8FA] dark:hover:bg-[#1D232C] transition-colors"
                    >
                      <span className="w-16 text-[11px] text-[#64748B] dark:text-[#8B949E] tabular-nums shrink-0">
                        {formatClockTime(item.visitedAt)}
                      </span>
                      <TabFavicon url={item.url} favicon={item.favicon} className="w-4 h-4" />
                      <button
                        type="button"
                        onClick={() => onNavigate(item.url)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-[13px] font-medium text-[#111827] dark:text-[#F0F3F6] truncate">
                          {item.title || item.url}
                        </div>
                        <div className="text-[12px] font-mono text-[#64748B] dark:text-[#8B949E] truncate">
                          {item.url}
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => onNavigate(item.url, true)}
                          title="Open in new tab"
                          aria-label={`Open ${item.title} in new tab`}
                          className="p-1.5 rounded-md text-[#64748B] hover:bg-[#E5E7EB] dark:hover:bg-[#2A313C]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveEntry(item.id)}
                          title="Remove from history"
                          aria-label={`Remove ${item.title} from history`}
                          className="p-1.5 rounded-md text-[#64748B] hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
