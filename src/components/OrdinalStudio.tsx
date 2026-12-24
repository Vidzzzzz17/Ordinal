import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, BookOpen, Focus, Layers3, Lightbulb, Plus, Search, Sparkles, X } from "lucide-react";
import type { HistoryEntry, Tab } from "../types";
import { normalizeWorkflowSteps } from "../lib/workflows";
import { PeekPreview } from "./PeekPreview";

type Saved = { id: string; name: string; tabs: Array<{ url: string; title: string }> };
type Space = { id: string; name: string; tabs: Array<{ url: string; title: string }> };
type Workflow = { id: string; name: string; steps: Array<{ url: string; title: string }> };
type Props = {
  activeSpaceId: string;
  tabs: Tab[]; history: HistoryEntry[]; activeId: string; privateMode: boolean;
  onSelectTab: (id: string) => void; onOpenUrl: (url: string) => void;
  onAsk: (prompt: string, usePage: boolean) => void;
  onCompare: (prompt: string) => void;
  onToggleSplit: () => void; splitEnabled: boolean;
  onToggleReadingMode: () => void; onCleanDuplicates: () => void;
  onFocusMode: (enabled: boolean) => void;
  onOpenPrivacy: () => void;
  onSwitchWorkspace: (spaceId: string, savedTabs: Array<{ url: string; title: string }>) => void;
  onDeleteWorkspace: (spaceId: string) => void;
  onRunWorkflow: (steps: Array<{ url: string; title: string }>) => void;
  onRestore: (tabs: Array<{ url: string; title: string }>) => void;
  recentlyClosedTabs: string[]; onRestoreClosed: (url: string) => void;
};
const read = <T,>(key: string, fallback: T): T => {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; }
  catch { return fallback; }
};

