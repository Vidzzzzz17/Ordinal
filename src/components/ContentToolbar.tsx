import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Home,
  Bookmark,
  Ellipsis,
  Download,
  Globe,
  Lock,
  RotateCw,
  Search,
  Settings2,
  ShieldCheck,
  ShieldOff,
  Volume2,
  VolumeX,
  Sparkles,
  X,
} from "lucide-react";
import type { HistoryEntry, SiteProtectionState, Tab } from "../types";
import { classifyInput, displayUrl, hostOf, searchUrl } from "../lib/util";
import { Favicon, IconButton, Kbd, modKey, useDismiss } from "./ui";

interface ContentToolbarProps {
  tab: Tab;
  privateMode: boolean;
  searchEngine: string;
  history: HistoryEntry[];
  focusToken: number;
  siteProtection: SiteProtectionState | null;
  onToggleSiteProtection: () => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onHome: () => void;
  homepageAvailable: boolean;
  onStop: () => void;
  onNavigate: (url: string) => void;
  onAsk: (text: string) => void;
  onAskPage: () => void;
  onOpenSettings: () => void;
  onNewPrivate: () => void;
  onOpenDownloads: () => void;
  onOpenWhatsNew: () => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onToggleMute: () => void;
}

export function ContentToolbar({
  tab,
  privateMode,
  searchEngine,
  history,
  focusToken,
  siteProtection,
  onToggleSiteProtection,
  onBack,
  onForward,
  onReload,
  onHome,
  homepageAvailable,
  onStop,
  onNavigate,
  onAsk,
  onAskPage,
  onOpenSettings,
  onNewPrivate,
  onOpenDownloads,
  onOpenWhatsNew,
  isBookmarked,
  onToggleBookmark,
  onToggleMute,
}: ContentToolbarProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useDismiss(menuRef, menuOpen, () => setMenuOpen(false));

  return (
    <div className="content-toolbar">
      <div className="ct-nav">
        <IconButton label="Back" onClick={onBack} disabled={!tab.canBack}>
          <ArrowLeft size={15} />
        </IconButton>
        <IconButton label="Forward" onClick={onForward} disabled={!tab.canForward}>
          <ArrowRight size={15} />
        </IconButton>
        <IconButton label="Home" onClick={onHome} disabled={!homepageAvailable}><Home size={14} /></IconButton>
        <IconButton label={tab.loading ? "Stop" : "Reload"} onClick={tab.loading ? onStop : onReload}>
          {tab.loading ? <X size={14} /> : <RotateCw size={13} />}
        </IconButton>
      </div>

      <Omnibox
        tab={tab}
        searchEngine={searchEngine}
        history={history}
        focusToken={focusToken}
        privateMode={privateMode}
        onNavigate={onNavigate}
        onAsk={onAsk}
      />

      <div className="ct-actions">
        {tab.kind === "web" && (
          <button
            type="button"
            className={`ask-btn ${tab.audioMuted ? "is-on" : ""}`}
            aria-label={tab.audioMuted ? "Unmute this tab" : "Mute this tab"}
            title={tab.audioMuted ? "Unmute this tab" : tab.audioPlaying ? "Mute this tab" : "Mute tab audio"}
            onClick={onToggleMute}
          >
            {tab.audioMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
            <span>{tab.audioMuted ? "Muted" : "Mute"}</span>
          </button>
        )}
        {!privateMode && tab.kind === "web" && /^https?:\/\//i.test(tab.url) && (
          <button
            type="button"
            className={`ask-btn ${isBookmarked ? "is-on" : ""}`}
            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark this page"}
            title={isBookmarked ? "Remove bookmark" : "Bookmark this page"}
            onClick={onToggleBookmark}
          >
            <Bookmark size={12} fill={isBookmarked ? "currentColor" : "none"} />
            <span>{isBookmarked ? "Saved" : "Save"}</span>
          </button>
        )}
        {siteProtection && (
          <button
            type="button"
            className="ask-btn"
            disabled={!siteProtection.enabled}
            title={siteProtection.enabled
              ? siteProtection.allowed
                ? `Restore ad and tracker protection on ${siteProtection.host}`
                : `Allow ads and trackers on ${siteProtection.host}`
              : "Turn on global protection in Settings"}
            onClick={onToggleSiteProtection}
          >
            {siteProtection.allowed ? <ShieldOff size={12} /> : <ShieldCheck size={12} />}
            <span>{siteProtection.allowed ? "Shields off" : "Shields on"}</span>
          </button>
        )}
        {!privateMode && (
          <button type="button" className="ask-btn" onClick={onAskPage} title={`Ask about this page (${modKey()}B)`}>
            <Sparkles size={12} />
            <span>Ask</span>
          </button>
        )}
        {!privateMode && (
          <div className="pop-wrap" ref={menuRef}>
            <IconButton label="Menu" onClick={() => setMenuOpen((value) => !value)}>
              <Ellipsis size={15} />
            </IconButton>
            {menuOpen && (
              <div className="popover menu-pop">
                <button
                  type="button"
                  className="menu-row"
                  onClick={() => {
                    setMenuOpen(false);
                    onNewPrivate();
                  }}
                >
                  <ShieldCheck size={14} /> New private window
                  <Kbd>{modKey()}⇧N</Kbd>
                </button>
                <button
                  type="button"
                  className="menu-row"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDownloads();
                  }}
                >
                  <Download size={14} /> Downloads
                  <Kbd>Ctrl J</Kbd>
                </button>
                <button
                  type="button"
                  className="menu-row"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenWhatsNew();
                  }}
                >
                  <Sparkles size={14} /> What’s new
                </button>
                <button
                  type="button"
                  className="menu-row"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                >
                  <Settings2 size={14} /> Settings
                  <Kbd>{modKey()},</Kbd>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function intentIcon(kind: string) {
  if (kind === "url") return <Globe size={14} />;
  if (kind === "ask") return <Sparkles size={14} />;
  return <Search size={14} />;
}

function Omnibox({
  tab,
  searchEngine,
  history,
  focusToken,
  privateMode,
  onNavigate,
  onAsk,
}: {
  tab: Tab;
  searchEngine: string;
  history: HistoryEntry[];
  focusToken: number;
  privateMode: boolean;
  onNavigate: (url: string) => void;
  onAsk: (text: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [value, setValue] = useState("");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (focusToken > 0) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusToken]);

  useEffect(() => {
    if (!focused) setValue("");
  }, [tab.url, tab.kind, focused]);

  const intent = classifyInput(value);

  const suggestions = useMemo(() => {
    const items: { id: string; label: string; sub?: string; icon: ReactNode; run: () => void }[] = [];
    if (intent.kind === "empty") {
      for (const entry of history.slice(0, 6)) {
        items.push({
          id: `h-${entry.url}`,
          label: entry.title || entry.url,
          sub: hostOf(entry.url),
          icon: <Favicon url={entry.url} size={14} />,
          run: () => onNavigate(entry.url),
        });
      }
      return items;
    }
    if (intent.kind === "url") {
      items.push({ id: "open", label: `Open ${intent.url}`, sub: "Go to this address", icon: <Globe size={14} />, run: () => onNavigate(intent.url) });
      items.push({ id: "search-url", label: `Search for “${value.trim()}”`, sub: "Search the web", icon: <Search size={14} />, run: () => onNavigate(searchUrl(searchEngine, value.trim())) });
      return items;
    }
    items.push({
      id: "search",
      label: `Search for “${value.trim()}”`,
      sub: "The web",
      icon: <Search size={14} />,
      run: () => onNavigate(searchUrl(searchEngine, value.trim())),
    });
    if (!privateMode) {
      items.push({
        id: "ask",
        label: `Ask Ordinal — “${value.trim().slice(0, 60)}”`,
        sub: "in a task with this page",
        icon: <Sparkles size={14} />,
        run: () => onAsk(value.trim()),
      });
    }
    if (intent.kind === "ask") items.reverse();
    return items;
  }, [intent, history, onAsk, onNavigate, privateMode, searchEngine, value]);

  useEffect(() => setIndex(0), [value, focused]);

  const run = (position: number) => {
    const item = suggestions[position];
    if (!item) return;
    item.run();
    setValue("");
    setFocused(false);
    inputRef.current?.blur();
  };

  const prefix =
    intent.kind === "ask" ? intentIcon("ask") : value ? intentIcon(intent.kind) : tab.kind === "web" && /^https:/.test(tab.url) ? (
      <Lock size={12} />
    ) : (
      <Search size={13} />
    );

  return (
    <div className={`omnibox ${focused ? "is-focused" : ""}`}>
      <span className="omnibox-prefix">{prefix}</span>
      <input
        ref={inputRef}
        className="omnibox-input"
        value={focused ? value : tab.kind === "web" ? displayUrl(tab.url) : ""}
        placeholder={privateMode ? "Search privately or enter an address" : "Search, enter a website, or ask Ordinal"}
        spellCheck={false}
        onFocus={() => {
          setFocused(true);
          setValue(tab.kind === "web" && tab.url !== "about:blank" ? tab.url : "");
        }}
        onBlur={() => setTimeout(() => setFocused(false), 120)}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (!value.trim()) return;
            run(index);
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            setIndex((position) => Math.min(position + 1, suggestions.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setIndex((position) => Math.max(position - 1, 0));
          } else if (event.key === "Escape") {
            setFocused(false);
            inputRef.current?.blur();
          }
        }}
      />
      {focused && value.trim() && (
        <button type="button" className="omnibox-go" onMouseDown={(event) => event.preventDefault()} onClick={() => run(index)}>
          {intent.kind === "ask" || privateMode ? null : <span>{intent.kind === "url" ? "Open" : "Go"}</span>}
          {intent.kind === "ask" && !privateMode ? <Sparkles size={12} /> : <ArrowRight size={12} />}
        </button>
      )}
      {focused && suggestions.length > 0 && (
        <div className="omni-drop" onMouseDown={(event) => event.preventDefault()}>
          {intent.kind === "empty" && <div className="omni-drop-label">Recent pages</div>}
          {suggestions.map((item, position) => (
            <button
              type="button"
              key={item.id}
              className={`omni-row ${position === index ? "is-active" : ""}`}
              onMouseEnter={() => setIndex(position)}
              onClick={() => run(position)}
            >
              <span className="omni-row-icon">{item.icon}</span>
              <span className="omni-row-label">{item.label}</span>
              {item.sub && <span className="omni-row-sub">{item.sub}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
