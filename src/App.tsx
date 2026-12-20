import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BookmarkItem,
  BrowserSettings,
  BrowserTab,
  ConsoleEntry,
  HistoryEntry,
  RenderMode,
  ViewportSize,
} from './types';
import {
  DEFAULT_BOOKMARKS,
  loadBookmarks,
  loadHistory,
  loadSettings,
  saveBookmarks,
  saveHistory,
  saveSettings,
} from './utils/storage';
import {
  createId,
  createTab,
  getDisplayHost,
  getSearchQueryFromUrl,
  getTitleForUrl,
  isInternalUrl,
  isSafeHttpUrl,
  isSearchUrl,
  resolveAddressInput,
} from './utils/url';
import { fetchPageDataSmart } from './utils/backend';
import { TabStrip } from './components/TabStrip';
import { NavigationBar } from './components/NavigationBar';
import { BookmarksBar } from './components/BookmarksBar';
import { InspectorPanel } from './components/InspectorPanel';
import { NestedBrowser } from './components/NestedBrowser';
import { WebViewport } from './components/WebViewport';
import { NewTabPage } from './components/pages/NewTabPage';
import { SearchPage } from './components/pages/SearchPage';
import { ReaderView } from './components/pages/ReaderView';
import { BookmarksPage } from './components/pages/BookmarksPage';
import { HistoryPage } from './components/pages/HistoryPage';
import { SettingsPage } from './components/pages/SettingsPage';

