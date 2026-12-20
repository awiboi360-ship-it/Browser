import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, Layers, Search } from 'lucide-react';
import type { BookmarkItem, HistoryEntry } from '../../types';
import { formatRelativeTime, getDisplayHost, isInternalUrl } from '../../utils/url';
import { TabFavicon } from '../TabFavicon';

interface NewTabPageProps {
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  compact?: boolean;
  onNavigate: (url: string, newTab?: boolean) => void;
}

export function NewTabPage({ bookmarks, history, compact = false, onNavigate }: NewTabPageProps) {
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const recentUnique = (() => {
    const seen = new Set<string>();
    const out: HistoryEntry[] = [];
    for (const item of history) {
      if (isInternalUrl(item.url) || seen.has(item.url)) continue;
      seen.add(item.url);
      out.push(item);
      if (out.length >= 6) break;
    }
    return out;
  })();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onNavigate(trimmed);
  };

  return (
    <div className="h-full w-full overflow-y-auto browser-scroll bg-[#F7F8FA] dark:bg-[#0B0E14] text-[#111827] dark:text-[#F0F3F6]">
      <div
        className={`mx-auto flex flex-col items-center ${
          compact ? 'max-w-xl px-5 py-8 gap-7' : 'max-w-3xl px-8 py-16 lg:py-24 gap-10'
        }`}
      >
        {/* Time & greeting */}
        <div className="text-center">
          <div
            className={`font-semibold tracking-tight tabular-nums text-[#111827] dark:text-[#F0F3F6] ${
              compact ? 'text-3xl' : 'text-5xl'
            }`}
          >
            {now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
          </div>
          <p className="mt-1.5 text-[13px] text-[#525C6A] dark:text-[#8B949E]">
            {now.toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>

        {/* Centered search / URL bar */}
        <form onSubmit={handleSubmit} className="w-full max-w-xl">
          <div className="flex items-center gap-2 h-12 px-4 rounded-xl bg-white dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#2A313C] focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-3 focus-within:ring-blue-600/12 dark:focus-within:ring-blue-500/15 transition-all">
            <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search the web or enter a URL..."
              aria-label="Search the web or enter a URL"
              className="flex-1 min-w-0 bg-transparent text-[14px] text-[#111827] dark:text-[#F0F3F6] placeholder:text-[#7B8494] dark:placeholder:text-[#6E7681] focus:outline-none"
            />
            <button
              type="submit"
              className="flex items-center gap-1 h-8 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium transition-colors shrink-0"
            >
              Go
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {!compact && (
            <div className="mt-3 flex items-center justify-center gap-4 text-[12px] text-[#64748B] dark:text-[#8B949E]">
              <button
                type="button"
                onClick={() => onNavigate('aperture://nested')}
                className="inline-flex items-center gap-1.5 hover:text-[#111827] dark:hover:text-[#F0F3F6] transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Open Nested Browser
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('https://en.wikipedia.org/wiki/Special:Random')}
                className="hover:text-[#111827] dark:hover:text-[#F0F3F6] transition-colors"
              >
                Random Wikipedia article
              </button>
            </div>
          )}
        </form>

        {/* Bookmarks speed dial */}
        <section className="w-full" aria-label="Pinned sites">
          <div className="flex items-center justify-between mb-3 px-0.5">
            <h2 className="text-[12px] font-medium text-[#525C6A] dark:text-[#8B949E]">
              Quick access
            </h2>
            {!compact && (
              <button
                type="button"
                onClick={() => onNavigate('aperture://bookmarks')}
                className="text-[12px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Manage bookmarks
              </button>
            )}
          </div>
          <div
            className={`grid gap-3 ${
              compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6'
            }`}
          >
            {bookmarks.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={(event) => onNavigate(item.url, event.metaKey || event.ctrlKey)}
                className="group flex flex-col items-center gap-2.5 p-4 rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] hover:border-[#C5CBD6] dark:hover:border-[#3A4352] transition-colors text-center"
              >
                <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#F2F4F7] dark:bg-[#0D1117] border border-[#E5E7EB] dark:border-[#262C36]">
                  <TabFavicon url={item.url} favicon={item.favicon} className="w-5 h-5" />
                </div>
                <span className="w-full truncate text-[12px] font-medium text-[#111827] dark:text-[#F0F3F6]">
                  {item.title}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Recent history */}
        {recentUnique.length > 0 && !compact && (
          <section className="w-full" aria-label="Recently visited">
            <div className="flex items-center justify-between mb-3 px-0.5">
              <h2 className="text-[12px] font-medium text-[#525C6A] dark:text-[#8B949E]">
                Recently visited
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('aperture://history')}
                className="text-[12px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                View history
              </button>
            </div>
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#242B35] rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] overflow-hidden">
              {recentUnique.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onNavigate(entry.url)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#1D232C] transition-colors"
                >
                  <TabFavicon url={entry.url} favicon={entry.favicon} className="w-4 h-4" />
                  <span className="text-[13px] font-medium text-[#111827] dark:text-[#F0F3F6] truncate flex-1">
                    {entry.title || getDisplayHost(entry.url)}
                  </span>
                  <span className="text-[12px] text-[#64748B] dark:text-[#8B949E] truncate max-w-[200px] hidden sm:inline">
                    {getDisplayHost(entry.url)}
                  </span>
                  <span className="text-[11px] text-[#64748B] dark:text-[#8B949E] tabular-nums shrink-0">
                    {formatRelativeTime(entry.visitedAt)}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
