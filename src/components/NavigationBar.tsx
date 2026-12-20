import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Clock,
  Columns2,
  Compass,
  Globe,
  Home,
  Layers,
  Lock,
  Monitor,
  MoreVertical,
  Moon,
  PanelRight,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Settings,
  Smartphone,
  Star,
  Sun,
  Tablet,
  X,
} from 'lucide-react';
import type {
  BookmarkItem,
  BrowserTab,
  HistoryEntry,
  RenderMode,
  ViewportSize,
} from '../types';
import {
  getDisplayHost,
  isInternalUrl,
  isSearchUrl,
  resolveAddressInput,
} from '../utils/url';
import { TabFavicon } from './TabFavicon';

interface Suggestion {
  id: string;
  label: string;
  url: string;
  type: 'bookmark' | 'history' | 'navigate' | 'search';
  favicon?: string;
}

interface NavigationBarProps {
  tab: BrowserTab;
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  isBookmarked: boolean;
  compact?: boolean;
  isDark?: boolean;
  splitView?: boolean;
  inspectorOpen?: boolean;
  viewport?: ViewportSize;
  showBookmarksBar?: boolean;
  canReopenClosed?: boolean;
  addressInputRef?: React.RefObject<HTMLInputElement | null>;
  onNavigate: (rawInput: string) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  onHome: () => void;
  onToggleBookmark: () => void;
  onChangeRenderMode: (mode: RenderMode) => void;
  onChangeViewport?: (size: ViewportSize) => void;
  onToggleSplitView?: () => void;
  onToggleInspector?: () => void;
  onToggleTheme?: () => void;
  onToggleBookmarksBar?: () => void;
  onNewTab?: () => void;
  onReopenClosed?: () => void;
}

