import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronDown,
  Copy,
  Download,
  Sparkles,
  Globe,
  Minus,
  Moon,
  PanelLeft,
  PanelLeftClose,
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
}

export function TitleBar({
  tabs,
  activeId,
  privateMode,
  railOpen,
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
}: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useDismiss(menuRef, menuOpen, () => setMenuOpen(false));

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
            <span className="avatar">L</span>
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
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onNewTask(); }}>
                <Plus size={14} />
                <span className="pop-row-label">New task</span>
                <Kbd>{modKey()}T</Kbd>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onNewTab(); }}>
                <Globe size={14} />
                <span className="pop-row-label">Open a website</span>
              </button>
              <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenPalette(); }}>
                <Search size={14} />
                <span className="pop-row-label">Search Ordinal</span>
                <Kbd>{modKey()}K</Kbd>
              </button>
              {!privateMode && (
                <>
                  <div className="pop-sep" />
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenDownloads(); }}>
                    <Download size={14} />
                    <span className="pop-row-label">Downloads</span>
                    <Kbd>{modKey()}J</Kbd>
                  </button>
                  <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenWhatsNew(); }}>
                    <Sparkles size={14} />
                    <span className="pop-row-label">What’s new</span>
                  </button>
                </>
              )}
              {!privateMode && (
                <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onToggleTheme(); }}>
                  {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
                  <span className="pop-row-label">{theme === "dark" ? "Light theme" : "Dark theme"}</span>
                </button>
              )}
              {!privateMode && (
                <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onNewPrivate(); }}>
                  <ShieldCheck size={14} />
                  <span className="pop-row-label">New private window</span>
                  <Kbd>{modKey()}⇧N</Kbd>
                </button>
              )}
              {!privateMode && (
                <button type="button" className="pop-row" onClick={() => { setMenuOpen(false); onOpenSettings(); }}>
                  <Settings2 size={14} />
                  <span className="pop-row-label">Settings</span>
                  <Kbd>{modKey()},</Kbd>
                </button>
              )}
              <div className="pop-note">Ordinal 0.2 · preview</div>
            </div>
          )}
        </div>
        <div className="tb-left-fill" />
        <IconButton label={`Search (${modKey()}K)`} onClick={onOpenPalette}>
          <Search size={14} />
        </IconButton>
        {!privateMode && (
          <IconButton label={railOpen ? "Hide tasks" : "Show tasks"} className={railOpen ? "is-on" : ""} onClick={onToggleRail}>
            {railOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}
          </IconButton>
        )}
      </div>

      <div className={`tb-tabs ${privateMode ? "is-private" : ""}`} onDoubleClick={toggleMaximize}>
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          return (
            <div
              key={tab.id}
              className={`tab-pill ${active ? "is-active" : ""}`}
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
      </div>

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
