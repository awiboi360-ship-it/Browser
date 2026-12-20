import { useState } from 'react';
import { Copy, Check, Loader2, RefreshCw, Trash2, X } from 'lucide-react';
import type { BrowserTab } from '../types';
import { formatBytes, formatClockTime, isInternalUrl } from '../utils/url';

type InspectorTab = 'info' | 'headers' | 'source' | 'console';

interface InspectorPanelProps {
  tab: BrowserTab;
  onClose: () => void;
  onRefreshPageData: () => void;
  onClearConsole: () => void;
}

export function InspectorPanel({
  tab,
  onClose,
  onRefreshPageData,
  onClearConsole,
}: InspectorPanelProps) {
  const [activePanel, setActivePanel] = useState<InspectorTab>('info');
  const [copied, setCopied] = useState(false);

  const isInternal = isInternalUrl(tab.url);
  const { pageData, pageDataLoading, pageDataError } = tab;

  const handleCopySource = async () => {
    if (!pageData?.rawSource) return;
    try {
      await navigator.clipboard.writeText(pageData.rawSource);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <aside
      className="flex flex-col w-80 lg:w-96 shrink-0 border-l border-[#D8DCE3] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F0F3F6] h-full"
      aria-label="Page inspector"
    >
      {/* Inspector header */}
      <div className="flex items-center justify-between h-10 px-3 border-b border-[#E3E6EC] dark:border-[#242B35] shrink-0">
        <div className="flex items-center gap-0.5">
          {(['info', 'headers', 'source', 'console'] as InspectorTab[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setActivePanel(key)}
              className={`px-2.5 py-1 rounded-md text-[12px] font-medium capitalize transition-colors ${
                activePanel === key
                  ? 'bg-[#EAECEF] dark:bg-[#262C36] text-[#111827] dark:text-[#F0F3F6]'
                  : 'text-[#64748B] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
              }`}
            >
              {key}
              {key === 'console' && tab.consoleLogs.length > 0 && (
                <span className="ml-1 text-[11px] font-mono tabular-nums text-[#64748B]">
                  {tab.consoleLogs.length}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {!isInternal && (
            <button
              type="button"
              onClick={onRefreshPageData}
              title="Refresh page details"
              aria-label="Refresh page details"
              className="w-7 h-7 flex items-center justify-center rounded-md text-[#64748B] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${pageDataLoading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close inspector"
            aria-label="Close inspector"
            className="w-7 h-7 flex items-center justify-center rounded-md text-[#64748B] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto browser-scroll p-3.5 text-[12px]">
        {activePanel === 'console' ? (
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#8B949E]">
                Page console output
              </span>
              {tab.consoleLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearConsole}
                  className="flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#111827] dark:hover:text-[#F0F3F6]"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>
            {tab.consoleLogs.length === 0 ? (
              <p className="py-8 text-center text-[#64748B] dark:text-[#8B949E]">
                No console messages captured on this tab yet.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEFF3] dark:divide-[#242B35] font-mono text-[11px]">
                {tab.consoleLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`py-2 break-words ${
                      entry.level === 'error'
                        ? 'text-red-600 dark:text-red-400'
                        : entry.level === 'warn'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[#374151] dark:text-[#C9D1D9]'
                    }`}
                  >
                    <span className="text-[#94A3B8] mr-2 tabular-nums">
                      {formatClockTime(entry.timestamp)}
                    </span>
                    <span className="uppercase mr-1.5 text-[10px] opacity-75">{entry.level}</span>
                    {entry.message}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : isInternal ? (
          <div className="py-8 text-center text-[#64748B] dark:text-[#8B949E] leading-relaxed">
            Inspector data is available for external websites. Open a page like{' '}
            <span className="font-mono text-[#111827] dark:text-[#F0F3F6]">example.com</span> or{' '}
            <span className="font-mono text-[#111827] dark:text-[#F0F3F6]">wikipedia.org</span> to inspect headers, metadata, and source HTML.
          </div>
        ) : pageDataLoading && !pageData ? (
          <div className="flex items-center gap-2 py-8 justify-center text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Inspecting response...
          </div>
        ) : pageDataError && !pageData ? (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
            {pageDataError}
          </div>
        ) : !pageData ? (
          <div className="py-8 text-center text-[#64748B]">
            Click refresh above to inspect this page.
          </div>
        ) : activePanel === 'info' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 pb-3 border-b border-[#E5E7EB] dark:border-[#242B35]">
              <div>
                <div className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Status</div>
                <div
                  className={`font-mono font-medium tabular-nums mt-0.5 ${
                    pageData.status < 400
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {pageData.status}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Load time</div>
                <div className="font-mono font-medium tabular-nums mt-0.5">
                  {pageData.loadTimeMs} ms
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Size</div>
                <div className="font-mono font-medium tabular-nums mt-0.5">
                  {formatBytes(pageData.byteLength)}
                </div>
              </div>
            </div>

            <dl className="space-y-3">
              <div>
                <dt className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Title</dt>
                <dd className="mt-0.5 font-medium break-words">{pageData.meta.title}</dd>
              </div>
              {pageData.meta.description && (
                <div>
                  <dt className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Description</dt>
                  <dd className="mt-0.5 text-[#374151] dark:text-[#C9D1D9] leading-relaxed">
                    {pageData.meta.description}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Resolved URL</dt>
                <dd className="mt-0.5 font-mono text-[11px] break-all text-[#374151] dark:text-[#C9D1D9]">
                  {pageData.finalUrl}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <dt className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Links found</dt>
                  <dd className="mt-0.5 font-mono tabular-nums">{pageData.meta.linkCount}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Images found</dt>
                  <dd className="mt-0.5 font-mono tabular-nums">{pageData.meta.imageCount}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Redirects</dt>
                  <dd className="mt-0.5 font-mono tabular-nums">{pageData.redirectCount}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B] dark:text-[#8B949E]">Charset</dt>
                  <dd className="mt-0.5 font-mono">{pageData.meta.charset}</dd>
                </div>
              </div>
            </dl>
          </div>
        ) : activePanel === 'headers' ? (
          <div className="divide-y divide-[#ECEFF3] dark:divide-[#242B35]">
            {Object.entries(pageData.headers).map(([key, value]) => (
              <div key={key} className="py-2">
                <div className="font-mono text-[11px] font-medium text-blue-700 dark:text-blue-400">
                  {key}
                </div>
                <div className="font-mono text-[11px] text-[#374151] dark:text-[#C9D1D9] break-all mt-0.5">
                  {value}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#64748B] dark:text-[#8B949E]">
                {pageData.sourceTruncated ? 'Showing first 160 KB' : 'Full response source'}
              </span>
              <button
                type="button"
                onClick={handleCopySource}
                className="flex items-center gap-1 h-6 px-2 rounded border border-[#D8DCE3] dark:border-[#30363D] text-[11px] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-[#0D1117] text-[#E6EDF3] font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap break-all">
              <code>{pageData.rawSource || 'No textual source available for this content type.'}</code>
            </pre>
          </div>
        )}
      </div>
    </aside>
  );
}
