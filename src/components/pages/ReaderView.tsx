import { useState } from 'react';
import { Globe, Loader2, Minus, Plus } from 'lucide-react';
import type { PageDataResponse } from '../../types';

interface ReaderViewProps {
  url: string;
  pageData: PageDataResponse | null;
  loading: boolean;
  error: string | null;
  onExitReader: () => void;
  onRetry: () => void;
}

export function ReaderView({
  url,
  pageData,
  loading,
  error,
  onExitReader,
  onRetry,
}: ReaderViewProps) {
  const [fontSize, setFontSize] = useState(17);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-[#FAF9F6] dark:bg-[#0D1117] text-[#525C6A] dark:text-[#8B949E]">
        <div className="flex items-center gap-2.5 text-[14px]">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          Preparing readable view...
        </div>
      </div>
    );
  }

  if (error || !pageData) {
    return (
      <div className="h-full flex items-center justify-center bg-[#FAF9F6] dark:bg-[#0D1117] p-6">
        <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-[#161B22] border border-[#D8DCE3] dark:border-[#242B35]">
          <h2 className="text-[16px] font-semibold text-[#111827] dark:text-[#F0F3F6] mb-1.5">
            Reader view unavailable
          </h2>
          <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] mb-4">
            {error || 'Could not extract readable content from this address.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="h-8 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={onExitReader}
              className="h-8 px-3.5 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#222831]"
            >
              Switch to web view
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { reader } = pageData;

  return (
    <div className="h-full w-full overflow-y-auto browser-scroll bg-[#FAF9F6] dark:bg-[#0D1117] text-[#1A1A1A] dark:text-[#E6EDF3]">
      {/* Quiet top bar */}
      <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-2.5 bg-[#FAF9F6]/90 dark:bg-[#0D1117]/90 backdrop-blur border-b border-[#E5E3DD] dark:border-[#242B35]">
        <div className="flex items-center gap-2 text-[12px] text-[#64748B] dark:text-[#8B949E] min-w-0 truncate">
          <span className="font-medium text-[#374151] dark:text-[#C9D1D9] truncate">
            {reader.siteName || url}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums shrink-0">{reader.readingTimeMin} min read</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-md border border-[#D8D6CF] dark:border-[#30363D] overflow-hidden">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(14, s - 1))}
              aria-label="Decrease font size"
              className="w-7 h-7 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="px-2 text-[11px] font-mono tabular-nums">{fontSize}px</span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(24, s + 1))}
              aria-label="Increase font size"
              className="w-7 h-7 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <button
            type="button"
            onClick={onExitReader}
            className="flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[12px] font-medium border border-[#D8D6CF] dark:border-[#30363D] hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            Web view
          </button>
        </div>
      </div>

      {/* Article container */}
      <article className="max-w-[68ch] mx-auto px-6 py-12">
        <header className="mb-10 pb-6 border-b border-[#E5E3DD] dark:border-[#242B35]">
          <h1 className="text-3xl font-semibold tracking-tight leading-tight text-balance mb-3">
            {reader.title}
          </h1>
          {reader.description && (
            <p className="text-[16px] leading-relaxed text-[#525C6A] dark:text-[#9CA3AF] mb-4">
              {reader.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#64748B] dark:text-[#8B949E]">
            {reader.byline && (
              <>
                <span>{reader.byline}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{reader.siteName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{reader.wordCount} words</span>
          </div>
        </header>

        <div className="space-y-5" style={{ fontSize: `${fontSize}px`, lineHeight: 1.7 }}>
          {reader.blocks.length === 0 ? (
            <p className="text-[#525C6A] dark:text-[#8B949E]">
              This page doesn’t contain long-form article text. Switch back to Web view to browse the full layout.
            </p>
          ) : (
            reader.blocks.map((block, index) => {
              if (block.type === 'heading') {
                if (block.level === 1 || block.level === 2) {
                  return (
                    <h2 key={index} className="text-[1.35em] font-semibold tracking-tight pt-4 leading-snug">
                      {block.text}
                    </h2>
                  );
                }
                return (
                  <h3 key={index} className="text-[1.15em] font-semibold pt-2 leading-snug">
                    {block.text}
                  </h3>
                );
              }
              if (block.type === 'blockquote') {
                return (
                  <blockquote
                    key={index}
                    className="px-5 py-3.5 rounded-lg bg-[#F1EFE9] dark:bg-[#161B22] italic text-[#374151] dark:text-[#C9D1D9]"
                  >
                    {block.text}
                  </blockquote>
                );
              }
              if (block.type === 'list' && block.items) {
                return (
                  <ul key={index} className="list-disc pl-6 space-y-2">
                    {block.items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                );
              }
              if (block.type === 'code') {
                return (
                  <pre
                    key={index}
                    className="p-4 rounded-lg bg-[#161B22] text-[#E6EDF3] text-[13px] font-mono overflow-x-auto leading-relaxed"
                  >
                    <code>{block.text}</code>
                  </pre>
                );
              }
              if (block.type === 'image' && block.src) {
                return (
                  <figure key={index} className="my-6">
                    <img
                      src={block.src}
                      alt={block.alt || ''}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto rounded-lg border border-[#E5E3DD] dark:border-[#242B35]"
                    />
                    {block.alt && (
                      <figcaption className="mt-2 text-[12px] text-[#64748B] dark:text-[#8B949E]">
                        {block.alt}
                      </figcaption>
                    )}
                  </figure>
                );
              }
              return <p key={index}>{block.text}</p>;
            })
          )}
        </div>
      </article>
    </div>
  );
}
