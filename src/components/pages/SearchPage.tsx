import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import type { SearchResult } from '../../types';

interface SearchPageProps {
  query: string;
  onNavigate: (url: string, newTab?: boolean) => void;
}

export function SearchPage({ query, onNavigate }: SearchPageProps) {
  const [input, setInput] = useState(query);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [tookMs, setTookMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInput(query);
  }, [query]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/search?q=${encodeURIComponent(query.trim())}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Search failed');
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setResults(Array.isArray(data.results) ? data.results : []);
        setTookMs(typeof data.tookMs === 'number' ? data.tookMs : null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load search results.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [query]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onNavigate(`aperture://search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="h-full w-full overflow-y-auto browser-scroll bg-white dark:bg-[#0B0E14] text-[#111827] dark:text-[#F0F3F6]">
      <div className="max-w-3xl mx-auto px-6 py-8">
        {/* Search header */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 mb-6">
          <div className="flex items-center flex-1 gap-2.5 h-10 px-3.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#2A313C] focus-within:border-blue-600 dark:focus-within:border-blue-500">
            <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Search the web..."
              className="flex-1 bg-transparent text-[14px] text-[#111827] dark:text-[#F0F3F6] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium transition-colors whitespace-nowrap"
          >
            Search
          </button>
        </form>

        {/* Results summary */}
        {!loading && !error && query.trim() && (
          <div className="flex items-center gap-2 text-[12px] text-[#64748B] dark:text-[#8B949E] mb-6 tabular-nums">
            <span>{results.length} results</span>
            {tookMs !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>{(tookMs / 1000).toFixed(2)} seconds</span>
              </>
            )}
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="flex items-center gap-2.5 py-12 text-[14px] text-[#525C6A] dark:text-[#8B949E]">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Searching for “{query}”...
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <div className="p-5 rounded-xl bg-[#F7F8FA] dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#242B35]">
            <p className="text-[14px] font-medium text-[#111827] dark:text-[#F0F3F6] mb-1">
              Search couldn’t complete
            </p>
            <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] mb-4">{error}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate(`https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(query)}`)}
                className="h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium"
              >
                Search Wikipedia instead
              </button>
              <button
                type="button"
                onClick={() => onNavigate(`https://duckduckgo.com/?q=${encodeURIComponent(query)}`)}
                className="h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium hover:bg-[#ECEFF3] dark:hover:bg-[#222831]"
              >
                Open DuckDuckGo directly
              </button>
            </div>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && results.length === 0 && query.trim() && (
          <div className="py-12">
            <p className="text-[15px] font-medium text-[#111827] dark:text-[#F0F3F6] mb-1">
              No results found for “{query}”
            </p>
            <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] mb-4">
              Try different keywords, or enter a full web address like <span className="font-mono">wikipedia.org</span>.
            </p>
            <button
              type="button"
              onClick={() => onNavigate(`https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(query)}`)}
              className="h-8 px-3.5 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[13px] font-medium hover:bg-[#F3F4F6] dark:hover:bg-[#1C2128]"
            >
              Try Wikipedia search
            </button>
          </div>
        )}

        {/* Results list */}
        {!loading && !error && results.length > 0 && (
          <div className="space-y-6">
            {results.map((result, idx) => (
              <article key={`${result.url}-${idx}`} className="group">
                <div className="flex items-center gap-2 text-[12px] text-[#525C6A] dark:text-[#8B949E] mb-0.5 truncate">
                  <span className="font-mono truncate">{result.displayUrl}</span>
                </div>
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={(event) => onNavigate(result.url, event.metaKey || event.ctrlKey)}
                    className="text-left text-[17px] font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline leading-snug"
                  >
                    {result.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(result.url, true)}
                    title="Open in new tab"
                    aria-label={`Open ${result.title} in new tab`}
                    className="mt-1 p-1 rounded opacity-0 group-hover:opacity-100 text-[#64748B] hover:bg-[#F3F4F6] dark:hover:bg-[#1C2128] transition-all shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
                {result.snippet && (
                  <p className="mt-1 text-[13px] leading-relaxed text-[#374151] dark:text-[#B1BAC4] max-w-[68ch]">
                    {result.snippet}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
