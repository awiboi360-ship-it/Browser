import { useEffect, useRef, useState } from 'react';
import { Copy, Pin, PinOff, Plus, RotateCcw, X } from 'lucide-react';
import type { BrowserTab } from '../types';
import { TabFavicon } from './TabFavicon';

interface TabStripProps {
  tabs: BrowserTab[];
  activeTabId: string;
  secondaryTabId?: string | null;
  compact?: boolean;
  canReopenClosed?: boolean;
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
  onDuplicateTab?: (tabId: string) => void;
  onTogglePinTab?: (tabId: string) => void;
  onCloseOtherTabs?: (tabId: string) => void;
  onReopenClosed?: () => void;
}

export function TabStrip({
  tabs,
  activeTabId,
  secondaryTabId = null,
  compact = false,
  canReopenClosed = false,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onDuplicateTab,
  onTogglePinTab,
  onCloseOtherTabs,
  onReopenClosed,
}: TabStripProps) {
  const [contextMenu, setContextMenu] = useState<{
    tabId: string;
    x: number;
    y: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu]);

  const sortedTabs = [...tabs].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const menuTab = contextMenu ? tabs.find((t) => t.id === contextMenu.tabId) : null;

  return (
    <div
      className={`flex items-end bg-[#E3E6EC] dark:bg-[#0E1116] border-b border-[#CFD4DE] dark:border-[#242B35] select-none ${
        compact ? 'h-9 px-2 pt-1.5 gap-1' : 'h-10 px-2.5 pt-1.5 gap-1.5'
      }`}
      role="tablist"
      aria-label="Browser tabs"
    >
      {/* Window traffic markers in nested view only for spatial distinction */}
      {compact && (
        <div className="flex items-center gap-1.5 px-1.5 pb-2 shrink-0" aria-hidden="true">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D1D5DB] dark:bg-[#30363D]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D1D5DB] dark:bg-[#30363D]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D1D5DB] dark:bg-[#30363D]" />
        </div>
      )}

      {/* Brand mark on outer browser */}
      {!compact && (
        <div className="flex items-center gap-2 px-2 pb-2 shrink-0">
          <span className="text-[13px] font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F6] whitespace-nowrap">
            Aperture
          </span>
        </div>
      )}

      {/* Scrollable tab items */}
      <div className="flex items-end flex-1 min-w-0 gap-1 overflow-x-auto no-scrollbar">
        {sortedTabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isSecondary = tab.id === secondaryTabId && secondaryTabId !== activeTabId;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              title={tab.title || tab.url}
              onClick={() => onSelectTab(tab.id)}
              onAuxClick={(event) => {
                if (event.button === 1 && !tab.pinned) {
                  event.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onContextMenu={(event) => {
                if (!onDuplicateTab && !onTogglePinTab && !onCloseOtherTabs) return;
                event.preventDefault();
                setContextMenu({
                  tabId: tab.id,
                  x: Math.min(event.clientX, window.innerWidth - 200),
                  y: Math.min(event.clientY, window.innerHeight - 200),
                });
              }}
              className={`group relative flex items-center gap-2 transition-colors duration-150 cursor-pointer shrink-0 ${
                tab.pinned
                  ? 'w-9 justify-center px-0'
                  : compact
                    ? 'min-w-[110px] max-w-[180px] flex-1 px-2.5'
                    : 'min-w-[128px] max-w-[220px] flex-1 px-3'
              } ${compact ? 'h-[30px]' : 'h-[34px]'} rounded-t-lg border-t border-x ${
                isActive
                  ? 'bg-white dark:bg-[#161B22] border-[#CFD4DE] dark:border-[#242B35] text-[#111827] dark:text-[#F0F3F6] -mb-px z-10'
                  : isSecondary
                    ? 'bg-[#EEF2F8] dark:bg-[#131820] border-[#C5CEDD] dark:border-[#2D3644] text-[#1E293B] dark:text-[#D0D7DE] hover:bg-[#F5F7FA] dark:hover:bg-[#19202A]'
                    : 'bg-transparent border-transparent text-[#525C6A] dark:text-[#8B949E] hover:bg-[#D8DCE4]/70 dark:hover:bg-[#1C222B] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
              }`}
            >
              <TabFavicon
                url={tab.url}
                favicon={tab.favicon}
                loading={tab.loading}
                className="w-3.5 h-3.5"
              />

              {!tab.pinned && (
                <span className="flex-1 min-w-0 truncate text-[12px] font-medium whitespace-nowrap">
                  {tab.title || 'New Tab'}
                </span>
              )}

              {!tab.pinned && (
                <button
                  type="button"
                  aria-label={`Close tab ${tab.title || 'New Tab'}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className={`flex items-center justify-center w-5 h-5 rounded-md transition-colors shrink-0 ${
                    isActive
                      ? 'text-[#64748B] hover:bg-[#EAECEF] hover:text-[#111827] dark:text-[#8B949E] dark:hover:bg-[#272E38] dark:hover:text-[#F0F3F6]'
                      : 'opacity-0 group-hover:opacity-100 text-[#64748B] hover:bg-[#CBD2DC] hover:text-[#111827] dark:text-[#8B949E] dark:hover:bg-[#2D3542] dark:hover:text-[#F0F3F6]'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onNewTab}
          title="New tab (Ctrl+T)"
          aria-label="Open new tab"
          className={`flex items-center justify-center shrink-0 rounded-md text-[#525C6A] dark:text-[#8B949E] hover:bg-[#D5DAE3] dark:hover:bg-[#1E252F] hover:text-[#111827] dark:hover:text-[#F0F3F6] transition-colors ${
            compact ? 'w-7 h-7 mb-0.5' : 'w-7 h-7 mb-1'
          }`}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Tab context menu */}
      {contextMenu && menuTab && (
        <div
          ref={menuRef}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-48 py-1 rounded-lg bg-white dark:bg-[#1C2128] border border-[#D8DCE3] dark:border-[#30363D] shadow-lg text-[13px]"
          role="menu"
        >
          {onDuplicateTab && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onDuplicateTab(menuTab.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
            >
              <Copy className="w-3.5 h-3.5 text-[#64748B]" />
              Duplicate tab
            </button>
          )}
          {onTogglePinTab && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onTogglePinTab(menuTab.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
            >
              {menuTab.pinned ? (
                <>
                  <PinOff className="w-3.5 h-3.5 text-[#64748B]" />
                  Unpin tab
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5 text-[#64748B]" />
                  Pin tab
                </>
              )}
            </button>
          )}
          {canReopenClosed && onReopenClosed && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onReopenClosed();
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#64748B]" />
              Reopen closed tab
            </button>
          )}
          <div className="my-1 border-t border-[#E5E7EB] dark:border-[#30363D]" />
          {onCloseOtherTabs && tabs.length > 1 && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseOtherTabs(menuTab.id);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#262C36]"
            >
              Close other tabs
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseTab(menuTab.id);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <X className="w-3.5 h-3.5" />
            Close tab
          </button>
        </div>
      )}
    </div>
  );
}
