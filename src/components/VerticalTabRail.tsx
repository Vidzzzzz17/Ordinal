import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { PanelLeftClose, PanelLeft, Pin, Plus, Sparkles, X } from "lucide-react";
import type { Tab } from "../types";
import { Favicon, LoomGlyph } from "./ui";

interface VerticalTabRailProps {
  tabs: Tab[];
  activeId: string;
  privateMode: boolean;
  width: number;
  compact: boolean;
  onWidthChange: (width: number) => void;
  onToggleCompact: () => void;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNewTab: () => void;
  onNewTask: () => void;
}

export function VerticalTabRail({ tabs, activeId, privateMode, width, compact, onWidthChange, onToggleCompact, onSelect, onClose, onNewTab, onNewTask }: VerticalTabRailProps) {
  const [pinnedTabIds, setPinnedTabIds] = useState<string[]>(() => {
    if (privateMode) return [];
    try { return JSON.parse(localStorage.getItem("ordinal.pinned-tabs.v1") || "[]").filter((id: unknown): id is string => typeof id === "string"); }
    catch { return []; }
  });
  useEffect(() => {
    if (privateMode) return;
    try { localStorage.setItem("ordinal.pinned-tabs.v1", JSON.stringify(pinnedTabIds)); } catch {}
    window.dispatchEvent(new CustomEvent("ordinal:pinned-tabs-updated", { detail: pinnedTabIds }));
  }, [pinnedTabIds, privateMode]);
  const togglePinned = (id: string) => setPinnedTabIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const orderedTabs = [...tabs].sort((a,b) => Number(pinnedTabIds.includes(b.id))-Number(pinnedTabIds.includes(a.id)));
  return (
    <aside className={`vertical-tab-rail ${compact ? "is-compact" : ""}`} style={{ "--vertical-tab-width": compact ? "64px" : `${width}px` } as CSSProperties} aria-label="Vertical tabs">
      <div className="vertical-tab-head">
        <span className="vertical-tab-heading">Tabs · {tabs.length}</span>
        <button type="button" aria-label={compact ? "Expand vertical tabs" : "Compact vertical tabs"} title={compact ? "Expand tabs" : "Compact tabs"} onClick={onToggleCompact}>
          {compact ? <PanelLeft size={14}/> : <PanelLeftClose size={14}/>}
        </button>
      </div>
      <button type="button" className="vertical-tab-new" onClick={onNewTab}><Plus size={13}/><span>New tab</span></button>
      <div className="vertical-tab-list" role="tablist" aria-orientation="vertical">
        {orderedTabs.map(tab => {
          const active = tab.id === activeId;
          const pinned = pinnedTabIds.includes(tab.id);
          return <div key={tab.id} className={`vertical-tab-item ${active ? "is-active" : ""} ${pinned ? "is-pinned" : ""}`} role="tab" aria-selected={active} title={tab.kind === "task" ? tab.title : tab.title || tab.url} onClick={() => onSelect(tab.id)}>
            <span className="vertical-tab-favicon">{tab.kind === "task" ? <LoomGlyph size={14}/> : <Favicon url={tab.url} favicon={tab.favicon} loading={tab.loading} size={14}/>}</span>
            <span className="vertical-tab-title">{tab.kind === "task" ? tab.title : tab.title || "Loading…"}</span>
            <button type="button" className={`vertical-tab-pin ${pinned ? "is-pinned" : ""}`} aria-label={pinned ? "Unpin tab" : "Pin tab"} title={pinned ? "Unpin tab" : "Pin tab"} onClick={event => { event.stopPropagation(); togglePinned(tab.id); }}><Pin size={10}/></button>
            <button type="button" className="vertical-tab-close" aria-label={`Close ${tab.title || "tab"}`} onClick={event => { event.stopPropagation(); onClose(tab.id); }}><X size={11}/></button>
          </div>;
        })}
      </div>
      <button type="button" className="vertical-tab-new" onClick={onNewTask}><Sparkles size={13}/><span>New task</span></button>
      <div className="vertical-tab-footer">
        <div className="vertical-tab-footer-row"><label htmlFor="ordinal-vertical-tab-width">Tab width · {width}px</label></div>
        <div className="vertical-tab-footer-row">
          <input id="ordinal-vertical-tab-width" aria-label="Vertical tab width" type="range" min={180} max={320} step={8} value={width} disabled={compact} onChange={event => onWidthChange(Number(event.target.value))}/>
        </div>
      </div>
    </aside>
  );
}
