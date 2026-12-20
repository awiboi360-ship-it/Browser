import { useEffect, useState } from 'react';
import { ExternalLink, Globe, Loader2, RotateCw, Search } from 'lucide-react';
import type { BrowserTab, RenderMode } from '../types';
import { buildProxyUrl, isSafeHttpUrl } from '../utils/url';
import {
  canDirectEmbedInStatic,
  detectBackend,
  fetchExternalHtmlStatic,
  fetchHackerNewsTopStories,
  isGoogleHost,
  isHackerNewsHost,
  rewriteHtmlForSrcDoc,
} from '../utils/backend';

interface WebViewportProps {
  tab: BrowserTab;
  registerIframe: (el: HTMLIFrameElement | null) => void;
  onLoadDone: () => void;
  onSwitchMode: (mode: RenderMode) => void;
  onRetry: () => void;
  onNavigate?: (url: string, newTab?: boolean) => void;
  onStaticMeta?: (title: string, favicon: string, finalUrl: string) => void;
}

interface HnStory {
  id: number;
  title: string;
  url: string;
  by: string;
  score: number;
  descendants: number;
}

export function WebViewport({
  tab,
  registerIframe,
  onLoadDone,
  onSwitchMode,
  onRetry,
  onNavigate,
  onStaticMeta,
}: WebViewportProps) {
  const [backendMode, setBackendMode] = useState<
    'checking' | 'server' | 'static-direct' | 'static-srcdoc' | 'static-google' | 'static-hn'
  >(tab.renderMode === 'direct' ? 'server' : 'checking');
  const [srcDocHtml, setSrcDocHtml] = useState<string | null>(null);
  const [hnStories, setHnStories] = useState<HnStory[] | null>(null);
  const [googleQuery, setGoogleQuery] = useState('');
  const [staticError, setStaticError] = useState<string | null>(null);

  useEffect(() => {
    if (tab.renderMode === 'direct') {
      setBackendMode('server');
      setSrcDocHtml(null);
      setHnStories(null);
      setStaticError(null);
      return;
    }

    let cancelled = false;
    setBackendMode('checking');
    setSrcDocHtml(null);
    setHnStories(null);
    setStaticError(null);

    detectBackend().then(async (hasBackend) => {
      if (cancelled) return;
      if (hasBackend) {
        setBackendMode('server');
        return;
      }

      // Direct embed for frame-friendly sites like example.com
      if (canDirectEmbedInStatic(tab.url)) {
        setBackendMode('static-direct');
        return;
      }

      // Google blocks embedding and CORS relays — provide a real working search screen
      if (isGoogleHost(tab.url)) {
        setBackendMode('static-google');
        onStaticMeta?.('Google Search', 'https://www.google.com/favicon.ico', tab.url);
        onLoadDone();
        return;
      }

      // Live Hacker News via official CORS-enabled Firebase API
      if (isHackerNewsHost(tab.url)) {
        setBackendMode('static-hn');
        try {
          const stories = await fetchHackerNewsTopStories(25);
          if (cancelled) return;
          setHnStories(stories);
          onStaticMeta?.('Hacker News', 'https://news.ycombinator.com/favicon.ico', tab.url);
          onLoadDone();
        } catch (err) {
          if (cancelled) return;
          setStaticError(err instanceof Error ? err.message : 'Unable to load Hacker News.');
          onLoadDone();
        }
        return;
      }

      // Fetch HTML client-side via Wikipedia REST API or allorigins.win/raw relay
      setBackendMode('static-srcdoc');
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

  if (tab.renderMode === 'direct' || backendMode === 'static-direct') {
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

  // Static-host live search view for google.com
  if (backendMode === 'static-google') {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center bg-white dark:bg-[#0B0E14] px-6 py-12 text-[#111827] dark:text-[#F0F3F6]">
        <div className="w-full max-w-lg text-center">
          <h1 className="text-4xl font-semibold tracking-tight mb-6">Search</h1>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const q = googleQuery.trim();
              if (!q) return;
              onNavigate?.(`aperture://search?q=${encodeURIComponent(q)}`);
            }}
            className="flex items-center gap-2 h-12 px-4 rounded-xl bg-[#F5F7FA] dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#2A313C] focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15"
          >
            <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={googleQuery}
              onChange={(e) => setGoogleQuery(e.target.value)}
              placeholder="Search the web..."
              className="flex-1 bg-transparent text-[14px] focus:outline-none"
            />
            <button
              type="submit"
              className="h-8 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium"
            >
              Go
            </button>
          </form>
          <p className="mt-4 text-[12px] text-[#64748B] dark:text-[#8B949E] leading-relaxed">
            Google blocks embedded frames on static hosts like GitHub Pages. Search above right inside Aperture, or open Google in a separate browser tab.
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <a
              href="https://www.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium hover:bg-[#F2F4F7] dark:hover:bg-[#1C2128]"
            >
              Open google.com
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => onSwitchMode('reader')}
              className="h-8 px-3.5 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium hover:bg-[#F2F4F7] dark:hover:bg-[#1C2128]"
            >
              Try reader
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Static-host live Hacker News reader
  if (backendMode === 'static-hn' && hnStories) {
    return (
      <div className="h-full w-full overflow-y-auto browser-scroll bg-[#F6F6EF] dark:bg-[#0B0E14] text-[#111827] dark:text-[#F0F3F6]">
        <div className="max-w-3xl mx-auto px-5 py-6">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E5E5DC] dark:border-[#242B35]">
            <h1 className="text-[16px] font-semibold">Hacker News</h1>
            <a
              href="https://news.ycombinator.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[12px] text-[#525C6A] dark:text-[#8B949E] hover:underline"
            >
              Open original
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <ol className="space-y-3">
            {hnStories.map((story, idx) => {
              let domain = '';
              try {
                domain = new URL(story.url).hostname.replace(/^www\./, '');
              } catch {
                domain = '';
              }
              return (
                <li key={story.id} className="flex items-baseline gap-2.5 text-[14px]">
                  <span className="w-6 text-right text-[12px] text-[#64748B] tabular-nums shrink-0">
                    {idx + 1}.
                  </span>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={(e) => onNavigate?.(story.url, e.metaKey || e.ctrlKey)}
                      className="text-left font-medium hover:underline text-[#111827] dark:text-[#F0F3F6]"
                    >
                      {story.title}
                    </button>
                    {domain && (
                      <span className="ml-1.5 text-[12px] text-[#64748B] dark:text-[#8B949E]">
                        ({domain})
                      </span>
                    )}
                    <div className="text-[11px] text-[#64748B] dark:text-[#8B949E] tabular-nums mt-0.5">
                      {story.score} points · by {story.by} · {story.descendants} comments
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    );
  }

  if (
    backendMode === 'checking' ||
    (backendMode === 'static-srcdoc' && !srcDocHtml && !staticError) ||
    (backendMode === 'static-hn' && !hnStories && !staticError)
  ) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0E14] text-[#525C6A] dark:text-[#8B949E] gap-3 px-6 text-center">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
        <div className="text-[13px] font-medium text-[#111827] dark:text-[#F0F3F6]">
          Loading {tab.url}
        </div>
      </div>
    );
  }

  if (staticError) {
    const safeExternal = isSafeHttpUrl(tab.url) ? tab.url : undefined;
    return (
      <div className="h-full w-full flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0E14] p-6">
        <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#242B35]">
          <div className="flex items-center gap-2 text-[#111827] dark:text-[#F0F3F6] mb-1.5">
            <Globe className="w-4 h-4 text-[#64748B]" />
            <h2 className="text-[16px] font-semibold">Couldn’t load page in static mode</h2>
          </div>
          <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] leading-relaxed mb-3">
            This host does not run the Aperture proxy server, and the relay could not retrieve the full HTML for this site.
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
              onClick={() => onSwitchMode('reader')}
              className="h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
            >
              Try reader
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('direct')}
              className="h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F2F4F7] dark:hover:bg-[#222831]"
            >
              Direct frame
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

  if (backendMode === 'static-srcdoc' && srcDocHtml) {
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
