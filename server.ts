import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 12000;
const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_SOURCE_CHARS = 160_000;
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface ReaderBlock {
  type: 'heading' | 'paragraph' | 'blockquote' | 'list' | 'code' | 'image';
  level?: number;
  text?: string;
  items?: string[];
  src?: string;
  alt?: string;
}

interface PageMeta {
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

interface FetchResult {
  finalUrl: string;
  status: number;
  statusText: string;
  contentType: string;
  headers: Record<string, string>;
  body: Buffer;
  loadTimeMs: number;
  redirectCount: number;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().split('%')[0];
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // fe80::/10 link-local
  }
  if (normalized.startsWith('ff')) return true; // multicast
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateIpv4(mapped);
    }
    return true;
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS web addresses are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URLs are not allowed.');
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    throw new Error('That port is not allowed for proxied browsing.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Access to local or internal hosts is blocked.');
  }

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) {
      throw new Error('Access to private or loopback IP addresses is blocked.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error(`Could not resolve domain: ${hostname}`);
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error('Target domain resolves to a restricted network address.');
    }
  }

  return parsed;
}

async function readBodyWithLimit(response: globalThis.Response, limitBytes: number): Promise<Buffer> {
  if (!response.body) {
    return Buffer.alloc(0);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > limitBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error('Page exceeded the maximum allowed size of 8 MB.');
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks);
}

async function safeFetch(initialUrl: string, acceptHeader?: string): Promise<FetchResult> {
  const start = Date.now();
  let currentUrl = initialUrl;
  let redirectCount = 0;

  while (redirectCount <= MAX_REDIRECTS) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: globalThis.Response;
    try {
      response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept:
            acceptHeader ||
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'identity',
          'Upgrade-Insecure-Requests': '1',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirect response did not specify a destination.');
      }
      redirectCount += 1;
      if (redirectCount > MAX_REDIRECTS) {
        throw new Error('Too many redirects while loading this page.');
      }
      currentUrl = new URL(location, safeUrl.toString()).toString();
      continue;
    }

    const body = await readBodyWithLimit(response, MAX_BODY_BYTES);
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower !== 'set-cookie') {
        headers[lower] = value;
      }
    });

    return {
      finalUrl: safeUrl.toString(),
      status: response.status,
      statusText: response.statusText || '',
      contentType: headers['content-type'] || 'application/octet-stream',
      headers,
      body,
      loadTimeMs: Date.now() - start,
      redirectCount,
    };
  }

  throw new Error('Exceeded maximum redirect count.');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveHttpUrl(raw: string | undefined, baseUrl: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(javascript|vbscript|data):/i.test(trimmed)) {
    return '';
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return '';
    }
    return resolved.toString();
  } catch {
    return '';
  }
}

