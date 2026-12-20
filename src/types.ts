export type RenderMode = 'proxy' | 'direct' | 'reader';
export type ViewportSize = 'desktop' | 'tablet' | 'mobile';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface ConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error';
  message: string;
  timestamp: number;
}

export interface ReaderBlock {
  type: 'heading' | 'paragraph' | 'blockquote' | 'list' | 'code' | 'image';
  level?: number;
  text?: string;
  items?: string[];
  src?: string;
  alt?: string;
}

export interface PageMeta {
  title: string;
  description: string;
  favicon: string;
  siteName: string;
  author: string;
  charset: string;
  canonicalUrl: string;
  linkCount: number;
  imageCount: number;
}

export interface ReaderDocument {
  title: string;
  byline: string;
  siteName: string;
  description: string;
  readingTimeMin: number;
  wordCount: number;
  blocks: ReaderBlock[];
}

export interface PageDataResponse {
  finalUrl: string;
  status: number;
  statusText: string;
  contentType: string;
  byteLength: number;
  loadTimeMs: number;
  redirectCount: number;
  headers: Record<string, string>;
  meta: PageMeta;
  reader: ReaderDocument;
  rawSource: string;
  sourceTruncated: boolean;
}

export interface SearchResult {
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
}

export interface BrowserTab {
  id: string;
  url: string;
  title: string;
  favicon: string;
  history: string[];
  historyIndex: number;
  loading: boolean;
  error: string | null;
  pinned: boolean;
  renderMode: RenderMode;
  reloadNonce: number;
  pageData: PageDataResponse | null;
  pageDataLoading: boolean;
  pageDataError: string | null;
  consoleLogs: ConsoleEntry[];
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  folder: string;
  favicon?: string;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  visitedAt: number;
}

export interface BrowserSettings {
  theme: ThemePreference;
  defaultRenderMode: RenderMode;
  defaultViewport: ViewportSize;
  showBookmarksBar: boolean;
  homeUrl: string;
}
