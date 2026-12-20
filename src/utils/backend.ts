import type { PageDataResponse, PageMeta, ReaderBlock, SearchResult } from '../types';

let cachedBackendAvailable: boolean | null = null;
let detectionPromise: Promise<boolean> | null = null;

/**
 * Probes `/api/health` to determine whether the Aperture Express proxy server is running.
 * Returns `false` when deployed on static hosts such as GitHub Pages, Netlify, or S3.
 */
export async function detectBackend(): Promise<boolean> {
  if (cachedBackendAvailable !== null) return cachedBackendAvailable;
  if (detectionPromise) return detectionPromise;

  detectionPromise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        cachedBackendAvailable = false;
        return false;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        cachedBackendAvailable = false;
        return false;
      }
      const data = await res.json();
      cachedBackendAvailable = Boolean(data && data.ok === true && data.service === 'aperture-proxy');
      return cachedBackendAvailable;
    } catch {
      cachedBackendAvailable = false;
      return false;
    } finally {
      window.clearTimeout(timer);
      detectionPromise = null;
    }
  })();

  return detectionPromise;
}

export function isBackendKnownAvailable(): boolean | null {
  return cachedBackendAvailable;
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildClientBridgeScript(finalUrl: string, tabId: string): string {
  const safeFinalUrl = JSON.stringify(finalUrl).replace(/</g, '\\u003c');
  const safeTabId = JSON.stringify(tabId).replace(/</g, '\\u003c');

  return `<script data-aperture-bridge="1">
(function () {
  var BASE_URL = ${safeFinalUrl};
  var TAB_ID = ${safeTabId};

  function post(type, payload) {
    try {
      window.parent.postMessage(Object.assign({ source: 'aperture-proxy', tabId: TAB_ID, type: type }, payload), '*');
    } catch (_) {}
  }

  function resolveUrl(href) {
    if (!href) return '';
    try {
      var u = new URL(href, BASE_URL);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
      return '';
    } catch (_) {
      return '';
    }
  }

  function getFavicon() {
    var icon = document.querySelector('link[rel~="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]');
    if (icon && icon.getAttribute('href')) {
      return resolveUrl(icon.getAttribute('href'));
    }
    try {
      return new URL(BASE_URL).origin + '/favicon.ico';
    } catch (_) {
      return '';
    }
  }

  function sendMeta() {
    post('meta', {
      url: BASE_URL,
      title: document.title || '',
      favicon: getFavicon()
    });
  }

  document.addEventListener('click', function (ev) {
    var target = ev.target;
    while (target && target.tagName !== 'A' && target !== document.body) {
      target = target.parentElement;
    }
    if (!target || target.tagName !== 'A') return;
    var rawHref = target.getAttribute('href');
    if (!rawHref) return;

    if (rawHref.startsWith('#')) {
      var hashId = rawHref.slice(1);
      if (!hashId) {
        ev.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      var el = document.getElementById(hashId) || document.getElementsByName(hashId)[0];
      if (el) {
        ev.preventDefault();
        el.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    var resolved = resolveUrl(rawHref);
    if (!resolved) {
      if (/^mailto:|^tel:/i.test(rawHref)) return;
      ev.preventDefault();
      return;
    }

    ev.preventDefault();
    var openInNewTab = ev.metaKey || ev.ctrlKey || ev.button === 1 || target.getAttribute('target') === '_blank';
    post('navigate', { url: resolved, newTab: !!openInNewTab });
  }, true);

  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'get').toLowerCase();
    if (method !== 'get') return;
    var actionRaw = form.getAttribute('action') || BASE_URL;
    var resolved = resolveUrl(actionRaw);
    if (!resolved) return;
    try {
      var targetUrl = new URL(resolved);
      var data = new FormData(form);
      data.forEach(function (val, key) {
        if (typeof val === 'string') targetUrl.searchParams.set(key, val);
      });
      ev.preventDefault();
      post('navigate', { url: targetUrl.toString(), newTab: false });
    } catch (_) {}
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', sendMeta);
  } else {
    sendMeta();
  }
  window.addEventListener('load', function () {
    sendMeta();
    post('ready', { url: BASE_URL });
  });
})();
</script>`;
}

export function rewriteHtmlForSrcDoc(rawHtml: string, finalUrl: string, tabId: string): string {
  let html = rawHtml
    .replace(
      /<meta\b[^>]*http-equiv\s*=\s*["']?(?:content-security-policy|content-security-policy-report-only|x-frame-options)["']?[^>]*>/gi,
      ''
    )
    .replace(/<base\b[^>]*>/gi, '');

  const injection = `<base href="${escapeHtmlAttr(finalUrl)}">\n${buildClientBridgeScript(finalUrl, tabId)}`;

  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (m) => `${m}\n${injection}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (m) => `${m}\n<head>${injection}</head>`);
  }
  return `<!doctype html><html><head>${injection}</head><body>${html}</body></html>`;
}

function getWikipediaRestHtmlUrl(targetUrl: string): string | null {
  try {
    const parsed = new URL(targetUrl);
    const hostMatch = parsed.hostname.match(/^([a-z]{2,3})\.(?:m\.)?wikipedia\.org$/i);
    if (!hostMatch) return null;
    const lang = hostMatch[1].toLowerCase();
    if (parsed.pathname.startsWith('/wiki/')) {
      const title = parsed.pathname.slice('/wiki/'.length);
      if (title) {
        return `https://${lang}.wikipedia.org/api/rest_v1/page/html/${title}`;
      }
    }
    return `https://${lang}.wikipedia.org/api/rest_v1/page/html/Main_Page`;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, mode: 'cors' });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fetches external HTML directly in the browser when hosted statically (e.g. GitHub Pages).
 * Tries CORS-native Wikipedia REST API first, then public CORS relays in sequence.
 */