function getAttr(tag: string, name: string): string {
  const regex = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`, 'i');
  const match = tag.match(regex);
  if (!match) return '';
  return decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? '').trim();
}

function extractPageMeta(html: string, finalUrl: string): PageMeta {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = titleMatch ? stripTags(titleMatch[1]) : '';
  let description = '';
  let siteName = '';
  let author = '';
  let favicon = '';
  let canonicalUrl = finalUrl;
  let charset = 'utf-8';

  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const charsetAttr = getAttr(tag, 'charset');
    if (charsetAttr) charset = charsetAttr;

    const name = getAttr(tag, 'name').toLowerCase();
    const property = getAttr(tag, 'property').toLowerCase();
    const content = getAttr(tag, 'content');

    if (!title && (property === 'og:title' || name === 'twitter:title') && content) {
      title = content;
    }
    if (!description && (name === 'description' || property === 'og:description' || name === 'twitter:description') && content) {
      description = content;
    }
    if (!siteName && property === 'og:site_name' && content) {
      siteName = content;
    }
    if (!author && (name === 'author' || property === 'article:author') && content) {
      author = content;
    }
  }

  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const rel = getAttr(tag, 'rel').toLowerCase();
    const href = getAttr(tag, 'href');
    if (!href) continue;
    if (!favicon && (rel.includes('icon') || rel === 'shortcut icon' || rel === 'apple-touch-icon')) {
      favicon = resolveHttpUrl(href, finalUrl);
    }
    if (rel === 'canonical') {
      const resolved = resolveHttpUrl(href, finalUrl);
      if (resolved) canonicalUrl = resolved;
    }
  }

  if (!favicon) {
    try {
      favicon = `${new URL(finalUrl).origin}/favicon.ico`;
    } catch {
      favicon = '';
    }
  }

  if (!title) {
    try {
      title = new URL(finalUrl).hostname.replace(/^www\./, '');
    } catch {
      title = finalUrl;
    }
  }

  const linkCount = (html.match(/<a\b[^>]*href=/gi) || []).length;
  const imageCount = (html.match(/<img\b[^>]*>/gi) || []).length;

  return {
    title: title.slice(0, 200),
    description: description.slice(0, 500),
    favicon,
    siteName: siteName.slice(0, 120),
    author: author.slice(0, 120),
    charset,
    canonicalUrl,
    linkCount,
    imageCount,
  };
}

function extractReaderContent(html: string, finalUrl: string, meta: PageMeta) {
  let cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const articleMatch = cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const bodyMatch = cleaned.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);

  let contentHtml = articleMatch?.[1] || mainMatch?.[1] || bodyMatch?.[1] || cleaned;
  contentHtml = contentHtml
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, '')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, '')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, '');

  const blocks: ReaderBlock[] = [];
  const blockRegex =
    /<(h[1-4]|p|blockquote|pre|ul|ol|figure)\b[^>]*>([\s\S]*?)<\/\1>|<img\b([^>]*)>/gi;

  let match: RegExpExecArray | null;
  let totalWords = 0;

  while ((match = blockRegex.exec(contentHtml)) !== null && blocks.length < 180) {
    const tag = (match[1] || '').toLowerCase();
    const inner = match[2] || '';
    const imgAttrs = match[3];

    if (imgAttrs) {
      const fakeTag = `<img ${imgAttrs}>`;
      const src = resolveHttpUrl(getAttr(fakeTag, 'src'), finalUrl);
      const alt = getAttr(fakeTag, 'alt');
      if (src && !/pixel|tracker|spacer|avatar|icon|badge|logo/i.test(src)) {
        blocks.push({ type: 'image', src, alt: alt || '' });
      }
      continue;
    }

    if (tag === 'figure') {
      const imgMatch = inner.match(/<img\b[^>]*>/i);
      if (imgMatch) {
        const src = resolveHttpUrl(getAttr(imgMatch[0], 'src'), finalUrl);
        const captionMatch = inner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i);
        const alt = captionMatch ? stripTags(captionMatch[1]) : getAttr(imgMatch[0], 'alt');
        if (src) blocks.push({ type: 'image', src, alt });
      }
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items: string[] = [];
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(inner)) !== null && items.length < 25) {
        const text = stripTags(liMatch[1]);
        if (text.length >= 2) {
          items.push(text);
          totalWords += text.split(/\s+/).length;
        }
      }
      if (items.length > 0) {
        blocks.push({ type: 'list', items });
      }
      continue;
    }

    if (tag === 'pre') {
      const codeText = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).trim();
      if (codeText.length > 0) {
        blocks.push({ type: 'code', text: codeText.slice(0, 4000) });
      }
      continue;
    }

    const text = stripTags(inner);
    if (!text) continue;

    if (tag.startsWith('h')) {
      const level = Number.parseInt(tag.slice(1), 10) || 2;
      if (text.length >= 2 && text.length <= 240) {
        blocks.push({ type: 'heading', level, text });
        totalWords += text.split(/\s+/).length;
      }
    } else if (tag === 'blockquote') {
      if (text.length >= 8) {
        blocks.push({ type: 'blockquote', text });
        totalWords += text.split(/\s+/).length;
      }
    } else if (tag === 'p') {
      if (text.length >= 18) {
        blocks.push({ type: 'paragraph', text });
        totalWords += text.split(/\s+/).length;
      }
    }
  }

  let siteName = meta.siteName;
  if (!siteName) {
    try {
      siteName = new URL(finalUrl).hostname.replace(/^www\./, '');
    } catch {
      siteName = '';
    }
  }

  return {
    title: meta.title,
    byline: meta.author,
    siteName,
    description: meta.description,
    readingTimeMin: Math.max(1, Math.round(totalWords / 220)),
    wordCount: totalWords,
    blocks,
  };
}

function buildBridgeScript(finalUrl: string, tabId: string): string {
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

  // Forward console output to inspector safely
  ['log', 'info', 'warn', 'error'].forEach(function (level) {
    var orig = console[level];
    if (typeof orig !== 'function') return;
    console[level] = function () {
      try {
        var parts = Array.prototype.slice.call(arguments).map(function (a) {
          if (typeof a === 'string') return a;
          try { return JSON.stringify(a); } catch (_) { return String(a); }
        });
        post('console', { level: level, message: parts.join(' ').slice(0, 500), timestamp: Date.now() });
      } catch (_) {}
      return orig.apply(console, arguments);
    };
  });

  window.addEventListener('error', function (ev) {
    if (ev && ev.message) {
      post('console', { level: 'error', message: String(ev.message).slice(0, 400), timestamp: Date.now() });
    }
  });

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

function rewriteHtmlForProxy(rawHtml: string, finalUrl: string, tabId: string): string {
  let html = rawHtml;

  // Strip framing/CSP meta tags so our sandboxed preview renders properly
  html = html.replace(
    /<meta\b[^>]*http-equiv\s*=\s*["']?(?:content-security-policy|content-security-policy-report-only|x-frame-options)["']?[^>]*>/gi,
    ''
  );
  // Strip existing base tags to avoid duplicate/conflicting bases
  html = html.replace(/<base\b[^>]*>/gi, '');

  const baseTag = `<base href="${escapeHtml(finalUrl)}">`;
  const bridge = buildBridgeScript(finalUrl, tabId);
  const headInjection = `${baseTag}\n${bridge}`;

  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (match) => `${match}\n${headInjection}`);
  } else if (/<html\b[^>]*>/i.test(html)) {
    html = html.replace(/<html\b[^>]*>/i, (match) => `${match}\n<head>${headInjection}</head>`);
  } else {
    html = `<!doctype html><html><head>${headInjection}</head><body>${html}</body></html>`;
  }

  return html;
}

function buildErrorHtml(targetUrl: string, message: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Unable to load page</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f7f8fa;
      color: #111827;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      padding: 24px;
      box-sizing: border-box;
    }
    .card {
      max-width: 480px;
      width: 100%;
      background: #ffffff;
      border: 1px solid #d8dce3;
      border-radius: 12px;
      padding: 28px;
    }
    h1 {
      font-size: 18px;
      margin: 0 0 8px 0;
      font-weight: 600;
    }
    p {
      margin: 0 0 12px 0;
      font-size: 14px;
      line-height: 1.55;
      color: #525c6a;
    }
    .url {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: #374151;
      background: #f1f3f6;
      padding: 8px 10px;
      border-radius: 6px;
      word-break: break-all;
      margin-bottom: 14px;
    }
    .hint {
      font-size: 12px;
      color: #6b7280;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>This page could not be loaded</h1>
    <p>${escapeHtml(message)}</p>
    <div class="url">${escapeHtml(targetUrl)}</div>
    <p class="hint">Try switching to Reader view, Direct frame mode, or checking the web address.</p>
  </div>
</body>
</html>`;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers for API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Health check so the client knows whether the server proxy is running
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'aperture-proxy' });
  });

  // Main proxy route for loading real websites inside sandboxed iframes
  app.get('/api/proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawTabId = typeof req.query.tabId === 'string' ? req.query.tabId : 'default';
    const tabId = /^[a-zA-Z0-9_-]{1,64}$/.test(rawTabId) ? rawTabId : 'default';

    if (!rawUrl) {
      res.status(400).type('html').send(buildErrorHtml('', 'Missing target URL parameter.'));
      return;
    }

    try {
      const result = await safeFetch(rawUrl);
      const isHtml =
        result.contentType.includes('text/html') || result.contentType.includes('application/xhtml+xml');

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Aperture-Final-Url', encodeURIComponent(result.finalUrl));
      res.setHeader('X-Aperture-Status', String(result.status));
      res.setHeader('X-Aperture-Load-Ms', String(result.loadTimeMs));

      if (isHtml) {
        const rawHtml = result.body.toString('utf8');
        const rewritten = rewriteHtmlForProxy(rawHtml, result.finalUrl, tabId);
        // Strip framing blockers so the sandboxed browser tab renders the page
        res.removeHeader('X-Frame-Options');
        res.removeHeader('Content-Security-Policy');
        res.status(result.status >= 400 ? 200 : result.status);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(rewritten);
        return;
      }

      res.status(result.status);
      res.setHeader('Content-Type', result.contentType);
      res.send(result.body);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.name === 'AbortError'
            ? 'The website took too long to respond.'
            : error.message
          : 'An unexpected network error occurred.';
      res.status(502).setHeader('Content-Type', 'text/html; charset=utf-8').send(buildErrorHtml(rawUrl, message));
    }
  });

  // Page metadata, HTTP headers, raw source, and structured Reader Mode endpoint
  app.get('/api/page-data', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing URL parameter.' });
      return;
    }

    try {
      const result = await safeFetch(rawUrl);
      const isHtml =
        result.contentType.includes('text/html') ||
        result.contentType.includes('application/xhtml+xml') ||
        result.contentType.includes('text/plain');

      const textBody = isHtml ? result.body.toString('utf8') : '';
      const meta = result.contentType.includes('html')
        ? extractPageMeta(textBody, result.finalUrl)
        : {
            title: new URL(result.finalUrl).pathname.split('/').pop() || result.finalUrl,
            description: `${result.contentType} resource`,
            favicon: `${new URL(result.finalUrl).origin}/favicon.ico`,
            siteName: new URL(result.finalUrl).hostname.replace(/^www\./, ''),
            author: '',
            charset: 'utf-8',
            canonicalUrl: result.finalUrl,
            linkCount: 0,
            imageCount: 0,
          };

      const reader = result.contentType.includes('html')
        ? extractReaderContent(textBody, result.finalUrl, meta)
        : {
            title: meta.title,
            byline: '',
            siteName: meta.siteName,
            description: meta.description,
            readingTimeMin: 1,
            wordCount: textBody.split(/\s+/).filter(Boolean).length,
            blocks: textBody
              ? [{ type: 'code' as const, text: textBody.slice(0, 8000) }]
              : [],
          };

      const sourceTruncated = textBody.length > MAX_SOURCE_CHARS;
      const rawSource = sourceTruncated ? textBody.slice(0, MAX_SOURCE_CHARS) : textBody;

      res.json({
        finalUrl: result.finalUrl,
        status: result.status,
        statusText: result.statusText,
        contentType: result.contentType,
        byteLength: result.body.byteLength,
        loadTimeMs: result.loadTimeMs,
        redirectCount: result.redirectCount,
        headers: result.headers,
        meta,
        reader,
        rawSource,
        sourceTruncated,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.name === 'AbortError'
            ? 'The website took too long to respond.'
            : error.message
          : 'Unable to fetch page details.';
      res.status(502).json({ error: message });
    }
  });

  // Real web search proxy via DuckDuckGo HTML endpoint
  app.get('/api/search', async (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) {
      res.status(400).json({ error: 'Search query cannot be empty.' });
      return;
    }

    const start = Date.now();
    try {
      const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      let response: globalThis.Response;
      try {
        response = await fetch(searchUrl, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'User-Agent': BROWSER_USER_AGENT,
            Accept: 'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
      } finally {
        clearTimeout(timer);
      }

      const html = await response.text();
      const results: Array<{ title: string; url: string; displayUrl: string; snippet: string }> = [];

      const blockRegex = /<div[^>]*class="[^"]*result__body[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
      const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i;
      const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/i;

      let match: RegExpExecArray | null;
      while ((match = blockRegex.exec(html)) !== null && results.length < 15) {
        const block = match[1];
        const linkMatch = block.match(linkRegex);
        if (!linkMatch) continue;

        let targetUrl = decodeHtmlEntities(linkMatch[1]);
        if (targetUrl.startsWith('//')) targetUrl = `https:${targetUrl}`;
        try {
          const u = new URL(targetUrl);
          if (u.hostname.includes('duckduckgo.com') && u.searchParams.has('uddg')) {
            targetUrl = u.searchParams.get('uddg') || targetUrl;
          }
        } catch {
          continue;
        }

        if (!/^https?:\/\//i.test(targetUrl)) continue;
        // Skip ad redirect links
        if (targetUrl.includes('duckduckgo.com/y.js')) continue;

        const title = stripTags(linkMatch[2]);
        const snipMatch = block.match(snippetRegex);
        const snippet = snipMatch ? stripTags(snipMatch[1] || snipMatch[2] || '') : '';

        let displayUrl = targetUrl;
        try {
          const parsed = new URL(targetUrl);
          displayUrl = `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname === '/' ? '' : parsed.pathname}`;
        } catch {
          // keep targetUrl
        }

        if (title) {
          results.push({ title, url: targetUrl, displayUrl, snippet });
        }
      }

      res.json({
        query,
        results,
        tookMs: Date.now() - start,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.name === 'AbortError'
            ? 'Search request timed out.'
            : error.message
          : 'Search is temporarily unavailable.';
      res.status(502).json({ error: message, query, results: [] });
    }
  });

  // Fallback for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aperture Browser server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
