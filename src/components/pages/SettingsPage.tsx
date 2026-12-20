import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import type {
  BrowserSettings,
  RenderMode,
  ThemePreference,
  ViewportSize,
} from '../../types';

interface SettingsPageProps {
  settings: BrowserSettings;
  onUpdateSettings: (patch: Partial<BrowserSettings>) => void;
  onClearHistory: () => void;
  onResetBookmarks: () => void;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  onClearHistory,
  onResetBookmarks,
}: SettingsPageProps) {
  const [homeDraft, setHomeDraft] = useState(settings.homeUrl);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveHome = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = homeDraft.trim() || 'aperture://newtab';
    onUpdateSettings({ homeUrl: cleaned });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="h-full w-full overflow-y-auto browser-scroll bg-[#F7F8FA] dark:bg-[#0B0E14] text-[#111827] dark:text-[#F0F3F6]">
      <div className="max-w-2xl mx-auto px-6 py-10 space-y-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-[13px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
            Preferences are saved locally in your browser.
          </p>
        </div>

        {/* Appearance */}
        <section className="rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] divide-y divide-[#E5E7EB] dark:divide-[#242B35]">
          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium">Appearance</h2>
              <p className="text-[12px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
                Choose light, dark, or match your system preference.
              </p>
            </div>
            <div className="flex items-center p-1 rounded-lg bg-[#F2F4F7] dark:bg-[#0D1117]">
              {(['light', 'dark', 'system'] as ThemePreference[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: opt })}
                  className={`px-3 py-1 rounded-md text-[12px] font-medium capitalize transition-colors ${
                    settings.theme === opt
                      ? 'bg-white dark:bg-[#262C36] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                      : 'text-[#525C6A] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium">Bookmarks bar</h2>
              <p className="text-[12px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
                Show quick bookmark shortcuts beneath the address bar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ showBookmarksBar: !settings.showBookmarksBar })}
              aria-pressed={settings.showBookmarksBar}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                settings.showBookmarksBar
                  ? 'bg-[#1D4ED8]'
                  : 'bg-[#CBD2DC] dark:bg-[#30363D]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                  settings.showBookmarksBar ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Browsing */}
        <section className="rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] divide-y divide-[#E5E7EB] dark:divide-[#242B35]">
          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium">Default loading mode</h2>
              <p className="text-[12px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
                Proxy mode allows sites that normally block embedded frames.
              </p>
            </div>
            <div className="flex items-center p-1 rounded-lg bg-[#F2F4F7] dark:bg-[#0D1117]">
              {(['proxy', 'direct', 'reader'] as RenderMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ defaultRenderMode: mode })}
                  className={`px-3 py-1 rounded-md text-[12px] font-medium capitalize transition-colors ${
                    settings.defaultRenderMode === mode
                      ? 'bg-white dark:bg-[#262C36] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                      : 'text-[#525C6A] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium">Default viewport</h2>
              <p className="text-[12px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
                Simulate desktop, tablet, or mobile screen widths.
              </p>
            </div>
            <div className="flex items-center p-1 rounded-lg bg-[#F2F4F7] dark:bg-[#0D1117]">
              {(['desktop', 'tablet', 'mobile'] as ViewportSize[]).map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => onUpdateSettings({ defaultViewport: vp })}
                  className={`px-3 py-1 rounded-md text-[12px] font-medium capitalize transition-colors ${
                    settings.defaultViewport === vp
                      ? 'bg-white dark:bg-[#262C36] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                      : 'text-[#525C6A] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
                  }`}
                >
                  {vp}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveHome} className="p-5 space-y-2.5">
            <div>
              <h2 className="text-[14px] font-medium">Home page</h2>
              <p className="text-[12px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
                Destination opened by the Home button.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={homeDraft}
                onChange={(e) => setHomeDraft(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#D8DCE3] dark:border-[#30363D] text-[13px] font-mono focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                className="flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium"
              >
                {savedNotice && <Check className="w-3.5 h-3.5" />}
                {savedNotice ? 'Saved' : 'Save'}
              </button>
            </div>
          </form>
        </section>

        {/* Data */}
        <section className="rounded-xl bg-white dark:bg-[#161B22] border border-[#E3E6EC] dark:border-[#242B35] divide-y divide-[#E5E7EB] dark:divide-[#242B35]">
          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium">Browsing history</h2>
              <p className="text-[12px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
                Remove all recorded URLs and timestamps from this browser.
              </p>
            </div>
            <button
              type="button"
              onClick={onClearHistory}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear history
            </button>
          </div>
          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[14px] font-medium">Reset default bookmarks</h2>
              <p className="text-[12px] text-[#525C6A] dark:text-[#8B949E] mt-0.5">
                Restore the starter set of bookmarks in the toolbar.
              </p>
            </div>
            <button
              type="button"
              onClick={onResetBookmarks}
              className="h-8 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[12px] font-medium hover:bg-[#F3F4F6] dark:hover:bg-[#222831]"
            >
              Restore defaults
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
