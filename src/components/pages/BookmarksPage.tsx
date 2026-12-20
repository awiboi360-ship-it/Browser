import { useMemo, useState } from 'react';
import { ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import type { BookmarkItem } from '../../types';
import { getDisplayHost, resolveAddressInput } from '../../utils/url';
import { TabFavicon } from '../TabFavicon';

interface BookmarksPageProps {
  bookmarks: BookmarkItem[];
  onNavigate: (url: string, newTab?: boolean) => void;
  onAddBookmark: (item: { title: string; url: string; folder: string }) => void;
  onRemoveBookmark: (id: string) => void;
}

export function BookmarksPage({
  bookmarks,
  onNavigate,
  onAddBookmark,
  onRemoveBookmark,
}: BookmarksPageProps) {
  const [search, setSearch] = useState('');
  const [activeFolder, setActiveFolder] = useState('All');
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newFolder, setNewFolder] = useState('Reading');

  const folders = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const bm of bookmarks) {
      if (bm.folder) set.add(bm.folder);
    }
    return Array.from(set);
  }, [bookmarks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookmarks.filter((item) => {
      if (activeFolder !== 'All' && item.folder !== activeFolder) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.folder.toLowerCase().includes(q)
      );
    });
  }, [bookmarks, search, activeFolder]);

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault();
    const resolved = resolveAddressInput(newUrl);
    if (!newUrl.trim() || resolved.startsWith('aperture://search')) return;
    onAddBookmark({
      title: newTitle.trim() || getDisplayHost(resolved),
      url: resolved,
      folder: newFolder.trim() || 'General',
    });
    setNewTitle('');
    setNewUrl('');
    setShowAdd(false);
  };

  return (
    <div className="h-full w-full overflow-y-auto browser-scroll bg-[#F7F8FA] dark:bg-[#0B0E14] text-[#111827] dark:text-[#F0F3F6]">
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Bookmarks</h1>
            <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] mt-0.5 tabular-nums">
              {bookmarks.length} saved sites
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((prev) => !prev)}
            className="flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add bookmark
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="mb-6 p-4 rounded-xl bg-white dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#242B35] grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_140px_auto] gap-3 items-end"
          >
            <label className="flex flex-col gap-1 text-[12px] font-medium text-[#525C6A] dark:text-[#8B949E]">
              Name
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Example Site"
                className="h-9 px-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#D8DCE3] dark:border-[#30363D] text-[13px] text-[#111827] dark:text-[#F0F3F6] focus:outline-none focus:border-blue-600"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-medium text-[#525C6A] dark:text-[#8B949E]">
              Web address
              <input
                type="text"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://example.com"
                className="h-9 px-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#D8DCE3] dark:border-[#30363D] text-[13px] font-mono text-[#111827] dark:text-[#F0F3F6] focus:outline-none focus:border-blue-600"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-medium text-[#525C6A] dark:text-[#8B949E]">
              Folder
              <input
                type="text"
                value={newFolder}
                onChange={(e) => setNewFolder(e.target.value)}
                placeholder="General"
                className="h-9 px-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#D8DCE3] dark:border-[#30363D] text-[13px] text-[#111827] dark:text-[#F0F3F6] focus:outline-none focus:border-blue-600"
              />
            </label>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium"
            >
              Save
            </button>
          </form>
        )}

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EAECEF] dark:bg-[#161B22] overflow-x-auto no-scrollbar">
            {folders.map((folder) => (
              <button
                key={folder}
                type="button"
                onClick={() => setActiveFolder(folder)}
                className={`px-3 py-1 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors ${
                  activeFolder === folder
                    ? 'bg-white dark:bg-[#262C36] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                    : 'text-[#525C6A] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
                }`}
              >
                {folder}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 h-9 px-3 rounded-lg bg-white dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#242B35] w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter bookmarks..."
              className="flex-1 bg-transparent text-[13px] focus:outline-none"
            />
          </div>
        </div>

        {/* List */}
        {filtered.length === 0 ? (
          <div className="p-10 text-center rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] text-[13px] text-[#525C6A] dark:text-[#8B949E]">
            No bookmarks match this filter.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#242B35] rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] overflow-hidden">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="group flex items-center gap-3 px-4 py-3 hover:bg-[#F7F8FA] dark:hover:bg-[#1D232C] transition-colors"
              >
                <TabFavicon url={item.url} favicon={item.favicon} className="w-4 h-4" />
                <button
                  type="button"
                  onClick={() => onNavigate(item.url)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-[13px] font-medium text-[#111827] dark:text-[#F0F3F6] truncate">
                    {item.title}
                  </div>
                  <div className="text-[12px] font-mono text-[#64748B] dark:text-[#8B949E] truncate">
                    {item.url}
                  </div>
                </button>
                <span className="text-[12px] text-[#64748B] dark:text-[#8B949E] hidden sm:inline shrink-0">
                  {item.folder}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.url, true)}
                    title="Open in new tab"
                    aria-label={`Open ${item.title} in new tab`}
                    className="p-1.5 rounded-md text-[#64748B] hover:bg-[#E5E7EB] dark:hover:bg-[#2A313C] hover:text-[#111827] dark:hover:text-[#F0F3F6]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(item.id)}
                    title="Remove bookmark"
                    aria-label={`Remove ${item.title}`}
                    className="p-1.5 rounded-md text-[#64748B] hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
