import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Globe,
  History,
  Moon,
  PanelLeft,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { HistoryEntry, Skill, Tab, ThreadSummary } from "../types";
import { Favicon, Kbd, LoomGlyph, modKey } from "./ui";

interface CommandBarProps {
  tabs: Tab[];
  activeId: string;
  threads: ThreadSummary[];
  skills: Skill[];
  history: HistoryEntry[];
  privateMode: boolean;
  onClose: () => void;
  onSelectTab: (id: string) => void;
  onNewTab: () => void;
  onToggleSidebar: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onNewPrivate: () => void;
  onOpenThread: (id: string) => void;
  onNavigate: (url: string) => void;
  onAsk: (text: string) => void;
  onRunSkill: (skill: Skill) => void;
  recentlyClosedTabs: string[];
  onRestoreClosed: (url: string) => void;
  ambientLight: boolean;
  onToggleAmbientLight: () => void;
  onToggleSplit: () => void;
  onToggleReadingMode: () => void;
  onToggleFocusMode: () => void;
  onOpenPrivacy: () => void;
  onAskPage: (prompt: string) => void;
  onOpenImport: () => void;
}

interface Item {
  key: string;
  category: string;
  label: string;
  sub?: string;
  icon: ReactNode;
  run: () => void;
}

export function CommandBar(props: CommandBarProps) {
  const {
    tabs,
    threads,
    skills,
    history,
    privateMode,
    onClose,
    onSelectTab,
    onNewTab,
    onToggleSidebar,
    onToggleTheme,
    onOpenSettings,
    onOpenProfile,
    onNewPrivate,
    onOpenThread,
    onNavigate,
    onAsk,
    onRunSkill,
    recentlyClosedTabs,
    onRestoreClosed,
    ambientLight,
    onToggleAmbientLight,
    onToggleSplit,
    onToggleReadingMode,
    onToggleFocusMode,
    onOpenPrivacy,
    onAskPage,
    onOpenImport,
  } = props;

  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (value: string) => !q || value.toLowerCase().includes(q);
    const list: Item[] = [];

    if (q && !privateMode) {
      list.push({
        key: "ask",
        category: "Ask Ordinal",
        label: `Ask Ordinal — “${query.trim().slice(0, 70)}”`,
        sub: "with the page you're on",
        icon: <Sparkles size={14} />,
        run: () => onAsk(query.trim()),
      });
    }

    for (const tab of tabs) {
      const title = tab.kind === "task" ? tab.title : tab.title || tab.url;
      if (!match(`${title} ${tab.url}`)) continue;
      list.push({
        key: `tab-${tab.id}`,
        category: "Switch tab",
        label: title,
        sub: tab.kind === "task" ? "task" : tab.url,
        icon: tab.kind === "task" ? <LoomGlyph size={13} /> : <Favicon url={tab.url} size={14} />,
        run: () => onSelectTab(tab.id),
      });
    }

    const actions: Item[] = [
      { key: "new-tab", category: "Actions", label: "New task", icon: <Plus size={14} />, run: onNewTab },
      ...(!privateMode
        ? [
            {
              key: "sidebar",
              category: "Actions",
              label: "Toggle tasks",
              sub: "the left rail",
              icon: <PanelLeft size={14} />,
              run: onToggleSidebar,
            },
            { key: "theme", category: "Actions", label: "Toggle theme", icon: <Moon size={14} />, run: onToggleTheme },
            { key: "settings", category: "Actions", label: "Open settings", icon: <Settings size={14} />, run: onOpenSettings },
            {
              key: "profile",
              category: "Actions",
              label: "Your Ordinal",
              sub: "activity, memory, projects",
              icon: <UserRound size={14} />,
              run: onOpenProfile,
            },
            { key: "private", category: "Actions", label: "New private window", icon: <ShieldCheck size={14} />, run: onNewPrivate },
            { key: "split", category: "Actions", label: "Toggle Split View", sub: "view two pages side by side", icon: <PanelLeft size={14} />, run: onToggleSplit },
            { key: "focus", category: "Actions", label: "Toggle Focus Mode", sub: "hide or show the task rail", icon: <Sparkles size={14} />, run: onToggleFocusMode },
            { key: "reading", category: "Actions", label: "Toggle Reading Mode", sub: "simplify the current page", icon: <Globe size={14} />, run: onToggleReadingMode },
            { key: "ambient", category: "Appearance", label: ambientLight ? "Turn ambient light off" : "Turn ambient light on", sub: "subtle browser-chrome illumination", icon: <Sparkles size={14} />, run: onToggleAmbientLight },
            { key: "privacy", category: "Privacy", label: "Open Privacy Dashboard", icon: <ShieldCheck size={14} />, run: onOpenPrivacy },
            { key: "import", category: "Import", label: "Import browser data", sub: "Chrome, Edge, Brave, Firefox and Arc", icon: <Globe size={14} />, run: onOpenImport },
            { key: "summarize", category: "Page intelligence", label: "Summarize this page", sub: "send the active page to Ordinal AI", icon: <Sparkles size={14} />, run: () => onAskPage("Summarize this page. Give me the main idea, key points, and any important caveats.") },
            { key: "key-points", category: "Page intelligence", label: "Extract key points", sub: "turn this page into concise notes", icon: <History size={14} />, run: () => onAskPage("Extract the key points from this page as concise, well-organized notes.") },
            { key: "explain", category: "Page intelligence", label: "Explain this page simply", sub: "plain-language explanation", icon: <Sparkles size={14} />, run: () => onAskPage("Explain this page in clear, simple language, defining any important terms.") },
          ]
        : []),
    ];
    for (const action of actions) if (match(action.label)) list.push(action);

    if (!privateMode) {
      for (const [position, url] of recentlyClosedTabs.slice(-5).reverse().entries()) {
        if (!match(url)) continue;
        let label = url;
        try { label = new URL(url).hostname; } catch {}
        list.push({ key: `restore-${position}-${url}`, category: "Recently closed", label: `Restore ${label}`, sub: url, icon: <History size={14} />, run: () => onRestoreClosed(url) });
      }
    }

    for (const skill of skills) {
      if (!match(`skill ${skill.name}`)) continue;
      list.push({
        key: `skill-${skill.id}`,
        category: "Skills",
        label: skill.name,
        sub: skill.builtin ? "skill" : "custom skill",
        icon: <Sparkles size={14} />,
        run: () => onRunSkill(skill),
      });
    }

    for (const thread of threads.slice(0, 6)) {
      if (!match(thread.title)) continue;
      list.push({
        key: `thread-${thread.id}`,
        category: "Saved threads",
        label: thread.title,
        sub: thread.preview,
        icon: <History size={14} />,
        run: () => onOpenThread(thread.id),
      });
    }

    for (const entry of history.slice(0, 60)) {
      if (!match(`${entry.title} ${entry.url}`)) continue;
      if (list.length > 26) break;
      list.push({
        key: `history-${entry.url}`,
        category: "History",
        label: entry.title || entry.url,
        sub: entry.url,
        icon: <Globe size={14} />,
        run: () => onNavigate(entry.url),
      });
    }

    const ordered = ["Ask Ordinal", "Switch tab", "Actions", "Appearance", "Privacy", "Import", "Page intelligence", "Recently closed", "Skills", "Saved threads", "History"];
    return list.sort((a, b) => ordered.indexOf(a.category) - ordered.indexOf(b.category));
  }, [
    query,
    tabs,
    threads,
    skills,
    history,
    privateMode,
    onAsk,
    onSelectTab,
    onNewTab,
    onToggleSidebar,
    onToggleTheme,
    onOpenSettings,
    onOpenProfile,
    onNewPrivate,
    onOpenThread,
    onNavigate,
    onRunSkill,
    recentlyClosedTabs,
    onRestoreClosed,
    ambientLight,
    onToggleAmbientLight,
    onToggleSplit,
    onToggleReadingMode,
    onToggleFocusMode,
    onOpenPrivacy,
    onAskPage,
    onOpenImport,
  ]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  const run = (position: number) => {
    const item = items[position];
    if (!item) return;
    onClose();
    item.run();
  };

  let lastCategory = "";

  return (
    <div className="cmdk-overlay" onMouseDown={onClose}>
      <div className="cmdk" onMouseDown={(event) => event.stopPropagation()}>
        <div className="cmdk-input-row">
          <Search size={15} />
          <input
            ref={inputRef}
            value={query}
            placeholder="Search tabs, tasks, actions… or ask Ordinal"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setIndex((value) => Math.min(value + 1, Math.max(0, items.length - 1)));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setIndex((value) => Math.max(value - 1, 0));
              } else if (event.key === "Enter") {
                event.preventDefault();
                run(index);
              }
            }}
          />
          <Kbd>esc</Kbd>
        </div>
        <div className="cmdk-list">
          {items.length === 0 && <div className="cmdk-empty">Nothing matches that — try “new task” or “ask Ordinal”.</div>}
          {items.map((item, position) => {
            const header = item.category !== lastCategory ? item.category : null;
            lastCategory = item.category;
            return (
              <div key={item.key}>
                {header && <div className="cmdk-group">{header}</div>}
                <button
                  type="button"
                  className={`cmdk-row ${position === index ? "is-active" : ""}`}
                  onMouseEnter={() => setIndex(position)}
                  onClick={() => run(position)}
                >
                  <span className="cmdk-icon">{item.icon}</span>
                  <span className="cmdk-label">{item.label}</span>
                  {item.sub && <span className="cmdk-sub">{item.sub.replace(/^https?:\/\//, "").slice(0, 60)}</span>}
                  {position === index && <span className="cmdk-enter">↵</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="cmdk-foot">
          <span><Kbd>↑</Kbd><Kbd>↓</Kbd> move</span>
          <span><Kbd>↵</Kbd> open</span>
          <span><Kbd>{modKey()}</Kbd><Kbd>K</Kbd> anytime</span>
        </div>
      </div>
    </div>
  );
}
