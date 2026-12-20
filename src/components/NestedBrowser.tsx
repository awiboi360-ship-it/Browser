import { useCallback, useEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import type { BookmarkItem, BrowserTab, HistoryEntry, RenderMode } from '../types';
import {
  createTab,
  getSearchQueryFromUrl,
  getTitleForUrl,
  isInternalUrl,
  isSafeHttpUrl,
  isSearchUrl,
  resolveAddressInput,
} from '../utils/url';
import { fetchPageDataSmart } from '../utils/backend';
import { TabStrip } from './TabStrip';
import { NavigationBar } from './NavigationBar';
import { WebViewport } from './WebViewport';
import { NewTabPage } from './pages/NewTabPage';
import { SearchPage } from './pages/SearchPage';
import { ReaderView } from './pages/ReaderView';

interface NestedBrowserProps {
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  onRecordHistory?: (url: string, title: string, favicon?: string) => void;
  onToggleBookmark?: (url: string, title: string, favicon?: string) => void;
}

/**
 * Self-contained browser window rendered inside an Aperture tab.
 * Features its own independent tab management system (open, close, switch, duplicate)
 * and full URL navigation bar (input field, Go button, Back, Forward, Refresh).
 */
export function NestedBrowser({
  bookmarks,
  history,
  onRecordHistory,
  onToggleBookmark,
}: NestedBrowserProps) {
  const [tabs, setTabs] = useState<BrowserTab[]>(() => [
    createTab('https://example.com', 'proxy'),
    createTab('aperture://newtab', 'proxy'),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const updateTab = useCallback((tabId: string, updater: (tab: BrowserTab) => BrowserTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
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
        if (onRecordHistory && data.meta?.title) {
          onRecordHistory(targetUrl, data.meta.title, data.meta.favicon);
        }
      } catch (err) {
        updateTab(tabId, (t) =>
          t.url !== targetUrl
            ? t
            : {
                ...t,
                pageDataLoading: false,
                pageDataError: err instanceof Error ? err.message : 'Request failed',
              }
        );
      }
    },
    [updateTab, onRecordHistory]
  );

  const navigateTab = useCallback(
    (tabId: string, rawInput: string, openInNewTab = false) => {
      // Cap nested recursion cleanly
      const resolved =
        rawInput.toLowerCase() === 'aperture://nested'
          ? 'aperture://newtab'
          : resolveAddressInput(rawInput);

      if (openInNewTab) {
        const newTab = createTab(resolved, 'proxy');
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
          loading: !isInternalUrl(resolved),
          error: null,
          pageData: null,
          pageDataError: null,
          reloadNonce: t.reloadNonce + 1,
        };
      });

      if (!isInternalUrl(resolved)) {
        void fetchTabPageData(tabId, resolved);
      }
    },
    [updateTab, fetchTabPageData]
  );

  const handleNewTab = useCallback(() => {
    const newTab = createTab('aperture://newtab', 'proxy');
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  }, []);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length === 1) {
          const replacement = createTab('aperture://newtab', 'proxy');
          setActiveTabId(replacement.id);
          return [replacement];
        }
        const index = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          const fallback = next[Math.max(0, index - 1)] || next[0];
          setActiveTabId(fallback.id);
        }
        return next;
      });
    },
    [activeTabId]
  );

  const handleDuplicateTab = useCallback(
    (tabId: string) => {
      const source = tabs.find((t) => t.id === tabId);
      if (!source) return;
      const copy = createTab(source.url, source.renderMode);
      setTabs((prev) => [...prev, copy]);
      setActiveTabId(copy.id);
    },
    [tabs]
  );

  const handleBack = useCallback(() => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const nextIdx = activeTab.historyIndex - 1;
    const targetUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, (t) => ({
      ...t,
      url: targetUrl,
      title: getTitleForUrl(targetUrl),
      historyIndex: nextIdx,
      loading: !isInternalUrl(targetUrl),
      pageData: null,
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
      loading: !isInternalUrl(targetUrl),
      pageData: null,
      reloadNonce: t.reloadNonce + 1,
    }));
    if (!isInternalUrl(targetUrl)) {
      void fetchTabPageData(activeTab.id, targetUrl);
    }
  }, [activeTab, updateTab, fetchTabPageData]);

  const handleReload = useCallback(() => {
    if (!activeTab) return;
    if (isInternalUrl(activeTab.url)) return;
    updateTab(activeTab.id, (t) => ({
      ...t,
      loading: true,
      reloadNonce: t.reloadNonce + 1,
    }));
    void fetchTabPageData(activeTab.id, activeTab.url);
  }, [activeTab, updateTab, fetchTabPageData]);

  const handleStop = useCallback(() => {
    if (!activeTab) return;
    updateTab(activeTab.id, (t) => ({ ...t, loading: false }));
  }, [activeTab, updateTab]);

  // Listen for navigation events posted from the nested proxied iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== 'aperture-proxy') return;
      if (event.source !== iframeRef.current?.contentWindow) return;

      const targetTabId = typeof data.tabId === 'string' ? data.tabId : '';
      if (targetTabId !== activeTab.id) return;

      if (data.type === 'navigate' && typeof data.url === 'string' && isSafeHttpUrl(data.url)) {
        navigateTab(targetTabId, data.url, Boolean(data.newTab));
      } else if (data.type === 'meta') {
        updateTab(targetTabId, (t) => ({
          ...t,
          title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : t.title,
          favicon: typeof data.favicon === 'string' && isSafeHttpUrl(data.favicon) ? data.favicon : t.favicon,
        }));
      } else if (data.type === 'ready') {
        updateTab(targetTabId, (t) => ({ ...t, loading: false }));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeTab.id, navigateTab, updateTab]);

  // Initial metadata fetch for the starter nested tab
  useEffect(() => {
    if (tabs[0] && !isInternalUrl(tabs[0].url) && !tabs[0].pageData) {
      void fetchTabPageData(tabs[0].id, tabs[0].url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);

  const renderNestedContent = () => {
    if (activeTab.url === 'aperture://newtab') {
      return (
        <NewTabPage
          compact
          bookmarks={bookmarks.filter((b) => b.url !== 'aperture://nested')}
          history={history}
          onNavigate={(url, newTab) => navigateTab(activeTab.id, url, newTab)}
        />
      );
    }

    if (isSearchUrl(activeTab.url)) {
      return (
        <SearchPage
          query={getSearchQueryFromUrl(activeTab.url)}
          onNavigate={(url, newTab) => navigateTab(activeTab.id, url, newTab)}
        />
      );
    }

    if (activeTab.renderMode === 'reader') {
      return (
        <ReaderView
          url={activeTab.url}
          pageData={activeTab.pageData}
          loading={activeTab.pageDataLoading}
          error={activeTab.pageDataError}
          onExitReader={() => updateTab(activeTab.id, (t) => ({ ...t, renderMode: 'proxy' }))}
          onRetry={() => void fetchTabPageData(activeTab.id, activeTab.url)}
        />
      );
    }

    return (
      <WebViewport
        tab={activeTab}
        registerIframe={(el) => {
          iframeRef.current = el;
        }}
        onLoadDone={() => updateTab(activeTab.id, (t) => ({ ...t, loading: false }))}
        onNavigate={(url, newTab) => navigateTab(activeTab.id, url, newTab)}
        onSwitchMode={(mode: RenderMode) => {
          updateTab(activeTab.id, (t) => ({
            ...t,
            renderMode: mode,
            loading: mode !== 'reader',
            reloadNonce: t.reloadNonce + 1,
          }));
          if (mode === 'reader' && !activeTab.pageData) {
            void fetchTabPageData(activeTab.id, activeTab.url);
          }
        }}
        onRetry={handleReload}
        onStaticMeta={(title, favicon, finalUrl) => {
          updateTab(activeTab.id, (t) => ({
            ...t,
            title: title || t.title,
            favicon: favicon || t.favicon,
          }));
          if (onRecordHistory && title) {
            onRecordHistory(finalUrl, title, favicon);
          }
        }}
      />
    );
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#ECEFF4] dark:bg-[#090C11] p-4 sm:p-6 overflow-hidden">
      {/* Subtle context label above the nested browser window */}
      <div className="flex items-center justify-between mb-3 px-1 shrink-0">
        <div className="flex items-center gap-2 text-[12px] text-[#525C6A] dark:text-[#8B949E]">
          <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span className="font-medium text-[#111827] dark:text-[#F0F3F6]">Nested Browser</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{tabs.length} {tabs.length === 1 ? 'tab' : 'tabs'}</span>
        </div>
        <span className="text-[11px] text-[#64748B] dark:text-[#8B949E]">
          Independent browsing session
        </span>
      </div>

      {/* Inner browser frame */}
      <div className="flex-1 min-h-0 flex flex-col rounded-xl overflow-hidden border border-[#C9D0DC] dark:border-[#2A3240] bg-white dark:bg-[#161B22] shadow-lg">
        <TabStrip
          compact
          tabs={tabs}
          activeTabId={activeTab.id}
          onSelectTab={setActiveTabId}
          onNewTab={handleNewTab}
          onCloseTab={handleCloseTab}
          onDuplicateTab={handleDuplicateTab}
        />
        <NavigationBar
          compact
          tab={activeTab}
          bookmarks={bookmarks.filter((b) => b.url !== 'aperture://nested')}
          history={history}
          isBookmarked={isBookmarked}
          onNavigate={(input) => navigateTab(activeTab.id, input)}
          onBack={handleBack}
          onForward={handleForward}
          onReload={handleReload}
          onStop={handleStop}
          onHome={() => navigateTab(activeTab.id, 'aperture://newtab')}
          onToggleBookmark={() =>
            onToggleBookmark?.(activeTab.url, activeTab.title, activeTab.favicon)
          }
          onChangeRenderMode={(mode: RenderMode) => {
            updateTab(activeTab.id, (t) => ({
              ...t,
              renderMode: mode,
              loading: mode !== 'reader',
              reloadNonce: t.reloadNonce + 1,
            }));
            if (mode === 'reader' && !activeTab.pageData) {
              void fetchTabPageData(activeTab.id, activeTab.url);
            }
          }}
        />
        <div className="flex-1 min-h-0 relative bg-white dark:bg-[#0B0E14]">
          {renderNestedContent()}
        </div>
      </div>
    </div>
  );
}
