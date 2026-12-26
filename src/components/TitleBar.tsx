import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  ChevronDown,
  Copy,
  Download,
  History,
  Bookmark,
  Printer,
  Trash2,
  AppWindow,
  CircleHelp,
  Puzzle,
  ExternalLink,
  Sparkles,
  Globe,
  Minus,
  Moon,
  PanelLeft,
  PanelLeftClose,
  PanelTop,
  Pin,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Square,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import type { SettingsData, Tab } from "../types";
import { Favicon, IconButton, Kbd, LoomGlyph, modKey, useDismiss } from "./ui";

interface TitleBarProps {
  tabs: Tab[];
  activeId: string;
  privateMode: boolean;
  railOpen: boolean;
  tabOrientation: "horizontal" | "vertical";
  onToggleTabOrientation: () => void;
  theme: SettingsData["theme"];
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNewTask: () => void;
  onNewTab: () => void;
  onToggleRail: () => void;
  onOpenPalette: () => void;
  onOpenProfile: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenDownloads: () => void;
  onOpenWhatsNew: () => void;
  onNewPrivate: () => void;
  onNewWindow: () => void;
  onCleanTabs: () => void;
  onImportBrowser: () => void;
  onOpenHistory: () => void;
  onOpenBookmarks: () => void;
  onPrint: () => void;
  onSetDefaultBrowser: () => void;
  onQuit: () => void;
  onCheckUpdates: () => void;
  onPeek: (id: string) => Promise<string | null>;
}