export default function App() {
  const [settings, setSettings] = useState<BrowserSettings>(() => loadSettings());
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => loadBookmarks());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  const [tabs, setTabs] = useState<BrowserTab[]>(() => [
    createTab('aperture://nested', loadSettings().defaultRenderMode),
    createTab('aperture://newtab', loadSettings().defaultRenderMode),
    createTab('https://en.wikipedia.org/wiki/Main_Page', loadSettings().defaultRenderMode),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [secondaryTabId, setSecondaryTabId] = useState<string | null>(null);
  const [closedTabs, setClosedTabs] = useState<BrowserTab[]>([]);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [viewport, setViewport] = useState<ViewportSize>(() => loadSettings().defaultViewport);
  const [isDarkResolved, setIsDarkResolved] = useState(false);

  const addressInputRef = useRef<HTMLInputElement>(null);
  const iframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const secondaryTab =
    secondaryTabId && secondaryTabId !== activeTab.id
      ? tabs.find((t) => t.id === secondaryTabId) || null
      : null;

  // Apply light/dark/system theme class on <html>
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const useDark =
        settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', useDark);
      setIsDarkResolved(useDark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveBookmarks(bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const updateTab = useCallback((tabId: string, updater: (tab: BrowserTab) => BrowserTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  }, []);

  const recordHistory = useCallback((url: string, title: string, favicon?: string) => {
    if (isInternalUrl(url)) return;
    setHistory((prev) => {
      const latest = prev[0];
      if (latest && latest.url === url && Date.now() - latest.visitedAt < 10_000) {
        if (title && title !== latest.title) {
          return [{ ...latest, title, favicon: favicon || latest.favicon }, ...prev.slice(1)];
        }
        return prev;
      }
      const entry: HistoryEntry = {
        id: createId('hist'),
        url,
        title: title || getDisplayHost(url),
        favicon,
        visitedAt: Date.now(),
      };
      return [entry, ...prev].slice(0, 300);
    });
  }, []);

  const fetchTabPageData = useCallback(
    async (tabId: string, targetUrl: string) => {
      if (isInternalUrl(targetUrl)) return;
      updateTab(tabId, (t) => ({ ...t, pageDataLoading: true, pageDataError: null }));
      try {
        const { data } = await fetchPageDataSmart(targetUrl);
        updateTab(tabId, (t) =>
          t.url !== targetUrl
            ? t
            : {
                ...t,
                title: data.meta?.title || t.title,
                favicon: data.meta?.favicon || t.favicon,
                pageData: data,
                pageDataLoading: false,
                pageDataError: null,
              }
        );
        recordHistory(targetUrl, data.meta?.title || getDisplayHost(targetUrl), data.meta?.favicon);
      } catch (err) {
        updateTab(tabId, (t) =>
          t.url !== targetUrl
            ? t
            : {
                ...t,
                pageDataLoading: false,
                pageDataError: err instanceof Error ? err.message : 'Unable to fetch page details.',
              }
        );
      }
    },
    [updateTab, recordHistory]
  );

  // Ensure initial external starter tab has metadata loaded
  useEffect(() => {
    const starterExternal = tabs.find((t) => !isInternalUrl(t.url));
    if (starterExternal && !starterExternal.pageData) {
      void fetchTabPageData(starterExternal.id, starterExternal.url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateTab = useCallback(
    (tabId: string, rawInput: string, openInNewTab = false) => {
      const resolved = resolveAddressInput(rawInput);

      if (openInNewTab) {
        const newTab = createTab(resolved, settings.defaultRenderMode);
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        if (!isInternalUrl(resolved)) {
          void fetchTabPageData(newTab.id, resolved);
        }
        return;
      }

      updateTab(tabId, (t) => {
        const trimmedHistory = t.history.slice(0, t.historyIndex + 1);
        const nextHistory =
          trimmedHistory[trimmedHistory.length - 1] === resolved
            ? trimmedHistory
            : [...trimmedHistory, resolved];
        return {
          ...t,
          url: resolved,
          title: getTitleForUrl(resolved),
          favicon: '',
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
          loading: !isInternalUrl(resolved) && t.renderMode !== 'reader',
          error: null,
          pageData: null,
          pageDataError: null,
          consoleLogs: [],
          reloadNonce: t.reloadNonce + 1,
        };
      });

      if (!isInternalUrl(resolved)) {
        void fetchTabPageData(tabId, resolved);
      }
    },
    [settings.defaultRenderMode, updateTab, fetchTabPageData]
  );

  const handleNewTab = useCallback(() => {
    const newTab = createTab('aperture://newtab', settings.defaultRenderMode);
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
    window.setTimeout(() => addressInputRef.current?.focus(), 0);
  }, [settings.defaultRenderMode]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const target = prev.find((t) => t.id === tabId);
        if (target) {
          setClosedTabs((closed) => [target, ...closed].slice(0, 15));
        }

        if (prev.length === 1) {
          const replacement = createTab('aperture://newtab', settings.defaultRenderMode);
          setActiveTabId(replacement.id);
          setSecondaryTabId(null);
          return [replacement];
        }

        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);

        if (activeTabId === tabId) {
          const nextActive = next[Math.max(0, idx - 1)] || next[0];
          setActiveTabId(nextActive.id);
        }
        if (secondaryTabId === tabId) {
          setSecondaryTabId(null);
        }
        return next;
      });
    },
    [activeTabId, secondaryTabId, settings.defaultRenderMode]
  );

  const handleDuplicateTab = useCallback(
    (tabId: string) => {
      const source = tabs.find((t) => t.id === tabId);
      if (!source) return;
      const copy = createTab(source.url, source.renderMode);
      setTabs((prev) => [...prev, copy]);
      setActiveTabId(copy.id);
      if (!isInternalUrl(copy.url)) {
        void fetchTabPageData(copy.id, copy.url);
      }
    },
    [tabs, fetchTabPageData]
  );

  const handleTogglePinTab = useCallback(
    (tabId: string) => {
      updateTab(tabId, (t) => ({ ...t, pinned: !t.pinned }));
    },
    [updateTab]
  );

  const handleCloseOtherTabs = useCallback((keepTabId: string) => {
    setTabs((prev) => prev.filter((t) => t.id === keepTabId || t.pinned));
    setActiveTabId(keepTabId);
    setSecondaryTabId(null);
  }, []);

  const handleReopenClosedTab = useCallback(() => {
    setClosedTabs((prev) => {
      if (prev.length === 0) return prev;
      const [latest, ...rest] = prev;
      const restored = createTab(latest.url, latest.renderMode);
      setTabs((t) => [...t, restored]);
      setActiveTabId(restored.id);
      if (!isInternalUrl(restored.url)) {
        void fetchTabPageData(restored.id, restored.url);
      }
      return rest;
    });
  }, [fetchTabPageData]);

  const handleBack = useCallback(() => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const nextIdx = activeTab.historyIndex - 1;
    const targetUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, (t) => ({
      ...t,
      url: targetUrl,
      title: getTitleForUrl(targetUrl),
      historyIndex: nextIdx,
      loading: !isInternalUrl(targetUrl) && t.renderMode !== 'reader',
      pageData: null,
      consoleLogs: [],
      reloadNonce: t.reloadNonce + 1,
    }));
    if (!isInternalUrl(targetUrl)) {
      void fetchTabPageData(activeTab.id, targetUrl);
    }
  }, [activeTab, updateTab, fetchTabPageData]);

  const handleForward = useCallback(() => {
    if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const targetUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, (t) => ({
      ...t,
      url: targetUrl,
      title: getTitleForUrl(targetUrl),
      historyIndex: nextIdx,
      loading: !isInternalUrl(targetUrl) && t.renderMode !== 'reader',
      pageData: null,
      consoleLogs: [],
      reloadNonce: t.reloadNonce + 1,
    }));
    if (!isInternalUrl(targetUrl)) {
      void fetchTabPageData(activeTab.id, targetUrl);
    }
  }, [activeTab, updateTab, fetchTabPageData]);

  const handleReload = useCallback(() => {
    if (!activeTab || isInternalUrl(activeTab.url)) return;
    updateTab(activeTab.id, (t) => ({
      ...t,
      loading: t.renderMode !== 'reader',
      consoleLogs: [],
      reloadNonce: t.reloadNonce + 1,
    }));
    void fetchTabPageData(activeTab.id, activeTab.url);
  }, [activeTab, updateTab, fetchTabPageData]);

  const handleStop = useCallback(() => {
    if (!activeTab) return;
    updateTab(activeTab.id, (t) => ({ ...t, loading: false }));
  }, [activeTab, updateTab]);

  const handleToggleSplitView = useCallback(() => {
    if (secondaryTabId) {
      setSecondaryTabId(null);
      return;
    }
    const other = tabs.find((t) => t.id !== activeTab.id);
    if (other) {
      setSecondaryTabId(other.id);
    } else {
      const fresh = createTab('aperture://newtab', settings.defaultRenderMode);
      setTabs((prev) => [...prev, fresh]);
      setSecondaryTabId(fresh.id);
    }
  }, [secondaryTabId, tabs, activeTab.id, settings.defaultRenderMode]);

  const toggleBookmarkForUrl = useCallback((url: string, title?: string, favicon?: string) => {
    if (isInternalUrl(url)) return;
    setBookmarks((prev) => {
      const exists = prev.find((b) => b.url === url);
      if (exists) {
        return prev.filter((b) => b.id !== exists.id);
      }
      const next: BookmarkItem = {
        id: createId('bm'),
        title: title || getDisplayHost(url),
        url,
        folder: 'General',
        favicon,
        createdAt: Date.now(),
      };
      return [next, ...prev];
    });
  }, []);

  const handleChangeRenderMode = useCallback(
    (tabId: string, mode: RenderMode) => {
      const tab = tabs.find((t) => t.id === tabId);
      if (!tab) return;
      updateTab(tabId, (t) => ({
        ...t,
        renderMode: mode,
        loading: mode !== 'reader' && !isInternalUrl(t.url),
        reloadNonce: t.reloadNonce + 1,
      }));
      if (mode === 'reader' && !tab.pageData && !isInternalUrl(tab.url)) {
        void fetchTabPageData(tabId, tab.url);
      }
    },
    [tabs, updateTab, fetchTabPageData]
  );

  // Listen for bridge postMessage events from proxied iframes
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== 'aperture-proxy') return;
      const targetTabId = typeof data.tabId === 'string' ? data.tabId : '';
      if (!targetTabId) return;

      const matchedIframe = iframeRefs.current[targetTabId];
      if (!matchedIframe || event.source !== matchedIframe.contentWindow) return;

      if (data.type === 'navigate' && typeof data.url === 'string' && isSafeHttpUrl(data.url)) {
        navigateTab(targetTabId, data.url, Boolean(data.newTab));
      } else if (data.type === 'meta') {
        const cleanTitle = typeof data.title === 'string' ? data.title.trim() : '';
        const cleanFavicon =
          typeof data.favicon === 'string' && isSafeHttpUrl(data.favicon) ? data.favicon : '';
        updateTab(targetTabId, (t) => ({
          ...t,
          title: cleanTitle || t.title,
          favicon: cleanFavicon || t.favicon,
        }));
      } else if (data.type === 'ready') {
        updateTab(targetTabId, (t) => ({ ...t, loading: false }));
      } else if (data.type === 'console' && typeof data.message === 'string') {
        const level: ConsoleEntry['level'] =
          data.level === 'warn' || data.level === 'error' || data.level === 'info'
            ? data.level
            : 'log';
        const entry: ConsoleEntry = {
          id: createId('con'),
          level,
          message: data.message.slice(0, 500),
          timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
        };
        updateTab(targetTabId, (t) => ({
          ...t,
          consoleLogs: [...t.consoleLogs.slice(-99), entry],
        }));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [navigateTab, updateTab]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        addressInputRef.current?.focus();
        addressInputRef.current?.select();
      } else if (mod && event.shiftKey && event.key.toLowerCase() === 't') {
        event.preventDefault();
        handleReopenClosedTab();
      } else if (mod && event.key.toLowerCase() === 't') {
        event.preventDefault();
        handleNewTab();
      } else if (mod && event.key.toLowerCase() === 'w') {
        event.preventDefault();
        handleCloseTab(activeTab.id);
      } else if (mod && event.key.toLowerCase() === 'r') {
        event.preventDefault();
        handleReload();
      } else if (event.altKey && event.key === 'ArrowLeft') {
        event.preventDefault();
        handleBack();
      } else if (event.altKey && event.key === 'ArrowRight') {
        event.preventDefault();
        handleForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab.id,
    handleBack,
    handleCloseTab,
    handleForward,
    handleNewTab,
    handleReload,
    handleReopenClosedTab,
  ]);

  const renderTabViewport = (tab: BrowserTab) => {
    const lower = tab.url.toLowerCase();

    if (lower === 'aperture://newtab') {
      return (
        <NewTabPage
          bookmarks={bookmarks}
          history={history}
          onNavigate={(url, newTab) => navigateTab(tab.id, url, newTab)}
        />
      );
    }

    if (lower === 'aperture://nested') {
      return (
        <NestedBrowser
          bookmarks={bookmarks}
          history={history}
          onRecordHistory={recordHistory}
          onToggleBookmark={toggleBookmarkForUrl}
        />
      );
    }

    if (lower === 'aperture://bookmarks') {
      return (
        <BookmarksPage
          bookmarks={bookmarks}
          onNavigate={(url, newTab) => navigateTab(tab.id, url, newTab)}
          onAddBookmark={(item) =>
            setBookmarks((prev) => [{ id: createId('bm'), ...item, createdAt: Date.now() }, ...prev])
          }
          onRemoveBookmark={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
        />
      );
    }

    if (lower === 'aperture://history') {
      return (
        <HistoryPage
          history={history}
          onNavigate={(url, newTab) => navigateTab(tab.id, url, newTab)}
          onRemoveEntry={(id) => setHistory((prev) => prev.filter((h) => h.id !== id))}
          onClearHistory={() => setHistory([])}
        />
      );
    }

    if (lower === 'aperture://settings') {
      return (
        <SettingsPage
          settings={settings}
          onUpdateSettings={(patch) => {
            setSettings((prev) => ({ ...prev, ...patch }));
            if (patch.defaultViewport) setViewport(patch.defaultViewport);
          }}
          onClearHistory={() => setHistory([])}
          onResetBookmarks={() => setBookmarks(DEFAULT_BOOKMARKS)}
        />
      );
    }

    if (isSearchUrl(tab.url)) {
      return (
        <SearchPage
          query={getSearchQueryFromUrl(tab.url)}
          onNavigate={(url, newTab) => navigateTab(tab.id, url, newTab)}
        />
      );
    }

    if (tab.renderMode === 'reader') {
      return (
        <ReaderView
          url={tab.url}
          pageData={tab.pageData}
          loading={tab.pageDataLoading}
          error={tab.pageDataError}
          onExitReader={() => handleChangeRenderMode(tab.id, 'proxy')}
          onRetry={() => void fetchTabPageData(tab.id, tab.url)}
        />
      );
    }

    const frameElement = (
      <WebViewport
        tab={tab}
        registerIframe={(el) => {
          iframeRefs.current[tab.id] = el;
        }}
        onLoadDone={() => updateTab(tab.id, (t) => ({ ...t, loading: false }))}
        onSwitchMode={(mode) => handleChangeRenderMode(tab.id, mode)}
        onNavigate={(url, newTab) => navigateTab(tab.id, url, newTab)}
        onRetry={() => {
          updateTab(tab.id, (t) => ({
            ...t,
            loading: t.renderMode !== 'reader',
            reloadNonce: t.reloadNonce + 1,
          }));
          void fetchTabPageData(tab.id, tab.url);
        }}
        onStaticMeta={(title, favicon, finalUrl) => {
          updateTab(tab.id, (t) => ({
            ...t,
            title: title || t.title,
            favicon: favicon || t.favicon,
          }));
          if (title) recordHistory(finalUrl, title, favicon);
        }}
      />
    );

    if (viewport === 'desktop') {
      return frameElement;
    }

    const widthClass = viewport === 'mobile' ? 'w-[390px]' : 'w-[768px]';
    return (
      <div className="h-full w-full overflow-auto browser-scroll bg-[#E3E6EC] dark:bg-[#090C11] flex flex-col items-center py-6 px-4">
        <div className="mb-2 text-[11px] font-mono text-[#525C6A] dark:text-[#8B949E] tabular-nums">
          {viewport === 'mobile' ? '390 px · Mobile' : '768 px · Tablet'}
        </div>
        <div
          className={`${widthClass} max-w-full flex-1 min-h-[600px] rounded-2xl overflow-hidden border border-[#C5CBD6] dark:border-[#2C3440] shadow-xl bg-white`}
        >
          {frameElement}
        </div>
      </div>
    );
  };

  const isCurrentBookmarked = bookmarks.some((b) => b.url === activeTab.url);

  return (
    <div className="h-full w-full flex flex-col bg-[#E3E6EC] dark:bg-[#0E1116] overflow-hidden">
      {/* Outer Tab Strip */}
      <TabStrip
        tabs={tabs}
        activeTabId={activeTab.id}
        secondaryTabId={secondaryTab?.id || null}
        canReopenClosed={closedTabs.length > 0}
        onSelectTab={(id) => setActiveTabId(id)}
        onNewTab={handleNewTab}
        onCloseTab={handleCloseTab}
        onDuplicateTab={handleDuplicateTab}
        onTogglePinTab={handleTogglePinTab}
        onCloseOtherTabs={handleCloseOtherTabs}
        onReopenClosed={handleReopenClosedTab}
      />

      {/* Primary URL Navigation Bar */}
      <NavigationBar
        tab={activeTab}
        bookmarks={bookmarks}
        history={history}
        isBookmarked={isCurrentBookmarked}
        isDark={isDarkResolved}
        splitView={Boolean(secondaryTab)}
        inspectorOpen={inspectorOpen}
        viewport={viewport}
        showBookmarksBar={settings.showBookmarksBar}
        canReopenClosed={closedTabs.length > 0}
        addressInputRef={addressInputRef}
        onNavigate={(input) => navigateTab(activeTab.id, input)}
        onBack={handleBack}
        onForward={handleForward}
        onReload={handleReload}
        onStop={handleStop}
        onHome={() => navigateTab(activeTab.id, settings.homeUrl)}
        onToggleBookmark={() =>
          toggleBookmarkForUrl(activeTab.url, activeTab.title, activeTab.favicon)
        }
        onChangeRenderMode={(mode) => handleChangeRenderMode(activeTab.id, mode)}
        onChangeViewport={(vp) => setViewport(vp)}
        onToggleSplitView={handleToggleSplitView}
        onToggleInspector={() => setInspectorOpen((prev) => !prev)}
        onToggleTheme={() =>
          setSettings((prev) => ({ ...prev, theme: isDarkResolved ? 'light' : 'dark' }))
        }
        onToggleBookmarksBar={() =>
          setSettings((prev) => ({ ...prev, showBookmarksBar: !prev.showBookmarksBar }))
        }
        onNewTab={handleNewTab}
        onReopenClosed={handleReopenClosedTab}
      />

      {/* Bookmarks Bar */}
      {settings.showBookmarksBar && (
        <BookmarksBar
          bookmarks={bookmarks}
          onNavigate={(url, newTab) => navigateTab(activeTab.id, url, newTab)}
        />
      )}

      {/* Main Content Area (+ optional Split View + optional Inspector) */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex overflow-hidden">
          {/* Active pane */}
          <div
            className={`flex-1 min-w-0 h-full relative bg-white dark:bg-[#0B0E14] ${
              secondaryTab ? 'border-r border-[#CFD4DE] dark:border-[#242B35]' : ''
            }`}
          >
            {renderTabViewport(activeTab)}
          </div>

          {/* Secondary split-view pane */}
          {secondaryTab && (
            <div
              className="flex-1 min-w-0 h-full flex flex-col bg-white dark:bg-[#0B0E14]"
              onClick={() => setActiveTabId(secondaryTab.id)}
            >
              <div className="flex items-center justify-between h-8 px-3 bg-[#F7F8FA] dark:bg-[#131820] border-b border-[#E3E6EC] dark:border-[#242B35] text-[12px] shrink-0">
                <span className="truncate font-medium text-[#374151] dark:text-[#C9D1D9]">
                  {secondaryTab.title}
                </span>
                <span className="text-[11px] font-mono text-[#64748B] dark:text-[#8B949E] shrink-0 ml-2">
                  Split view
                </span>
              </div>
              <div className="flex-1 min-h-0 relative">{renderTabViewport(secondaryTab)}</div>
            </div>
          )}
        </div>

        {/* Collapsible Page Inspector / DevTools */}
        {inspectorOpen && (
          <InspectorPanel
            tab={activeTab}
            onClose={() => setInspectorOpen(false)}
            onRefreshPageData={() => void fetchTabPageData(activeTab.id, activeTab.url)}
            onClearConsole={() => updateTab(activeTab.id, (t) => ({ ...t, consoleLogs: [] }))}
          />
        )}
      </main>
    </div>
  );
}
