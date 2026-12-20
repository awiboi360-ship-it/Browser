import { useEffect, useState } from 'react';
import { ExternalLink, Globe, Loader2, RotateCw } from 'lucide-react';
import type { BrowserTab, RenderMode } from '../types';
import { buildProxyUrl, isSafeHttpUrl } from '../utils/url';
import {
  detectBackend,
  fetchExternalHtmlStatic,
  rewriteHtmlForSrcDoc,
} from '../utils/backend';

interface WebViewportProps {
  tab: BrowserTab;
  registerIframe: (el: HTMLIFrameElement | null) => void;
  onLoadDone: () => void;
  onSwitchMode: (mode: RenderMode) => void;
  onRetry: () => void;
  onStaticMeta?: (title: string, favicon: string, finalUrl: string) => void;
}

export function WebViewport({
  tab,
  registerIframe,
  onLoadDone,
  onSwitchMode,
  onRetry,
  onStaticMeta,
}: WebViewportProps) {
  const [backendMode, setBackendMode] = useState<'checking' | 'server' | 'static'>(
    tab.renderMode === 'direct' ? 'server' : 'checking'
  );
  const [srcDocHtml, setSrcDocHtml] = useState<string | null>(null);
  const [staticError, setStaticError] = useState<string | null>(null);

  useEffect(() => {
    if (tab.renderMode === 'direct') {
      setBackendMode('server');
      setSrcDocHtml(null);
      setStaticError(null);
      return;
    }

    let cancelled = false;
    setBackendMode('checking');
    setSrcDocHtml(null);
    setStaticError(null);

    detectBackend().then(async (hasBackend) => {
      if (cancelled) return;
      if (hasBackend) {
        setBackendMode('server');
        return;
      }

      // Static hosting mode (e.g. GitHub Pages): fetch HTML client-side & load via srcDoc
      setBackendMode('static');
      try {
        const fetched = await fetchExternalHtmlStatic(tab.url);
        if (cancelled) return;
        const rewritten = rewriteHtmlForSrcDoc(fetched.html, fetched.finalUrl, tab.id);
        setSrcDocHtml(rewritten);
        if (onStaticMeta) {
          try {
            const doc = new DOMParser().parseFromString(fetched.html, 'text/html');
            const title = (doc.title || '').trim();
            const iconHref =
              doc
                .querySelector('link[rel~="icon"], link[rel="shortcut icon"]')
                ?.getAttribute('href') || '';
            let favicon = '';
            if (iconHref) {
              try {
                const resolved = new URL(iconHref, fetched.finalUrl).toString();
                if (isSafeHttpUrl(resolved)) favicon = resolved;
              } catch {
                // ignore invalid favicon
              }
            }
            onStaticMeta(title, favicon, fetched.finalUrl);
          } catch {
            // ignore metadata parse error
          }
        }
      } catch (err) {
        if (cancelled) return;
        setStaticError(
          err instanceof Error
            ? err.message
            : 'This website could not be loaded in static browser mode.'
        );
        onLoadDone();
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.url, tab.renderMode, tab.reloadNonce]);

  if (tab.renderMode === 'direct') {
    return (
      <iframe
        ref={registerIframe}
        key={`${tab.id}-${tab.reloadNonce}-direct`}
        src={tab.url}
        title={tab.title || 'Web viewport'}
        sandbox="allow-scripts allow-forms allow-popups"
        referrerPolicy="no-referrer"
        onLoad={onLoadDone}
        className="w-full h-full border-0 bg-white"
      />
    );
  }

  if (backendMode === 'checking' || (backendMode === 'static' && !srcDocHtml && !staticError)) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0E14] text-[#525C6A] dark:text-[#8B949E] gap-3 px-6 text-center">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
        <div className="text-[13px] font-medium text-[#111827] dark:text-[#F0F3F6]">
          Loading {tab.url}
        </div>
        {backendMode === 'static' && (
          <p className="text-[12px] text-[#64748B] dark:text-[#8B949E] max-w-sm">
            No proxy server detected on this host. Fetching page via client-side fallback...
          </p>
        )}
      </div>
    );
  }

  if (backendMode === 'static' && staticError) {
    const safeExternal = isSafeHttpUrl(tab.url) ? tab.url : undefined;
    return (
      <div className="h-full w-full flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0E14] p-6">
        <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#242B35]">
          <div className="flex items-center gap-2 text-[#111827] dark:text-[#F0F3F6] mb-1.5">
            <Globe className="w-4 h-4 text-[#64748B]" />
            <h2 className="text-[16px] font-semibold">Couldn’t load page in static mode</h2>
          </div>
          <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] leading-relaxed mb-3">
            This host does not run the Aperture proxy server, and the client-side relay could not retrieve this site.
          </p>
          <div className="font-mono text-[11px] text-[#374151] dark:text-[#C9D1D9] bg-[#F2F4F7] dark:bg-[#0D1117] px-2.5 py-2 rounded-md break-all mb-4">
            {staticError}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('direct')}
              className="h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
            >
              Try direct frame
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('reader')}
              className="h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
            >
              Try reader
            </button>
            {safeExternal && (
              <a
                href={safeExternal}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
              >
                Open site
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (backendMode === 'static' && srcDocHtml) {
    return (
      <iframe
        ref={registerIframe}
        key={`${tab.id}-${tab.reloadNonce}-srcdoc`}
        srcDoc={srcDocHtml}
        title={tab.title || 'Web viewport'}
        sandbox="allow-scripts allow-forms allow-popups"
        referrerPolicy="no-referrer"
        onLoad={onLoadDone}
        className="w-full h-full border-0 bg-white"
      />
    );
  }

  return (
    <iframe
      ref={registerIframe}
      key={`${tab.id}-${tab.reloadNonce}-proxy`}
      src={buildProxyUrl(tab.url, tab.id)}
      title={tab.title || 'Web viewport'}
      sandbox="allow-scripts allow-forms allow-popups"
      referrerPolicy="no-referrer"
      onLoad={onLoadDone}
      className="w-full h-full border-0 bg-white"
    />
  );
}