export function TitleBar({
  tabs,
  activeId,
  privateMode,
  railOpen,
  tabOrientation,
  onToggleTabOrientation,
  theme,
  onSelect,
  onClose,
  onNewTask,
  onNewTab,
  onToggleRail,
  onOpenPalette,
  onOpenProfile,
  onToggleTheme,
  onOpenSettings,
  onOpenDownloads,
  onOpenWhatsNew,
  onNewPrivate,
  onNewWindow,
  onCleanTabs,
  onImportBrowser,
  onOpenHistory,
  onOpenBookmarks,
  onPrint,
  onSetDefaultBrowser,
  onQuit,
  onCheckUpdates,
  onPeek,
}: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [updateLabel, setUpdateLabel] = useState("Check for updates");
  const [peek, setPeek] = useState<{ id: string; title: string; url: string; image: string | null; left: number; top: number } | null>(null);
  const [pinnedTabIds, setPinnedTabIds] = useState<string[]>(() => {
    if (privateMode) return [];
    try { return JSON.parse(localStorage.getItem("ordinal.pinned-tabs.v1") || "[]").filter((id: unknown): id is string => typeof id === "string"); }
    catch { return []; }
  });
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useDismiss(menuRef, menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    if (privateMode) return;
    try { localStorage.setItem("ordinal.pinned-tabs.v1", JSON.stringify(pinnedTabIds)); } catch {}
  }, [pinnedTabIds, privateMode]);

  useEffect(() => {
    const syncPins = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (Array.isArray(detail)) setPinnedTabIds(detail.filter((id): id is string => typeof id === "string"));
    };
    window.addEventListener("ordinal:pinned-tabs-updated", syncPins);
    return () => window.removeEventListener("ordinal:pinned-tabs-updated", syncPins);
  }, []);

  const togglePinnedTab = (id: string) => setPinnedTabIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);

  useEffect(() => {
    if (!window.loom) return;
    let alive = true;
    const apply = (state: import("../bridge").UpdateState) => {
      if (!alive) return;
      setUpdateLabel(state.status === "downloading" ? `Downloading update… ${state.percent}%` : state.status === "downloaded" ? "Restart to install update" : state.status === "checking" ? "Checking for updates…" : state.status === "current" ? "Ordinal is up to date" : state.status === "error" ? "Update check failed" : "Check for updates");
    };
    window.loom.updates.status().then(apply).catch(() => {});
    const off = window.loom.updates.onStatus(apply);
    return () => { alive = false; off(); };
  }, []);

  useEffect(() => {
    window.loom?.window.isMaximized().then(setMaximized).catch(() => {});
    return window.loom?.window.onMaximized((value) => setMaximized(value));
  }, []);

  const toggleMaximize = () => {
    window.loom?.window.toggleMaximize().then(setMaximized).catch(() => {});
  };

  return (
    <header className="titlebar">
      <div className={`tb-left ${railOpen && !privateMode ? "has-rail" : ""}`}>
        <div className="pop-wrap" ref={menuRef}>
          <button
            type="button"
            className="avatar-btn"
            aria-label="Ordinal menu"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <span className="avatar"><img className="ordinal-brand-mark" src="./mark.svg" alt="" /></span>
            <ChevronDown size={9} className="avatar-caret" />
          </button>
          {menuOpen && (
            <div className="popover avatar-pop">
              {!privateMode && (
                <>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenProfile(); }}>
                    <UserRound size={14} />
                    <span className="pop-row-label">Your Ordinal</span>
                    <span className="pop-hint">activity</span>
                  </button>
                  <div className="pop-sep" />
                </>
              )}
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onSetDefaultBrowser(); }}>
                <Globe size={14} /><span className="pop-row-label">Set as default browser</span>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onCheckUpdates(); }}>
                <Download size={14} /><span className="pop-row-label">{updateLabel}</span>
              </button>
              {!privateMode && <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onImportBrowser(); }}>
                <ExternalLink size={14} /><span className="pop-row-label">Import from another browser…</span>
              </button>}
              <div className="pop-sep" />
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onNewTab(); }}>
                <Plus size={14} /><span className="pop-row-label">New tab</span><Kbd>{modKey()}T</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onNewWindow(); }}>
                <AppWindow size={14} /><span className="pop-row-label">New window</span><Kbd>{modKey()}N</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onNewPrivate(); }}>
                <ShieldCheck size={14} /><span className="pop-row-label">New incognito window</span><Kbd>{modKey()}⇧N</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onCleanTabs(); }}>
                <Trash2 size={14} /><span className="pop-row-label">Clean up tabs</span><Kbd>{modKey()}⇧K</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenPalette(); }}>
                <Search size={14} />
                <span className="pop-row-label">Search Ordinal</span>
                <Kbd>{modKey()}K</Kbd>
              </button>
              {!privateMode && (
                <>
                  <div className="pop-sep" />
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenHistory(); }}>
                    <History size={14} /><span className="pop-row-label">History</span>
                  </button>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenDownloads(); }}>
                    <Download size={14} /><span className="pop-row-label">Downloads</span><Kbd>{modKey()}J</Kbd>
                  </button>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenBookmarks(); }}>
                    <Bookmark size={14} /><span className="pop-row-label">Bookmarks</span>
                  </button>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onToggleTheme(); }}>
                    {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}<span className="pop-row-label">View</span>
                  </button>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenSettings(); }}>
                    <Puzzle size={14} /><span className="pop-row-label">Extensions</span>
                  </button>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); void window.loom?.shell.openExternal("https://ordinal-browser.vercel.app/"); }}>
                    <CircleHelp size={14} /><span className="pop-row-label">Help</span>
                  </button>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenWhatsNew(); }}>
                    <Sparkles size={14} />
                    <span className="pop-row-label">What’s new</span>
                  </button>
                </>
              )}
              <div className="pop-sep" />
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onPrint(); }}>
                <Printer size={14} /><span className="pop-row-label">Print…</span><Kbd>{modKey()}P</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenSettings(); }}>
                <Settings2 size={14} /><span className="pop-row-label">Settings…</span><Kbd>{modKey()},</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); window.loom?.window.close(); }}>
                <X size={14} /><span className="pop-row-label">Close window</span><Kbd>{modKey()}⇧W</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onQuit(); }}>
                <X size={14} /><span className="pop-row-label">Quit Ordinal</span>
              </button>
              <div className="pop-note">Ordinal · desktop browser</div>
            </div>
          )}
        </div>
        <div className="tb-left-fill" />
        <IconButton label={`Search (${modKey()}K)`} onClick={onOpenPalette}>
          <Search size={14} />
        </IconButton>
        <IconButton label={tabOrientation === "horizontal" ? "Use vertical tabs" : "Use horizontal tabs"} className={tabOrientation === "vertical" ? "is-on" : ""} onClick={onToggleTabOrientation}>
          {tabOrientation === "horizontal" ? <PanelLeft size={14} /> : <PanelTop size={14} />}
        </IconButton>
        {!privateMode && (
          <IconButton label={railOpen ? "Hide tasks" : "Show tasks"} className={railOpen ? "is-on" : ""} onClick={onToggleRail}>
            {railOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}
          </IconButton>
        )}
      </div>

      {tabOrientation === "horizontal" && <div className={`tb-tabs ${privateMode ? "is-private" : ""}`} onDoubleClick={toggleMaximize}>
        {[...tabs].sort((a, b) => Number(pinnedTabIds.includes(b.id)) - Number(pinnedTabIds.includes(a.id))).map((tab) => {
          const active = tab.id === activeId;
          return (
            <div
              key={tab.id}
              className={`tab-pill ${active ? "is-active" : ""} ${pinnedTabIds.includes(tab.id) ? "is-pinned" : ""}`}
              role="tab"
              aria-selected={active}
              onMouseDown={(event) => {
                if (event.button === 0) onSelect(tab.id);
              }}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  onClose(tab.id);
                }
              }}
              title={tab.kind === "task" ? tab.title : tab.title || tab.url}
              onMouseEnter={(event) => {
                if (peekTimer.current) clearTimeout(peekTimer.current);
                if (tab.kind !== "web") return;
                const rect = event.currentTarget.getBoundingClientRect();
                const cardWidth = 390;
                const left = Math.max(12, Math.min(window.innerWidth - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2));
                const top = rect.bottom + 10;
                peekTimer.current = setTimeout(() => {
                  setPeek({ id: tab.id, title: tab.title || "Loading page…", url: tab.url, image: null, left, top });
                  void onPeek(tab.id).then(image => {
                    setPeek(current => current?.id === tab.id ? { ...current, image } : current);
                  }).catch(() => {});
                }, 280);
              }}
              onMouseLeave={() => {
                if (peekTimer.current) clearTimeout(peekTimer.current);
                setPeek(current => current?.id === tab.id ? null : current);
              }}
            >
              {active && (
                <motion.span
                  layoutId="tab-pill-bg"
                  className="tab-pill-bg"
                  transition={{ type: "spring", stiffness: 460, damping: 38 }}
                />
              )}
              <span className="tab-pill-icon">
                {tab.kind === "task" ? (
                  <LoomGlyph size={14} strokeWidth={1.7} />
                ) : (
                  <Favicon url={tab.url} favicon={tab.favicon} loading={tab.loading} size={12} />
                )}
              </span>
              <span className="tab-pill-title">{tab.kind === "task" ? tab.title : tab.title || "Loading…"}</span>

              {tab.kind === "task" && <span className="tab-pill-suffix">Tasks</span>}
              <button
                type="button"
                className="tab-pill-pin"
                aria-label={pinnedTabIds.includes(tab.id) ? "Unpin tab" : "Pin tab"}
                title={pinnedTabIds.includes(tab.id) ? "Unpin tab" : "Pin tab"}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => { event.stopPropagation(); togglePinnedTab(tab.id); }}
              >
                <Pin size={10} />
              </button>
              <button
                type="button"
                className="tab-pill-close"
                aria-label="Close tab"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(tab.id);
                }}
              >
                <X size={11} />
              </button>
            </div>
          );
        })}
        <IconButton label="New task" className="tab-new" onClick={onNewTask}>
          <Plus size={13} />
        </IconButton>
      </div>}


      {peek && createPortal(<div className="ordinal-peek-card" role="tooltip" style={{ left: peek.left, top: peek.top }}>
        {peek.image ? <img src={peek.image} alt="" /> : <div className="ordinal-peek-placeholder"><Favicon url={peek.url} size={22}/></div>}
        <div><b>{peek.title}</b><small>{peek.url || "New tab"}</small><em>Live tab preview</em></div>
      </div>, document.body)}
      <div className="tb-drag" onDoubleClick={toggleMaximize} />
      {privateMode && (
        <span className="private-badge">
          <ShieldCheck size={11} /> Private
        </span>
      )}
      <div className="window-controls">
        <button type="button" aria-label="Minimize" onClick={() => window.loom?.window.minimize()}>
          <Minus size={14} />
        </button>
        <button type="button" aria-label="Maximize" onClick={toggleMaximize}>
          {maximized ? <Copy size={11} /> : <Square size={11} />}
        </button>
        <button type="button" aria-label="Close" className="wc-close" onClick={() => window.loom?.window.close()}>
          <X size={15} />
        </button>
      </div>
    </header>
  );
}
