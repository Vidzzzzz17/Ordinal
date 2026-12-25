import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, BookOpen, Bookmark, Focus, Layers3, Lightbulb, Pencil, Plus, Search, Sparkles, X } from "lucide-react";
import type { HistoryEntry, Tab } from "../types";
import { normalizeWorkflowSteps } from "../lib/workflows";
import { PeekPreview } from "./PeekPreview";

type Saved = { id: string; name: string; tabs: Array<{ url: string; title: string }> };
type Space = { id: string; name: string; tabs: Array<{ url: string; title: string }> };
type Workflow = { id: string; name: string; steps: Array<{ url: string; title: string }> };
type ReadingItem = { url: string; title: string; savedAt: number };
type ResearchCollection = { id: string; name: string; createdAt: number; sources: Array<{ url: string; title: string }> };
type ResearchNote = { id: string; title: string; body: string; sourceUrls: string[]; updatedAt: number };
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
  onOpenImport: () => void;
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

export function OrdinalStudio({ activeSpaceId, tabs, history, activeId, privateMode, onSelectTab, onOpenUrl, onAsk, onCompare, onToggleSplit, splitEnabled, onToggleReadingMode, onCleanDuplicates, onFocusMode, onOpenPrivacy, onOpenImport, onSwitchWorkspace, onDeleteWorkspace, onRunWorkflow, onRestore, recentlyClosedTabs, onRestoreClosed }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [focus, setFocus] = useState(false);
  const [context, setContext] = useState(false);
  const [readingMode, setReadingMode] = useState(false);
  const [spaces, setSpaces] = useState<Space[]>(() => privateMode ? [{ id: "default", name: "Private", tabs: [] }] : read("ordinal.spaces.v2", [{ id: "default", name: "Everyday", tabs: [] }]));
  const [space, setSpace] = useState(activeSpaceId);
  const [groups, setGroups] = useState<Saved[]>(() => privateMode ? [] : read("ordinal.groups.v1", []));
  const [sessions, setSessions] = useState<Saved[]>(() => privateMode ? [] : read("ordinal.sessions.v1", []));
  const [workflows, setWorkflows] = useState<Workflow[]>(() => privateMode ? [] : read("ordinal.workflows.v1", []));
  const [readLater, setReadLater] = useState<ReadingItem[]>(() => privateMode ? [] : read("ordinal.read-later.v1", []));
  const [collections, setCollections] = useState<ResearchCollection[]>(() => privateMode ? [] : read("ordinal.research-collections.v1", []));
  const [researchNotes, setResearchNotes] = useState<ResearchNote[]>(() => privateMode ? [] : read("ordinal.research-notes.v1", []));
  const [activeResearchNoteId, setActiveResearchNoteId] = useState<string | null>(null);
  const [workflowName, setWorkflowName] = useState("");
  const [pendingWorkflow, setPendingWorkflow] = useState<Workflow | null>(null);
  const [light, setLight] = useState(() => localStorage.getItem("ordinal.light") !== "off");
  const [peekTab, setPeekTab] = useState<Tab | null>(null);
  const didHydrateSpaces = useRef(false);
  const active = tabs.find(tab => tab.id === activeId);
  const activeResearchNote = researchNotes.find(note => note.id === activeResearchNoteId) ?? researchNotes[0] ?? null;
  const web = tabs.filter(tab => tab.kind === "web");
  const filtered = useMemo(() => tabs.filter(tab => (tab.title + " " + tab.url).toLowerCase().includes(query.toLowerCase())), [tabs, query]);
  const recalled = useMemo(() => history.filter(item => (item.title + " " + item.url).toLowerCase().includes(query.toLowerCase())).slice(0, 5), [history, query]);
  const selectedSources = useMemo(() => tabs.filter(tab => selectedSourceIds.includes(tab.id) && tab.kind === "web"), [tabs, selectedSourceIds]);
  useEffect(() => { setSelectedSourceIds(current => current.filter(id => tabs.some(tab => tab.id === id && tab.kind === "web"))); }, [tabs]);

  useEffect(() => { setSpace(activeSpaceId); }, [activeSpaceId]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.spaces.v2", JSON.stringify(spaces)); }, [spaces, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.workflows.v1", JSON.stringify(workflows)); }, [workflows, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.read-later.v1", JSON.stringify(readLater)); }, [readLater, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.research-collections.v1", JSON.stringify(collections)); }, [collections, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.research-notes.v1", JSON.stringify(researchNotes)); }, [researchNotes, privateMode]);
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
  const saveForLater = () => {
    if (privateMode || active?.kind !== "web") return;
    try {
      const url = new URL(active.url);
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      setReadLater(current => current.some(item => item.url === url.toString())
        ? current
        : [{ url: url.toString(), title: (active.title || url.hostname).slice(0, 200), savedAt: Date.now() }, ...current].slice(0, 100));
    } catch { /* Only valid web pages can be saved. */ }
  };
  const createResearchCollection = () => {
    if (privateMode) return;
    const sources = normalizeWorkflowSteps(web.map(tab => ({ url: tab.url || tab.src || "", title: tab.title || tab.url || "Untitled" }))).slice(0, 20);
    if (!sources.length) return;
    const item: ResearchCollection = { id: crypto.randomUUID(), name: `Research collection ${collections.length + 1}`, createdAt: Date.now(), sources };
    setCollections(current => [item, ...current].slice(0, 30));
  };
  const exportResearchCollection = (item: ResearchCollection) => {
    if (privateMode) return;
    const body = [`# ${item.name}`, "", `Created: ${new Date(item.createdAt).toLocaleString()}`, "", "## Sources", ...item.sources.flatMap((source, index) => [`${index + 1}. [${source.title.replace(/[\[\]]/g, "")}](${source.url})`, `   ${source.url}`])].join("\n");
    const blob = new Blob([body], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = `${item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ordinal-research"}.md`;
    anchor.click();
    URL.revokeObjectURL(href);
  };
  const createResearchNote = () => {
    if (privateMode) return;
    const sourceUrls = [...new Set(selectedSources.map(source => source.url).filter(url => /^https?:\/\//i.test(url)))].slice(0, 50);
    const note: ResearchNote = { id: crypto.randomUUID(), title: "Research note " + (researchNotes.length + 1), body: "", sourceUrls, updatedAt: Date.now() };
    setResearchNotes(current => [note, ...current].slice(0, 100));
    setActiveResearchNoteId(note.id);
  };
  const updateResearchNote = (patch: Partial<Pick<ResearchNote, "title" | "body" | "sourceUrls">>) => {
    if (privateMode || !activeResearchNote) return;
    setResearchNotes(current => current.map(note => note.id === activeResearchNote.id ? { ...note, ...patch, updatedAt: Date.now() } : note));
  };
  const attachSelectedResearchSources = () => {
    if (privateMode || !activeResearchNote) return;
    const urls = selectedSources.map(source => source.url).filter(url => /^https?:\/\//i.test(url));
    updateResearchNote({ sourceUrls: [...new Set([...activeResearchNote.sourceUrls, ...urls])].slice(0, 50) });
  };
  const exportResearchNote = (note: ResearchNote) => {
    if (privateMode) return;
    const body = ["# " + note.title, "", note.body, "", "## Sources", ...note.sourceUrls.map((url, index) => (index + 1) + ". " + url)].join("\n");
    const href = URL.createObjectURL(new Blob([body], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = (note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ordinal-research-note") + ".md";
    anchor.click();
    URL.revokeObjectURL(href);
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
          <button className="ordinal-space-delete" aria-label={"Rename workspace "+item.name} title="Rename workspace" onClick={() => { if (privateMode) return; const name = window.prompt("Rename workspace", item.name); if (name?.trim()) setSpaces(current => current.map(entry => entry.id === item.id ? { ...entry, name: name.trim().slice(0, 32) } : entry)); }}><Pencil size={11}/></button>
          {item.id !== "default" && <button className="ordinal-space-delete" aria-label={"Delete workspace "+item.name} title="Delete workspace" onClick={() => { if (!window.confirm("Delete workspace \"" + item.name + "\"? Its saved tab list will be removed.")) return; const remaining = spaces.filter(entry => entry.id !== item.id); setSpaces(remaining); onDeleteWorkspace(item.id); if (space === item.id) { const fallback = remaining[0] || { id: "default", name: "Everyday", tabs: [] }; setSpace(fallback.id); onSwitchWorkspace(fallback.id, fallback.tabs); } }}><X size={11}/></button>}
        </div>)}</div>
      </div>
      <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">OPEN TABS <span>{filtered.length}</span></div>
        {active?.kind === "web" && active.url && active.url !== "about:blank" && <button className="ordinal-peek-launch" onClick={() => setPeekTab(active)}><BookOpen size={13}/> Peek active page</button>}
        <div className="ordinal-tab-list">{filtered.slice(0, 9).map(tab => <div className="ordinal-source-row" key={tab.id}>
          <input type="checkbox" aria-label={"Include " + (tab.title || tab.url) + " in research"} checked={selectedSourceIds.includes(tab.id)} disabled={privateMode || tab.kind !== "web"} onChange={event => setSelectedSourceIds(current => event.target.checked ? [...current, tab.id] : current.filter(id => id !== tab.id))}/>
          <button className={tab.id === activeId ? "active" : ""} onClick={() => onSelectTab(tab.id)}>
            <i/><span><b>{tab.title || "New tab"}</b><small>{tab.url || "Ordinal task"}</small></span>
          </button>
        </div>)}</div>
        {!privateMode && <button className="ordinal-peek-launch" disabled={selectedSources.length === 0} onClick={() => onCompare("Compare only the research sources I selected. Summarize each source separately, then identify agreements, disagreements, evidence quality, missing context, and open questions. Cite claims by source title and URL. Do not invent page contents.\\n\\n" + selectedSources.map(source => (source.title || source.url) + ": " + source.url).join("\\n"))}><Layers3 size={13}/>Research selected sources ({selectedSources.length})</button>}
      </div>
      {active?.kind === "web" && active.url && active.url !== "about:blank" && <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">READ LATER</div>
        <button className="ordinal-peek-launch" onClick={saveForLater} disabled={privateMode || readLater.some(item => item.url === active.url)}><Bookmark size={13}/>{readLater.some(item => item.url === active.url) ? "Saved to read later" : "Save current page for later"}</button>
        {readLater.slice(0, 6).map(item => <div className="ordinal-saved-row" key={item.url}>
          <span><b>{item.title}</b><small>{(() => { try { return new URL(item.url).hostname; } catch { return item.url; } })()}</small></span>
          <button onClick={() => onOpenUrl(item.url)}>Open</button>
          <button aria-label={"Remove "+item.title+" from read later"} onClick={() => setReadLater(current => current.filter(entry => entry.url !== item.url))}><X size={13}/></button>
        </div>)}
        {readLater.length > 6 && <small className="ordinal-studio-foot">{readLater.length - 6} more saved pages</small>}
      </div>}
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
      {!privateMode && <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">RESEARCH COLLECTIONS <span>{collections.length}</span></div>
        <button className="ordinal-peek-launch" onClick={createResearchCollection} disabled={!web.some(tab => /^https?:\/\//i.test(tab.url))}><Layers3 size={13}/>Save open sources as collection</button>
        {collections.slice(0, 5).map(item => <div className="ordinal-saved-row ordinal-collection-row" key={item.id}>
          <span><b>{item.name}</b><small>{item.sources.length} sources · {new Date(item.createdAt).toLocaleDateString()}</small></span>
          <button onClick={() => onCompare("Create a source-grounded research brief using these saved sources. Compare claims, evidence, agreements, disagreements, and gaps. Cite each source by title and URL; do not invent details.\n\n" + item.sources.map(source => `${source.title}: ${source.url}`).join("\n"))}>Research</button>
          <button onClick={() => exportResearchCollection(item)}>Export</button>
          <button aria-label={"Delete " + item.name} onClick={() => setCollections(current => current.filter(entry => entry.id !== item.id))}><X size={13}/></button>
        </div>)}
        {collections.length > 5 && <small className="ordinal-studio-foot">{collections.length - 5} more collections saved</small>}
        <small className="ordinal-studio-foot">Collections are stored locally. Private windows do not save or access them.</small>
      </div>}
      {!privateMode && <div className="ordinal-studio-section ordinal-research-canvas">
        <div className="ordinal-studio-label">RESEARCH CANVAS <span>{researchNotes.length}</span></div>
        <button className="ordinal-peek-launch" onClick={createResearchNote} disabled={researchNotes.length >= 100}><Plus size={13}/>New research note</button>
        {researchNotes.slice(0, 6).map(note => <button key={note.id} className={"ordinal-canvas-note" + (activeResearchNote?.id === note.id ? " active" : "")} onClick={() => setActiveResearchNoteId(note.id)}>
          <span><b>{note.title || "Untitled note"}</b><small>{note.sourceUrls.length} sources · {new Date(note.updatedAt).toLocaleDateString()}</small></span>
        </button>)}
        {researchNotes.length > 6 && <small className="ordinal-studio-foot">{researchNotes.length - 6} more notes saved</small>}
        {activeResearchNote && <div className="ordinal-canvas-editor">
          <input aria-label="Research note title" maxLength={120} value={activeResearchNote.title} onChange={event => updateResearchNote({ title: event.target.value })}/>
          <textarea aria-label="Research note content" maxLength={20000} rows={5} value={activeResearchNote.body} placeholder="Capture findings, questions, and useful context…" onChange={event => updateResearchNote({ body: event.target.value })}/>
          <div className="ordinal-canvas-actions">
            <small>{activeResearchNote.sourceUrls.length} linked sources</small>
            <button onClick={attachSelectedResearchSources} disabled={selectedSources.length === 0 || activeResearchNote.sourceUrls.length >= 50}>Attach selected tabs</button>
            <button onClick={() => exportResearchNote(activeResearchNote)}>Export Markdown</button>
            <button aria-label="Delete research note" onClick={() => { const remaining = researchNotes.filter(note => note.id !== activeResearchNote.id); setResearchNotes(remaining); setActiveResearchNoteId(remaining[0]?.id ?? null); }}><X size={12}/></button>
          </div>
          {activeResearchNote.sourceUrls.slice(0, 8).map(url => <button className="ordinal-canvas-source" key={url} onClick={() => onOpenUrl(url)}>{url}</button>)}
        </div>}
        <small className="ordinal-studio-foot">Notes and source links stay on this device. Private windows do not access or save them.</small>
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
        <button className="ordinal-ai-action" disabled={!active?.url || active.url === "about:blank"} onClick={() => onAsk("Summarize this page. State its main idea, key claims, evidence, and important caveats.", context)}>
          <BookOpen size={15}/>Summarize this page <Sparkles size={13}/>
        </button>
        <button className="ordinal-ai-action" disabled={!active?.url || active.url === "about:blank"} onClick={() => onAsk("Extract the key points from this page as concise, structured notes. Preserve important names, dates, and qualifications.", context)}>
          <Bookmark size={15}/>Extract key points <Sparkles size={13}/>
        </button>
        <button className="ordinal-ai-action" disabled={!active?.url || active.url === "about:blank"} onClick={() => onAsk("Explain this page in plain language. Define important terms and use a simple example where helpful.", context)}>
          <Lightbulb size={15}/>Explain simply <Sparkles size={13}/>
        </button>
        {web.length > 1 && <button className="ordinal-ai-action" onClick={() => onCompare("Start a research comparison across my open tabs. Build a concise research brief with shared themes, disagreements, evidence quality, missing information, and source-by-source citations. Do not invent facts.")}>
          <Layers3 size={15}/>Research across open tabs <Sparkles size={13}/>
        </button>}
        <button className="ordinal-ai-action" onClick={() => onAsk("Help me draft a concise email or message based on the active page. Ask me for the recipient and tone if they are missing.", context)}><Sparkles size={15}/>Writing assistant</button>
        <button className="ordinal-ai-action" onClick={onOpenPrivacy}><Focus size={15}/>Privacy controls</button>
      </div>
      {!privateMode && <div className="ordinal-studio-section">
        <div className="ordinal-studio-label">BROWSER MIGRATION</div>
        <div className="ordinal-studio-actions">
          <button onClick={onOpenImport}><Archive size={15}/>Import browser data</button>
        </div>
        <small className="ordinal-studio-foot">Imports supported bookmarks and recent site-history metadata from detected profiles or exported files. Passwords, cookies, active sessions, and open tabs are not imported.</small>
      </div>}
      {pendingWorkflow && <div className="ordinal-workflow-confirm" role="dialog" aria-modal="true" aria-label="Approve workflow">
        <div className="ordinal-workflow-card"><div className="ordinal-studio-label">USER APPROVAL REQUIRED</div><h3>{pendingWorkflow.name}</h3><p>This workflow only opens the following pages in new tabs. It will not click controls, submit forms, send messages, or make purchases.</p><ol>{pendingWorkflow.steps.map((step,index)=><li key={step.url+index}><b>{step.title}</b><small>{step.url}</small></li>)}</ol><div><button onClick={() => setPendingWorkflow(null)}>Cancel</button><button className="active" onClick={() => { onRunWorkflow(normalizeWorkflowSteps(pendingWorkflow.steps)); setPendingWorkflow(null); }}>Approve &amp; run</button></div></div>
      </div>}
      {peekTab && <PeekPreview tab={peekTab} onClose={() => setPeekTab(null)} onOpen={() => { onOpenUrl(peekTab.url); setPeekTab(null); }}/ >}
      <footer className="ordinal-studio-foot"><span>⌘ Universal search</span><span>{privateMode ? "Private session" : "Saved locally"}</span></footer>
    </section>}
  </>;
}