export function OrdinalStudio({ activeSpaceId, tabs, history, activeId, privateMode, onSelectTab, onOpenUrl, onAsk, onCompare, onToggleSplit, splitEnabled, onToggleReadingMode, onCleanDuplicates, onFocusMode, onOpenPrivacy, onSwitchWorkspace, onDeleteWorkspace, onRunWorkflow, onRestore, recentlyClosedTabs, onRestoreClosed }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(false);
  const [context, setContext] = useState(false);
  const [readingMode, setReadingMode] = useState(false);
  const [spaces, setSpaces] = useState<Space[]>(() => privateMode ? [{ id: "default", name: "Private", tabs: [] }] : read("ordinal.spaces.v2", [{ id: "default", name: "Everyday", tabs: [] }]));
  const [space, setSpace] = useState(activeSpaceId);
  const [groups, setGroups] = useState<Saved[]>(() => privateMode ? [] : read("ordinal.groups.v1", []));
  const [sessions, setSessions] = useState<Saved[]>(() => privateMode ? [] : read("ordinal.sessions.v1", []));
  const [workflows, setWorkflows] = useState<Workflow[]>(() => privateMode ? [] : read("ordinal.workflows.v1", []));
  const [workflowName, setWorkflowName] = useState("");
  const [pendingWorkflow, setPendingWorkflow] = useState<Workflow | null>(null);
  const [light, setLight] = useState(() => localStorage.getItem("ordinal.light") !== "off");
  const [peekTab, setPeekTab] = useState<Tab | null>(null);
  const didHydrateSpaces = useRef(false);
  const active = tabs.find(tab => tab.id === activeId);
  const web = tabs.filter(tab => tab.kind === "web");
  const filtered = useMemo(() => tabs.filter(tab => (tab.title + " " + tab.url).toLowerCase().includes(query.toLowerCase())), [tabs, query]);
  const recalled = useMemo(() => history.filter(item => (item.title + " " + item.url).toLowerCase().includes(query.toLowerCase())).slice(0, 5), [history, query]);

  useEffect(() => { setSpace(activeSpaceId); }, [activeSpaceId]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.spaces.v2", JSON.stringify(spaces)); }, [spaces, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.workflows.v1", JSON.stringify(workflows)); }, [workflows, privateMode]);
  useEffect(() => {
    if (privateMode) return;
    if (!didHydrateSpaces.current) {
      didHydrateSpaces.current = true;
      const initial = spaces.find(item => item.id === space) ?? spaces[0];
      if (initial) {
        if (initial.id !== space) setSpace(initial.id);
        onSwitchWorkspace(initial.id, normalizeWorkflowSteps(initial.tabs));
        return;
      }
    }
    const pages = tabs.filter(tab => tab.kind === "web" && tab.url && tab.url !== "about:blank").map(tab => ({ url: tab.url, title: tab.title || tab.url }));
    setSpaces(current => current.map(item => item.id === space ? { ...item, tabs: pages } : item));
  }, [tabs, space, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.groups.v1", JSON.stringify(groups)); }, [groups, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.sessions.v1", JSON.stringify(sessions)); }, [sessions, privateMode]);
  useEffect(() => {
    document.documentElement.dataset.ordinalLight = light ? "on" : "off";
    localStorage.setItem("ordinal.light", light ? "on" : "off");
  }, [light]);
  useEffect(() => {
    document.documentElement.dataset.ordinalFocus = focus ? "on" : "off";
    onFocusMode(focus);
    return () => { delete document.documentElement.dataset.ordinalFocus; };
  }, [focus]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault(); setOpen(value => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const save = (kind: "groups" | "sessions") => {
    if (privateMode) return;
    const pages = web.map(tab => ({ url: tab.url || tab.src || "", title: tab.title || tab.url || "Untitled" })).filter(tab => tab.url && tab.url !== "about:blank");
    if (!pages.length) return;
    const item = { id: crypto.randomUUID(), name: kind === "groups" ? "Tab group" : "Session", tabs: pages };
    if (kind === "groups") setGroups(value => [...value, item]); else setSessions(value => [...value, item]);
  };
  const pagesForCurrent = () => normalizeWorkflowSteps(tabs.filter(tab => tab.kind === "web").map(tab => ({ url: tab.url, title: tab.title || tab.url })));
  const switchSpace = (item: Space) => {
    setSpaces(current => current.map(entry => entry.id === space ? { ...entry, tabs: pagesForCurrent() } : entry));
    setSpace(item.id);
    onSwitchWorkspace(item.id, item.tabs);
  };
  const createSpace = () => {
    if (privateMode) return;
    const item = { id: crypto.randomUUID(), name: "Space " + (spaces.length + 1), tabs: [] };
    setSpaces(value => [...value.map(entry => entry.id === space ? { ...entry, tabs: pagesForCurrent() } : entry), item]);
    setSpace(item.id);
    onSwitchWorkspace(item.id, []);
  };
  const createWorkflow = () => {
    if (privateMode) return;
    const steps = pagesForCurrent();
    if (!steps.length) return;
    const item = { id: crypto.randomUUID(), name: workflowName.trim() || "Open my research set", steps };
    setWorkflows(current => [...current, item]);
    setWorkflowName("");
  };
  const saved = [...groups.map(item => ({ ...item, kind: "Group" })), ...sessions.map(item => ({ ...item, kind: "Session" }))];

  return <>
    <button className="ordinal-studio-trigger" onClick={() => setOpen(value => !value)} aria-expanded={open} title="Ordinal Studio">
      <Layers3 size={15}/>Studio<kbd>⌘⇧K</kbd>
    </button>
    {open && <section className="ordinal-studio" aria-label="Ordinal Studio">
      <header className="ordinal-studio-head">
        <div><span className="ordinal-studio-kicker">ORDINAL</span><strong>Studio</strong></div>
        <button className="ordinal-icon-btn" onClick={() => setOpen(false)} aria-label="Close"><X size={16}/></button>
      </header>
      <div className="ordinal-studio-search"><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tabs and pages…"/></div>
      <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">SPACES <button onClick={createSpace} disabled={privateMode} title="Create space"><Plus size={13}/></button></div>
        <div className="ordinal-space-list">{spaces.map(item => <div className="ordinal-space-item" key={item.id}>
          <button className={space === item.id ? "active" : ""} onClick={() => switchSpace(item)} onDoubleClick={() => { if (privateMode) return; const name = window.prompt("Rename workspace", item.name); if (name?.trim()) setSpaces(current => current.map(entry => entry.id === item.id ? { ...entry, name: name.trim().slice(0, 32) } : entry)); }}><i/>{item.name}<small>{item.tabs.length}</small></button>
          {item.id !== "default" && <button className="ordinal-space-delete" aria-label={"Delete workspace "+item.name} title="Delete workspace" onClick={() => { if (!window.confirm("Delete workspace \"" + item.name + "\"? Its saved tab list will be removed.")) return; const remaining = spaces.filter(entry => entry.id !== item.id); setSpaces(remaining); onDeleteWorkspace(item.id); if (space === item.id) { const fallback = remaining[0] || { id: "default", name: "Everyday", tabs: [] }; setSpace(fallback.id); onSwitchWorkspace(fallback.id, fallback.tabs); } }}><X size={11}/></button>}
        </div>)}</div>
      </div>
      <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">OPEN TABS <span>{filtered.length}</span></div>
        {active?.kind === "web" && active.url && active.url !== "about:blank" && <button className="ordinal-peek-launch" onClick={() => setPeekTab(active)}><BookOpen size={13}/> Peek active page</button>}
        <div className="ordinal-tab-list">{filtered.slice(0, 9).map(tab => <button key={tab.id} className={tab.id === activeId ? "active" : ""} onClick={() => onSelectTab(tab.id)}>
          <i/><span><b>{tab.title || "New tab"}</b><small>{tab.url || "Ordinal task"}</small></span>
        </button>)}</div>
      </div>
      {recentlyClosedTabs.length > 0 && <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">RECENTLY CLOSED <span>{recentlyClosedTabs.length}</span></div>
        <div className="ordinal-tab-list">{[...recentlyClosedTabs].reverse().map((url, index) => <button key={url + index} onClick={() => onRestoreClosed(url)} title="Restore closed tab">
          <i/><span><b>{(() => { try { return new URL(url).hostname; } catch { return url; } })()}</b><small>{url}</small></span>
        </button>)}</div>
      </div>}
      {recalled.length > 0 && <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">ORDINAL RECALL <span>{recalled.length}</span></div>
        <div className="ordinal-tab-list">{recalled.map((item, index) => <button key={item.url + index} onClick={() => onOpenUrl(item.url)}>
          <i/><span><b>{item.title || item.url}</b><small>{item.url}</small></span>
        </button>)}</div>
      </div>}
      <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">APPROVED WORKFLOWS</div>
        <div className="ordinal-workflow-create"><input value={workflowName} onChange={event => setWorkflowName(event.target.value)} placeholder="Name this workflow"/><button disabled={privateMode || !web.length} onClick={createWorkflow}>Save current tabs</button></div>
        {workflows.map(item => <div className="ordinal-saved-row" key={item.id}><span><b>{item.name}</b><small>{item.steps.length} approved open-tab steps</small></span><button onClick={() => setPendingWorkflow(item)}>Review</button><button aria-label={"Delete "+item.name} onClick={() => setWorkflows(current => current.filter(entry => entry.id !== item.id))}><X size={13}/></button></div>)}
      </div>
      <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">WORKFLOWS</div>
        <div className="ordinal-studio-actions">
          <button disabled={privateMode} onClick={() => save("groups")}><Layers3 size={15}/>Save tab group</button>
          <button disabled={privateMode} onClick={() => save("sessions")}><Archive size={15}/>Save session</button>
          <button className={splitEnabled ? "active" : ""} onClick={onToggleSplit}><Layers3 size={15}/>{splitEnabled ? "Exit split view" : "Split view"}</button><button className={readingMode ? "active" : ""} onClick={() => { onToggleReadingMode(); setReadingMode(value => !value); }}><BookOpen size={15}/>{readingMode ? "Exit reading mode" : "Reading mode"}</button><button onClick={onCleanDuplicates}><Search size={15}/>Clean duplicate tabs</button>
          <button className={focus ? "active" : ""} onClick={() => setFocus(value => !value)}><Focus size={15}/>{focus ? "Exit focus mode" : "Focus mode"}</button>
          <button className={light ? "active" : ""} onClick={() => setLight(value => !value)}><Lightbulb size={15}/>{light ? "Ambient light on" : "Ambient light off"}</button>
        </div>
      </div>
      {saved.length > 0 && <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">SAVED</div>
        {saved.map(item => <div className="ordinal-saved-row" key={item.id}>
          <span><b>{item.name}</b><small>{item.kind} · {item.tabs.length} pages</small></span>
          <button onClick={() => onRestore(item.tabs)}>Restore</button>
        </div>)}
      </div>}
      <div className="ordinal-studio-section ordinal-studio-ai">
        <div className="ordinal-studio-label"><span><Sparkles size={13}/> PAGE INTELLIGENCE</span><span>OPT-IN</span></div>
        <label className="ordinal-context-toggle"><input type="checkbox" checked={context} onChange={event => setContext(event.target.checked)}/>Allow Ordinal AI to use the active page as context</label>
        <button className="ordinal-ai-action" disabled={!active?.url || active.url === "about:blank"} onClick={() => onAsk("Summarize the current page, identify its key claims and suggest follow-up questions.", context)}>
          <BookOpen size={15}/>Ask about this page <Sparkles size={13}/>
        </button>
        {web.length > 1 && <button className="ordinal-ai-action" onClick={() => onCompare("Compare my open tabs: summarize shared themes, meaningful differences, and which source is most useful. Cite the source tab for each point.")}>
          <Layers3 size={15}/>Compare open tabs <Sparkles size={13}/>
        </button>}
        <button className="ordinal-ai-action" onClick={() => onAsk("Help me draft a concise email or message based on the active page. Ask me for the recipient and tone if they are missing.", context)}><Sparkles size={15}/>Writing assistant</button>
        <button className="ordinal-ai-action" onClick={onOpenPrivacy}><Focus size={15}/>Privacy controls</button>
      </div>
      {pendingWorkflow && <div className="ordinal-workflow-confirm" role="dialog" aria-modal="true" aria-label="Approve workflow">
        <div className="ordinal-workflow-card"><div className="ordinal-studio-label">USER APPROVAL REQUIRED</div><h3>{pendingWorkflow.name}</h3><p>This workflow only opens the following pages in new tabs. It will not click controls, submit forms, send messages, or make purchases.</p><ol>{pendingWorkflow.steps.map((step,index)=><li key={step.url+index}><b>{step.title}</b><small>{step.url}</small></li>)}</ol><div><button onClick={() => setPendingWorkflow(null)}>Cancel</button><button className="active" onClick={() => { onRunWorkflow(normalizeWorkflowSteps(pendingWorkflow.steps)); setPendingWorkflow(null); }}>Approve &amp; run</button></div></div>
      </div>}
      {peekTab && <PeekPreview tab={peekTab} onClose={() => setPeekTab(null)} onOpen={() => { onOpenUrl(peekTab.url); setPeekTab(null); }}/ >}
      <footer className="ordinal-studio-foot"><span>⌘ Universal search</span><span>{privateMode ? "Private session" : "Saved locally"}</span></footer>
    </section>}
  </>;
}