export function NavigationBar({
  tab,
  bookmarks,
  history,
  isBookmarked,
  compact = false,
  isDark = false,
  splitView = false,
  inspectorOpen = false,
  viewport = 'desktop',
  showBookmarksBar = true,
  canReopenClosed = false,
  addressInputRef,
  onNavigate,
  onBack,
  onForward,
  onReload,
  onStop,
  onHome,
  onToggleBookmark,
  onChangeRenderMode,
  onChangeViewport,
  onToggleSplitView,
  onToggleInspector,
  onToggleTheme,
  onToggleBookmarksBar,
  onNewTab,
  onReopenClosed,
}: NavigationBarProps) {
  const [inputValue, setInputValue] = useState(tab.url === 'aperture://newtab' ? '' : tab.url);
  const [isFocused, setIsFocused] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [siteInfoOpen, setSiteInfoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = addressInputRef || localInputRef;
  const dropdownRef = useRef<HTMLDivElement>(null);
  const siteInfoRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isFocused) {
      setInputValue(tab.url === 'aperture://newtab' ? '' : tab.url);
    }
  }, [tab.url, tab.id, isFocused]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (siteInfoRef.current && !siteInfoRef.current.contains(target)) {
        setSiteInfoOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        inputRef.current &&
        !inputRef.current.contains(target)
      ) {
        setIsFocused(false);
      }
    };
    window.addEventListener('mousedown', handleOutsideClick);
    return () => window.removeEventListener('mousedown', handleOutsideClick);
  }, [inputRef]);

  const canGoBack = tab.historyIndex > 0;
  const canGoForward = tab.historyIndex < tab.history.length - 1;
  const isInternal = isInternalUrl(tab.url);
  const isHttps = tab.url.startsWith('https://');

  const suggestions = useMemo<Suggestion[]>(() => {
    const query = inputValue.trim().toLowerCase();
    const list: Suggestion[] = [];
    const seen = new Set<string>();

    if (query) {
      const resolved = resolveAddressInput(inputValue);
      if (isSearchUrl(resolved)) {
        list.push({
          id: 'action-search',
          label: `Search the web for "${inputValue.trim()}"`,
          url: resolved,
          type: 'search',
        });
      } else {
        list.push({
          id: 'action-nav',
          label: `Go to ${resolved}`,
          url: resolved,
          type: 'navigate',
        });
      }
      seen.add(resolved);
    }

    for (const bm of bookmarks) {
      if (seen.has(bm.url)) continue;
      if (!query || bm.title.toLowerCase().includes(query) || bm.url.toLowerCase().includes(query)) {
        list.push({
          id: `bm-${bm.id}`,
          label: bm.title,
          url: bm.url,
          type: 'bookmark',
          favicon: bm.favicon,
        });
        seen.add(bm.url);
      }
      if (list.length >= 6) break;
    }

    if (list.length < 8) {
      for (const h of history) {
        if (seen.has(h.url)) continue;
        if (!query || h.title.toLowerCase().includes(query) || h.url.toLowerCase().includes(query)) {
          list.push({
            id: `h-${h.id}`,
            label: h.title || getDisplayHost(h.url),
            url: h.url,
            type: 'history',
            favicon: h.favicon,
          });
          seen.add(h.url);
        }
        if (list.length >= 8) break;
      }
    }

    return list;
  }, [inputValue, bookmarks, history]);

  const submitUrl = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setIsFocused(false);
    setHighlightedIdx(-1);
    inputRef.current?.blur();
    onNavigate(trimmed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIdx((prev) => (prev + 1 < suggestions.length ? prev + 1 : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIdx((prev) => (prev - 1 >= 0 ? prev - 1 : suggestions.length - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (highlightedIdx >= 0 && suggestions[highlightedIdx]) {
        submitUrl(suggestions[highlightedIdx].url);
      } else {
        submitUrl(inputValue);
      }
    } else if (event.key === 'Escape') {
      setIsFocused(false);
      setHighlightedIdx(-1);
      setInputValue(tab.url === 'aperture://newtab' ? '' : tab.url);
      inputRef.current?.blur();
    }
  };

  const navBtnClass = (enabled: boolean) =>
    `flex items-center justify-center rounded-md transition-colors shrink-0 ${
      compact ? 'w-7 h-7' : 'w-8 h-8'
    } ${
      enabled
        ? 'text-[#374151] dark:text-[#C9D1D9] hover:bg-[#ECEFF3] dark:hover:bg-[#222831] active:bg-[#E2E6EC] dark:active:bg-[#2B333E]'
        : 'text-[#B0B7C3] dark:text-[#484F58] cursor-not-allowed'
    }`;

  return (
    <div className="relative bg-white dark:bg-[#161B22] border-b border-[#D8DCE3] dark:border-[#242B35]">
      <div className={`flex items-center gap-1.5 ${compact ? 'h-10 px-2' : 'h-11 px-3'}`}>
        {/* Back / Forward / Refresh / Home */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={onBack}
            title="Back (Alt+Left)"
            aria-label="Go back"
            className={navBtnClass(canGoBack)}
          >
            <ArrowLeft className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={onForward}
            title="Forward (Alt+Right)"
            aria-label="Go forward"
            className={navBtnClass(canGoForward)}
          >
            <ArrowRight className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
          <button
            type="button"
            onClick={tab.loading ? onStop : onReload}
            title={tab.loading ? 'Stop loading' : 'Refresh (Ctrl+R)'}
            aria-label={tab.loading ? 'Stop loading page' : 'Refresh page'}
            className={navBtnClass(true)}
          >
            {tab.loading ? (
              <X className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            ) : (
              <RotateCw className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            )}
          </button>
          {!compact && (
            <button
              type="button"
              onClick={onHome}
              title="Home"
              aria-label="Go to home page"
              className={navBtnClass(true)}
            >
              <Home className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Address bar + Go button */}
        <div className="relative flex-1 min-w-0 flex items-center gap-1.5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitUrl(inputValue);
            }}
            className={`flex items-center flex-1 min-w-0 rounded-lg border transition-colors ${
              compact ? 'h-7 px-2 gap-1.5' : 'h-8 px-2.5 gap-2'
            } ${
              isFocused
                ? 'bg-white dark:bg-[#0D1117] border-blue-600 dark:border-blue-500 ring-2 ring-blue-600/15 dark:ring-blue-500/20'
                : 'bg-[#F2F4F7] dark:bg-[#0D1117] border-transparent hover:bg-[#EBEEF3] dark:hover:bg-[#131922]'
            }`}
          >
            {/* Site info / security indicator */}
            <div ref={siteInfoRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setSiteInfoOpen((prev) => !prev)}
                title="Site info"
                aria-label="View site info"
                className="flex items-center justify-center w-5 h-5 rounded text-[#525C6A] dark:text-[#8B949E] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                {isInternal ? (
                  <Compass className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                ) : isHttps ? (
                  <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                )}
              </button>

              {siteInfoOpen && (
                <div className="absolute left-0 top-8 z-50 w-72 p-3.5 rounded-lg bg-white dark:bg-[#1C2128] border border-[#D8DCE3] dark:border-[#30363D] shadow-lg text-[12px]">
                  <div className="font-semibold text-[#111827] dark:text-[#F0F3F6] mb-1 truncate">
                    {isInternal ? 'Aperture Internal Page' : getDisplayHost(tab.url)}
                  </div>
                  <div className="text-[#525C6A] dark:text-[#8B949E] mb-3 leading-relaxed">
                    {isInternal
                      ? 'Built-in browser interface rendered locally.'
                      : tab.renderMode === 'proxy'
                        ? 'Loaded through the isolated server proxy inside a sandboxed frame.'
                        : tab.renderMode === 'reader'
                          ? 'Extracted into clean, distraction-free article text.'
                          : 'Loaded directly inside an embedded browser frame.'}
                  </div>
                  {!isInternal && (
                    <>
                      <div className="font-mono text-[11px] text-[#374151] dark:text-[#C9D1D9] bg-[#F3F4F6] dark:bg-[#0D1117] px-2 py-1.5 rounded break-all mb-2.5">
                        {tab.url}
                      </div>
                      {tab.pageData && (
                        <div className="flex items-center gap-2 text-[11px] text-[#525C6A] dark:text-[#8B949E] tabular-nums mb-2.5">
                          <span>HTTP {tab.pageData.status}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tab.pageData.loadTimeMs} ms</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1 pt-2 border-t border-[#E5E7EB] dark:border-[#30363D]">
                        {(['proxy', 'direct', 'reader'] as RenderMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              onChangeRenderMode(mode);
                              setSiteInfoOpen(false);
                            }}
                            className={`flex-1 py-1 text-[11px] font-medium rounded-md capitalize transition-colors ${
                              tab.renderMode === mode
                                ? 'bg-blue-600 text-white'
                                : 'bg-[#F3F4F6] dark:bg-[#262C36] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#E5E7EB] dark:hover:bg-[#30363D]'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              spellCheck={false}
              autoComplete="off"
              placeholder={compact ? 'Enter URL or search...' : 'Search or enter web address (e.g. wikipedia.org)'}
              aria-label="Address bar"
              onChange={(event) => {
                setInputValue(event.target.value);
                setHighlightedIdx(-1);
              }}
              onFocus={(event) => {
                setIsFocused(true);
                event.target.select();
              }}
              onKeyDown={handleKeyDown}
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[#111827] dark:text-[#F0F3F6] placeholder:text-[#7B8494] dark:placeholder:text-[#6E7681] focus:outline-none font-mono"
            />

            {isFocused && inputValue && (
              <button
                type="button"
                aria-label="Clear address bar"
                onMouseDown={(event) => {
                  event.preventDefault();
                  setInputValue('');
                }}
                className="flex items-center justify-center w-5 h-5 rounded text-[#64748B] hover:text-[#111827] dark:hover:text-[#F0F3F6]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Bookmark star */}
            {!isInternal && (
              <button
                type="button"
                onClick={onToggleBookmark}
                title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                className={`flex items-center justify-center w-6 h-6 rounded transition-colors shrink-0 ${
                  isBookmarked
                    ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                    : 'text-[#64748B] dark:text-[#8B949E] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
              </button>
            )}
          </form>

          {/* Explicit Go button */}
          <button
            type="button"
            onClick={() => submitUrl(inputValue)}
            title="Navigate to URL"
            className={`flex items-center justify-center font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white ${
              compact ? 'h-7 px-2.5 text-[12px]' : 'h-8 px-3.5 text-[12px]'
            }`}
          >
            Go
          </button>

          {/* Autocomplete suggestions */}
          {isFocused && suggestions.length > 0 && (
            <div
              ref={dropdownRef}
              className="absolute left-0 right-14 top-10 z-50 py-1 rounded-lg bg-white dark:bg-[#1C2128] border border-[#D8DCE3] dark:border-[#30363D] shadow-xl max-h-80 overflow-y-auto browser-scroll"
              role="listbox"
            >
              {suggestions.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={idx === highlightedIdx}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    submitUrl(item.url);
                  }}
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors ${
                    idx === highlightedIdx
                      ? 'bg-[#EEF2F8] dark:bg-[#262C36]'
                      : 'hover:bg-[#F5F7FA] dark:hover:bg-[#222831]'
                  }`}
                >
                  {item.type === 'search' ? (
                    <Search className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  ) : item.type === 'navigate' ? (
                    <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  ) : item.type === 'history' ? (
                    <Clock className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  ) : (
                    <TabFavicon url={item.url} favicon={item.favicon} className="w-3.5 h-3.5" />
                  )}
                  <span className="truncate font-medium text-[#111827] dark:text-[#F0F3F6]">
                    {item.label}
                  </span>
                  {item.type !== 'search' && (
                    <span className="ml-auto text-[11px] font-mono text-[#64748B] dark:text-[#8B949E] truncate max-w-[40%]">
                      {item.url}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right toolbar controls */}
        <div className="flex items-center gap-1 shrink-0">
          {!isInternal && !compact && (
            <button
              type="button"
              onClick={() => onChangeRenderMode(tab.renderMode === 'reader' ? 'proxy' : 'reader')}
              title={tab.renderMode === 'reader' ? 'Exit Reader mode' : 'Reader mode'}
              aria-label={tab.renderMode === 'reader' ? 'Exit reader mode' : 'Open reader mode'}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                tab.renderMode === 'reader'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'text-[#525C6A] dark:text-[#8B949E] hover:bg-[#ECEFF3] dark:hover:bg-[#222831] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Reader</span>
            </button>
          )}

          {!compact && onChangeViewport && (
            <div className="hidden xl:flex items-center p-0.5 rounded-lg bg-[#F2F4F7] dark:bg-[#0D1117]">
              {(
                [
                  { id: 'desktop', icon: Monitor, label: 'Desktop viewport' },
                  { id: 'tablet', icon: Tablet, label: 'Tablet viewport (768px)' },
                  { id: 'mobile', icon: Smartphone, label: 'Mobile viewport (390px)' },
                ] as const
              ).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeViewport(id)}
                  title={label}
                  aria-label={label}
                  className={`flex items-center justify-center w-7 h-7 rounded-md transition-colors ${
                    viewport === id
                      ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                      : 'text-[#64748B] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          )}

          {!compact && onToggleSplitView && (
            <button
              type="button"
              onClick={onToggleSplitView}
              title={splitView ? 'Close split view' : 'Split view'}
              aria-label={splitView ? 'Close split view' : 'Enable split view'}
              className={`flex items-center justify-center w-8 h-8 rounded-md transition-colors ${
                splitView
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'text-[#525C6A] dark:text-[#8B949E] hover:bg-[#ECEFF3] dark:hover:bg-[#222831] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
              }`}
            >
              <Columns2 className="w-4 h-4" />
            </button>
          )}

          {!compact && onToggleInspector && (
            <button
              type="button"
              onClick={onToggleInspector}
              title={inspectorOpen ? 'Hide inspector' : 'Page inspector'}
              aria-label={inspectorOpen ? 'Hide page inspector' : 'Show page inspector'}
              className={`flex items-center justify-center w-8 h-8 rounded-md transition-colors ${
                inspectorOpen
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'text-[#525C6A] dark:text-[#8B949E] hover:bg-[#ECEFF3] dark:hover:bg-[#222831] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          )}

          {/* Overflow menu */}
          {!compact && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                title="More actions"
                aria-label="Browser menu"
                className="flex items-center justify-center w-8 h-8 rounded-md text-[#525C6A] dark:text-[#8B949E] hover:bg-[#ECEFF3] dark:hover:bg-[#222831] hover:text-[#111827] dark:hover:text-[#F0F3F6] transition-colors"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-10 z-50 w-56 py-1 rounded-lg bg-white dark:bg-[#1C2128] border border-[#D8DCE3] dark:border-[#30363D] shadow-xl text-[13px]"
                  role="menu"
                >
                  {onNewTab && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onNewTab();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Plus className="w-3.5 h-3.5 text-[#64748B]" />
                        New tab
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B]">Ctrl+T</span>
                    </button>
                  )}
                  {canReopenClosed && onReopenClosed && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onReopenClosed();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                    >
                      <span className="flex items-center gap-2.5">
                        <RotateCcw className="w-3.5 h-3.5 text-[#64748B]" />
                        Reopen tab
                      </span>
                    </button>
                  )}
                  <div className="my-1 border-t border-[#E5E7EB] dark:border-[#30363D]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate('aperture://nested');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                  >
                    <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Nested browser
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate('aperture://bookmarks');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                  >
                    <Bookmark className="w-3.5 h-3.5 text-[#64748B]" />
                    Bookmarks
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate('aperture://history');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#64748B]" />
                    History
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate('aperture://settings');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#64748B]" />
                    Settings
                  </button>
                  <div className="my-1 border-t border-[#E5E7EB] dark:border-[#30363D]" />
                  {onToggleBookmarksBar && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleBookmarksBar();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                    >
                      <span>Bookmarks bar</span>
                      <span className="text-[11px] text-[#64748B]">{showBookmarksBar ? 'On' : 'Off'}</span>
                    </button>
                  )}
                  {onToggleTheme && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleTheme();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
                    >
                      <span className="flex items-center gap-2.5">
                        {isDark ? (
                          <Sun className="w-3.5 h-3.5 text-[#64748B]" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-[#64748B]" />
                        )}
                        {isDark ? 'Light mode' : 'Dark mode'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Slim loading progress indicator */}
      {tab.loading && (
        <div className="absolute bottom-0 left-0 right-0 h-[2px] overflow-hidden bg-blue-100 dark:bg-blue-950/60">
          <div className="h-full w-1/2 bg-blue-600 dark:bg-blue-400 animate-loading-bar" />
        </div>
      )}
    </div>
  );
}
