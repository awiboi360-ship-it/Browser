import type { BrowserTab, RenderMode } from '../types';

export const INTERNAL_PREFIX = 'aperture://';

export const INTERNAL_PAGES: Record<string, { title: string; subtitle: string }> = {
  'aperture://newtab': { title: 'New Tab', subtitle: 'Start browsing' },
  'aperture://bookmarks': { title: 'Bookmarks', subtitle: 'Saved websites' },
  'aperture://history': { title: 'History', subtitle: 'Recently visited pages' },
  'aperture://settings': { title: 'Settings', subtitle: 'Browser preferences' },
  'aperture://nested': { title: 'Nested Browser', subtitle: 'Browser inside a browser' },
};

export function createId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isInternalUrl(url: string): boolean {
  return url.toLowerCase().startsWith(INTERNAL_PREFIX);
}

export function isSearchUrl(url: string): boolean {
  return url.toLowerCase().startsWith('aperture://search');
}

export function getSearchQueryFromUrl(url: string): string {
  if (!isSearchUrl(url)) return '';
  try {
    const parsed = new URL(url.replace('aperture://', 'https://aperture.local/'));
    return parsed.searchParams.get('q') || '';
  } catch {
    return '';
  }
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getDisplayHost(url: string): string {
  if (isInternalUrl(url)) {
    if (isSearchUrl(url)) return 'Aperture Search';
    return INTERNAL_PAGES[url.toLowerCase()]?.title || 'Aperture';
  }
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function getTitleForUrl(url: string): string {
  const lower = url.toLowerCase();
  if (INTERNAL_PAGES[lower]) return INTERNAL_PAGES[lower].title;
  if (isSearchUrl(url)) {
    const q = getSearchQueryFromUrl(url);
    return q ? `${q} — Search` : 'Search';
  }
  return getDisplayHost(url);
}

/**
 * Resolves user input from the URL bar into a canonical URL:
 * - internal `aperture://...` URLs pass through
 * - full `http://` or `https://` URLs pass through
 * - domain-like strings (`example.com`, `en.wikipedia.org/wiki/CSS`) become `https://...`
 * - everything else becomes an `aperture://search?q=...` web search
 */
export function resolveAddressInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return 'aperture://newtab';

  if (trimmed.toLowerCase().startsWith(INTERNAL_PREFIX)) {
    if (trimmed.toLowerCase().startsWith('aperture://search')) return trimmed;
    const key = trimmed.toLowerCase();
    return INTERNAL_PAGES[key] ? key : 'aperture://newtab';
  }

  // Block dangerous schemes
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return 'aperture://newtab';
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      // fall through to search
    }
    return `aperture://search?q=${encodeURIComponent(trimmed)}`;
  }

  // Bare domain / URL detection (must contain a dot, no spaces, valid host pattern)
  const hasSpaces = /\s/.test(trimmed);
  const looksLikeDomain =
    !hasSpaces &&
    /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(?::\d{1,5})?(?:[/?#].*)?$/.test(trimmed);

  if (looksLikeDomain) {
    try {
      const candidate = new URL(`https://${trimmed}`);
      if (candidate.protocol === 'https:') return candidate.toString();
    } catch {
      // fall through to search
    }
  }

  return `aperture://search?q=${encodeURIComponent(trimmed)}`;
}

export function buildProxyUrl(targetUrl: string, tabId: string): string {
  return `/api/proxy?url=${encodeURIComponent(targetUrl)}&tabId=${encodeURIComponent(tabId)}`;
}

export function createTab(
  initialUrl = 'aperture://newtab',
  renderMode: RenderMode = 'proxy',
  pinned = false,
  startLoading = false
): BrowserTab {
  const url = initialUrl || 'aperture://newtab';
  return {
    id: createId('tab'),
    url,
    title: getTitleForUrl(url),
    favicon: '',
    history: [url],
    historyIndex: 0,
    loading: startLoading && !isInternalUrl(url),
    error: null,
    pinned,
    renderMode,
    reloadNonce: 0,
    pageData: null,
    pageDataLoading: false,
    pageDataError: null,
    consoleLogs: [],
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}