export async function fetchExternalHtmlStatic(
  targetUrl: string
): Promise<{ html: string; finalUrl: string; loadTimeMs: number }> {
  const start = Date.now();
  const attempts: Array<() => Promise<{ html: string; finalUrl: string }>> = [];

  const wikiApiUrl = getWikipediaRestHtmlUrl(targetUrl);
  if (wikiApiUrl) {
    attempts.push(async () => {
      const res = await fetchWithTimeout(wikiApiUrl, 8000);
      if (!res.ok) throw new Error(`Wikipedia API returned ${res.status}`);
      const html = await res.text();
      return { html, finalUrl: targetUrl };
    });
  }

  // Public CORS relay 1: allorigins.win JSON endpoint
  attempts.push(async () => {
    const res = await fetchWithTimeout(
      `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`,
      9000
    );
    if (!res.ok) throw new Error(`Relay returned HTTP ${res.status}`);
    const json = await res.json();
    if (!json || typeof json.contents !== 'string' || !json.contents.trim()) {
      throw new Error('Empty response from relay');
    }
    return {
      html: json.contents,
      finalUrl:
        json.status && typeof json.status.url === 'string' && /^https?:\/\//i.test(json.status.url)
          ? json.status.url
          : targetUrl,
    };
  });

  // Public CORS relay 2: codetabs proxy
  attempts.push(async () => {
    const res = await fetchWithTimeout(
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`,
      9000
    );
    if (!res.ok) throw new Error(`Relay returned HTTP ${res.status}`);
    const html = await res.text();
    if (!html.trim()) throw new Error('Empty response from relay');
    return { html, finalUrl: targetUrl };
  });

  let lastError: Error | null = null;
  for (const runAttempt of attempts) {
    try {
      const result = await runAttempt();
      return { ...result, loadTimeMs: Date.now() - start };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Network request failed');
    }
  }

  throw lastError || new Error('Unable to fetch this site in static mode.');
}

function resolveClientUrl(raw: string | null, baseUrl: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(javascript|vbscript|data):/i.test(trimmed)) return '';
  try {
    const u = new URL(trimmed, baseUrl);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

export function parseHtmlToPageData(
  rawHtml: string,
  finalUrl: string,
  loadTimeMs: number
): PageDataResponse {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  let hostTitle = finalUrl;
  try {
    hostTitle = new URL(finalUrl).hostname.replace(/^www\./, '');
  } catch {
    // keep finalUrl
  }

  const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
  const title = (doc.title || ogTitle || hostTitle).trim().slice(0, 200);
  const description = (
    doc.querySelector('meta[name="description"]')?.getAttribute('content') ||
    doc.querySelector('meta[property="og:description"]')?.getAttribute('content') ||
    ''
  )
    .trim()
    .slice(0, 500);
  const siteName = (
    doc.querySelector('meta[property="og:site_name"]')?.getAttribute('content') || hostTitle
  ).trim();
  const author = (
    doc.querySelector('meta[name="author"]')?.getAttribute('content') || ''
  ).trim();
  const iconHref =
    doc.querySelector('link[rel~="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]')?.getAttribute('href') ||
    '';
  let favicon = resolveClientUrl(iconHref, finalUrl);
  if (!favicon) {
    try {
      favicon = `${new URL(finalUrl).origin}/favicon.ico`;
    } catch {
      favicon = '';
    }
  }
  const canonicalHref = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
  const canonicalUrl = resolveClientUrl(canonicalHref, finalUrl) || finalUrl;

  const meta: PageMeta = {
    title,
    description,
    favicon,
    siteName,
    author,
    charset: doc.characterSet || 'utf-8',
    canonicalUrl,
    linkCount: doc.querySelectorAll('a[href]').length,
    imageCount: doc.querySelectorAll('img').length,
  };

  // Extract reader blocks using real DOM (safe, zero raw HTML injection)
  const container =
    doc.querySelector('article') || doc.querySelector('main') || doc.body || doc.documentElement;
  const blocks: ReaderBlock[] = [];
  let totalWords = 0;

  if (container) {
    const nodes = container.querySelectorAll('h1, h2, h3, h4, p, blockquote, pre, ul, ol, img');
    for (const node of Array.from(nodes)) {
      if (blocks.length >= 160) break;
      if (node.closest('nav, aside, footer, header, script, style, noscript')) continue;
      const tag = node.tagName.toLowerCase();

      if (tag === 'img') {
        const src = resolveClientUrl(node.getAttribute('src'), finalUrl);
        if (src && !/pixel|tracker|spacer|avatar|icon|badge|logo/i.test(src)) {
          blocks.push({ type: 'image', src, alt: node.getAttribute('alt') || '' });
        }
        continue;
      }

      if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(node.querySelectorAll(':scope > li'))
          .map((li) => (li.textContent || '').replace(/\s+/g, ' ').trim())
          .filter((t) => t.length >= 2)
          .slice(0, 25);
        if (items.length > 0) {
          blocks.push({ type: 'list', items });
          totalWords += items.join(' ').split(/\s+/).length;
        }
        continue;
      }

      if (tag === 'pre') {
        const text = (node.textContent || '').trim();
        if (text) blocks.push({ type: 'code', text: text.slice(0, 4000) });
        continue;
      }

      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;

      if (tag.startsWith('h')) {
        const level = Number.parseInt(tag.slice(1), 10) || 2;
        if (text.length <= 240) {
          blocks.push({ type: 'heading', level, text });
          totalWords += text.split(/\s+/).length;
        }
      } else if (tag === 'blockquote' && text.length >= 8) {
        blocks.push({ type: 'blockquote', text });
        totalWords += text.split(/\s+/).length;
      } else if (tag === 'p' && text.length >= 18) {
        blocks.push({ type: 'paragraph', text });
        totalWords += text.split(/\s+/).length;
      }
    }
  }

  const MAX_SOURCE = 160_000;
  const sourceTruncated = rawHtml.length > MAX_SOURCE;

  return {
    finalUrl,
    status: 200,
    statusText: 'OK',
    contentType: 'text/html; charset=utf-8',
    byteLength: rawHtml.length,
    loadTimeMs,
    redirectCount: 0,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'x-aperture-mode': 'static-relay',
    },
    meta,
    reader: {
      title,
      byline: author,
      siteName,
      description,
      readingTimeMin: Math.max(1, Math.round(totalWords / 220)),
      wordCount: totalWords,
      blocks,
    },
    rawSource: sourceTruncated ? rawHtml.slice(0, MAX_SOURCE) : rawHtml,
    sourceTruncated,
  };
}

/**
 * Fetches page metadata + reader blocks using the Express backend when available,
 * or client-side CORS fallback when deployed statically.
 */
export async function fetchPageDataSmart(
  targetUrl: string
): Promise<{ data: PageDataResponse; html?: string; mode: 'server' | 'static' }> {
  const hasBackend = await detectBackend();

  if (hasBackend) {
    const res = await fetch(`/api/page-data?url=${encodeURIComponent(targetUrl)}`);
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load page details.');
      return { data: json as PageDataResponse, mode: 'server' };
    }
    // Unexpected non-JSON (e.g. static host 404 fallback)
    cachedBackendAvailable = false;
  }

  const fetched = await fetchExternalHtmlStatic(targetUrl);
  const data = parseHtmlToPageData(fetched.html, fetched.finalUrl, fetched.loadTimeMs);
  return { data, html: fetched.html, mode: 'static' };
}

/**
 * Searches the web using `/api/search` when the Express server is running,
 * falling back to CORS-enabled Wikipedia Search + DuckDuckGo Instant Answers on static hosts.
 */
export async function searchWebSmart(
  query: string
): Promise<{ query: string; results: SearchResult[]; tookMs: number; source: 'server' | 'static' }> {
  const hasBackend = await detectBackend();
  const start = Date.now();

  if (hasBackend) {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Search failed.');
      return {
        query,
        results: Array.isArray(json.results) ? json.results : [],
        tookMs: typeof json.tookMs === 'number' ? json.tookMs : Date.now() - start,
        source: 'server',
      };
    }
    cachedBackendAvailable = false;
  }

  const results: SearchResult[] = [];

  // DuckDuckGo Instant Answer API (CORS enabled)
  try {
    const ddgRes = await fetchWithTimeout(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      6000
    );
    if (ddgRes.ok) {
      const ddg = await ddgRes.json();
      if (ddg.AbstractText && ddg.AbstractURL) {
        results.push({
          title: ddg.Heading || query,
          url: ddg.AbstractURL,
          displayUrl: ddg.AbstractSource || ddg.AbstractURL,
          snippet: ddg.AbstractText,
        });
      }
      if (Array.isArray(ddg.RelatedTopics)) {
        for (const topic of ddg.RelatedTopics.slice(0, 6)) {
          if (topic && topic.Text && topic.FirstURL) {
            let displayUrl = topic.FirstURL;
            try {
              displayUrl = new URL(topic.FirstURL).hostname.replace(/^www\./, '');
            } catch {
              // keep raw
            }
            results.push({
              title: topic.Text.split(' - ')[0].slice(0, 80),
              url: topic.FirstURL,
              displayUrl,
              snippet: topic.Text,
            });
          }
        }
      }
    }
  } catch {
    // ignore DDG instant answer error
  }

  // Wikipedia OpenSearch & Search API (CORS enabled with origin=*)
  try {
    const wikiRes = await fetchWithTimeout(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=10&format=json&origin=*`,
      7000
    );
    if (wikiRes.ok) {
      const wiki = await wikiRes.json();
      const hits = wiki?.query?.search;
      if (Array.isArray(hits)) {
        for (const hit of hits) {
          const title = String(hit.title || '');
          const snippet = String(hit.snippet || '').replace(/<[^>]+>/g, '');
          const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
          results.push({
            title,
            url,
            displayUrl: `en.wikipedia.org/wiki/${title.replace(/\s+/g, '_')}`,
            snippet,
          });
        }
      }
    }
  } catch {
    // ignore wiki search error
  }

  return {
    query,
    results,
    tookMs: Date.now() - start,
    source: 'static',
  };
}
