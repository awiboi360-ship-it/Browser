import type { BookmarkItem, BrowserSettings, HistoryEntry } from '../types';

const STORAGE_KEYS = {
  bookmarks: 'aperture.bookmarks.v1',
  history: 'aperture.history.v1',
  settings: 'aperture.settings.v1',
} as const;

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: 'bm-wikipedia',
    title: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
    folder: 'Reference',
    createdAt: Date.now() - 86400000 * 5,
  },
  {
    id: 'bm-hn',
    title: 'Hacker News',
    url: 'https://news.ycombinator.com',
    folder: 'Reading',
    createdAt: Date.now() - 86400000 * 4,
  },
  {
    id: 'bm-mdn',
    title: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Web',
    folder: 'Reference',
    createdAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'bm-npr',
    title: 'NPR News',
    url: 'https://text.npr.org',
    folder: 'Reading',
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'bm-example',
    title: 'Example Domain',
    url: 'https://example.com',
    folder: 'Tools',
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'bm-nested',
    title: 'Nested Browser',
    url: 'aperture://nested',
    folder: 'Tools',
    createdAt: Date.now() - 3600000,
  },
];

export const DEFAULT_SETTINGS: BrowserSettings = {
  theme: 'light',
  defaultRenderMode: 'proxy',
  defaultViewport: 'desktop',
  showBookmarksBar: true,
  homeUrl: 'aperture://newtab',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota or restricted iframe errors
  }
}

export function loadBookmarks(): BookmarkItem[] {
  const stored = safeRead<BookmarkItem[]>(STORAGE_KEYS.bookmarks, DEFAULT_BOOKMARKS);
  return Array.isArray(stored) ? stored : DEFAULT_BOOKMARKS;
}

export function saveBookmarks(items: BookmarkItem[]): void {
  safeWrite(STORAGE_KEYS.bookmarks, items);
}

export function loadHistory(): HistoryEntry[] {
  const stored = safeRead<HistoryEntry[]>(STORAGE_KEYS.history, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveHistory(items: HistoryEntry[]): void {
  safeWrite(STORAGE_KEYS.history, items.slice(0, 300));
}

export function loadSettings(): BrowserSettings {
  const stored = safeRead<Partial<BrowserSettings>>(STORAGE_KEYS.settings, {});
  return {
    theme: stored.theme === 'dark' || stored.theme === 'system' || stored.theme === 'light'
      ? stored.theme
      : DEFAULT_SETTINGS.theme,
    defaultRenderMode:
      stored.defaultRenderMode === 'direct' ||
      stored.defaultRenderMode === 'reader' ||
      stored.defaultRenderMode === 'proxy'
        ? stored.defaultRenderMode
        : DEFAULT_SETTINGS.defaultRenderMode,
    defaultViewport:
      stored.defaultViewport === 'tablet' ||
      stored.defaultViewport === 'mobile' ||
      stored.defaultViewport === 'desktop'
        ? stored.defaultViewport
        : DEFAULT_SETTINGS.defaultViewport,
    showBookmarksBar:
      typeof stored.showBookmarksBar === 'boolean'
        ? stored.showBookmarksBar
        : DEFAULT_SETTINGS.showBookmarksBar,
    homeUrl:
      typeof stored.homeUrl === 'string' && stored.homeUrl.trim()
        ? stored.homeUrl.trim()
        : DEFAULT_SETTINGS.homeUrl,
  };
}

export function saveSettings(settings: BrowserSettings): void {
  safeWrite(STORAGE_KEYS.settings, settings);
}
