import { useEffect, useState } from "react";
import {
  Activity,
  Check,
  Folder,
  Globe,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  X,
  Zap,
} from "lucide-react";
import type { HistoryEntry, MemoryNote, Project, ThreadSummary, UsageEntry } from "../types";
import { HEAT_WEEKS, buildHeat, topHosts, weekCount } from "../lib/stats";
import { timeAgo } from "../lib/util";
import { PassportCard } from "./PassportCard";

type ProfileTab = "activity" | "memory" | "projects" | "passport";

interface ProfilePanelProps {
  initialTab: ProfileTab;
  threads: ThreadSummary[];
  projects: Project[];
  memory: MemoryNote[];
  onClose: () => void;
  onSaveProject: (input: { id?: string; name: string; instruction?: string }) => Promise<Project | null>;
  onDeleteProject: (id: string) => void;
  onNewTaskInProject: (projectId: string) => void;
  onOpenTask: (threadId: string) => void;
  onAddMemory: (text: string) => Promise<void>;
  onUpdateMemory: (id: string, text: string) => Promise<void>;
  onRemoveMemory: (id: string) => Promise<void>;
  onOpenSettings: () => void;
}

const TABS: { id: ProfileTab; label: string }[] = [
  { id: "activity", label: "Activity" },
  { id: "memory", label: "Memory" },
  { id: "projects", label: "Projects" },
  { id: "passport", label: "Passport" },
];

function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1000) return `${(value / 1000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  return String(value);
}

export function ProfilePanel({
  initialTab,
  threads,
  projects,
  memory,
  onClose,
  onSaveProject,
  onDeleteProject,
  onNewTaskInProject,
  onOpenTask,
  onAddMemory,
  onUpdateMemory,
  onRemoveMemory,
  onOpenSettings,
}: ProfilePanelProps) {
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [usage, setUsage] = useState<UsageEntry[]>([]);

  useEffect(() => {
    let alive = true;
    if (!window.loom) return;
    window.loom.history.list(400).then((value) => alive && setHistory(value)).catch(() => {});
    window.loom.usage.list(500).then((value) => alive && setUsage(value)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="profile-overlay" onMouseDown={onClose}>
      <div className="profile-panel" onMouseDown={(event) => event.stopPropagation()}>
        <header className="profile-head">
          <span className="profile-avatar">
            <UserRound size={16} />
          </span>
          <div className="profile-head-text">
            <h1>Your Ordinal</h1>
            <p>
              {threads.length} task{threads.length === 1 ? "" : "s"} · {history.length} page
              {history.length === 1 ? "" : "s"} visited · saved on this device
            </p>
          </div>
          <button type="button" className="profile-close" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </header>

        <div className="profile-tabs" role="tablist">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              className={tab === entry.id ? "is-active" : ""}
              onClick={() => setTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="profile-body">
          {tab === "activity" && <ActivityTab threads={threads} history={history} usage={usage} onOpenTask={onOpenTask} onOpenSettings={onOpenSettings} />}
          {tab === "memory" && (
            <MemoryTab memory={memory} onAdd={onAddMemory} onUpdate={onUpdateMemory} onRemove={onRemoveMemory} />
          )}
          {tab === "passport" && <PassportCard />}
          {tab === "projects" && (
            <ProjectsTab
              projects={projects}
              threads={threads}
              onSave={onSaveProject}
              onDelete={onDeleteProject}
              onNewTask={onNewTaskInProject}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ActivityTab({
  threads,
  history,
  usage,
  onOpenTask,
  onOpenSettings,
}: {
  threads: ThreadSummary[];
  history: HistoryEntry[];
  usage: UsageEntry[];
  onOpenTask: (threadId: string) => void;
  onOpenSettings: () => void;
}) {
  const chats = usage.filter((entry) => entry.kind === "chat").length;
  const actions = usage.filter((entry) => entry.kind === "action").length;
  const tokens = usage.reduce((sum, entry) => sum + (entry.tokens ?? 0), 0);
  const heat = buildHeat(history);
  const sites = topHosts(history);
  const recent = threads.slice(0, 6);

  const cards = [
    { icon: <MessageSquare size={13} />, value: threads.length, label: "Tasks", hint: `${chats} answers` },
    { icon: <Globe size={13} />, value: history.length, label: "Pages", hint: `${weekCount(history)} this week` },
    { icon: <Zap size={13} />, value: actions, label: "Agent actions", hint: "opened or read" },
    { icon: <Sparkles size={13} />, value: compact(tokens), label: "Tokens (est.)", hint: "across answers" },
  ];

  return (
    <div className="profile-activity">
      <div className="prof-stats">
        {cards.map((card) => (
          <div className="prof-stat" key={card.label}>
            <span className="prof-stat-icon">{card.icon}</span>
            <span className="prof-stat-value">{card.value}</span>
            <span className="prof-stat-label">{card.label}</span>
            <span className="prof-stat-hint">{card.hint}</span>
          </div>
        ))}
      </div>

      <div className="settings-card heat-card">
        <div className="heat-left">
          <div className="heat-head">
            <span>Activity</span>
            <span className="heat-sub">last {HEAT_WEEKS} weeks</span>
          </div>
          <div className="heat-grid">
            {heat.map((week, index) => (
              <div className="heat-col" key={index}>
                {week.map((cell) =>
                  cell.level < 0 ? (
                    <span className="heat-cell is-pad" key={cell.key} />
                  ) : (
                    <span
                      className={`heat-cell l${cell.level}`}
                      key={cell.key}
                      title={`${cell.count} page${cell.count === 1 ? "" : "s"} · ${cell.date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
          <div className="heat-legend">
            <span>less</span>
            {[0, 1, 2, 3, 4].map((level) => (
              <span className={`heat-cell l${level}`} key={level} />
            ))}
            <span>more</span>
          </div>
        </div>
        <div className="heat-right">
          <div className="heat-head">
            <span>Most visited</span>
            <span className="heat-sub">where attention went</span>
          </div>
          {sites.length === 0 ? (
            <div className="model-empty">Nothing yet — go wander a little.</div>
          ) : (
            <div className="site-list">
              {sites.map(([host, count]) => (
                <div className="site-row" key={host}>
                  <span className="site-host">{host}</span>
                  <span className="site-bar">
                    <span style={{ width: `${Math.round((count / sites[0][1]) * 100)}%` }} />
                  </span>
                  <span className="site-count">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="prof-cols">
        <div className="prof-block">
          <div className="prof-block-head">
            <span>Recent tasks</span>
            <Activity size={12} />
          </div>
          {recent.length === 0 ? (
            <div className="model-empty">No tasks yet.</div>
          ) : (
            recent.map((thread) => (
              <button type="button" className="prof-task-row" key={thread.id} onClick={() => onOpenTask(thread.id)}>
                <span className="prof-task-title">{thread.title}</span>
                <span className="prof-task-time">{timeAgo(thread.updatedAt)}</span>
              </button>
            ))
          )}
        </div>
        <div className="prof-block">
          <div className="prof-block-head">
            <span>Usage</span>
            <Sparkles size={12} />
          </div>
          <div className="prof-usage-row">
            <span>Answers</span>
            <span>{chats}</span>
          </div>
          <div className="prof-usage-row">
            <span>Browser actions</span>
            <span>{actions}</span>
          </div>
          <div className="prof-usage-row">
            <span>Estimated tokens</span>
            <span>{tokens.toLocaleString()}</span>
          </div>
          <button type="button" className="prof-link" onClick={onOpenSettings}>
            AI settings & data
          </button>
        </div>
      </div>
    </div>
  );
}

function MemoryTab({
  memory,
  onAdd,
  onUpdate,
  onRemove,
}: {
  memory: MemoryNote[];
  onAdd: (text: string) => Promise<void>;
  onUpdate: (id: string, text: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const filtered = memory.filter(
    (note) =>
      !query.trim() ||
      `${note.text} ${note.title ?? ""} ${note.url ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const add = async () => {
    if (!draft.trim()) return;
    const text = draft;
    setDraft("");
    await onAdd(text);
  };

  return (
    <div className="prof-memory">
      <div className="prof-mem-add">
        <textarea
          className="prof-textarea"
          rows={2}
          value={draft}
          maxLength={2000}
          placeholder="Something Ordinal should remember — a preference, a fact, a link."
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              void add();
            }
          }}
        />
        <button type="button" className="btn btn-primary btn-sm" disabled={!draft.trim()} onClick={() => void add()}>
          <Plus size={12} /> Add note
        </button>
      </div>

      <div className="prof-mem-search">
        <Search size={12} />
        <input value={query} placeholder="Search memory" onChange={(event) => setQuery(event.target.value)} />
        <span className="prof-mem-count">{filtered.length}</span>
      </div>

      <div className="prof-mem-list">
        {filtered.length === 0 && (
          <div className="model-empty">
            {memory.length === 0 ? "Nothing saved yet. Use “Save to memory” on any page, or add a note above." : "No notes match that."}
          </div>
        )}
        {filtered.map((note) => (
          <div className="mem-row" key={note.id}>
            <div className="mem-row-main">
              {editId === note.id ? (
                <>
                  <textarea
                    className="prof-textarea mem-edit"
                    rows={3}
                    value={editText}
                    onChange={(event) => setEditText(event.target.value)}
                  />
                  <div className="mem-row-actions">
                    <button
                      type="button"
                      className="btn-mini"
                      onClick={async () => {
                        await onUpdate(note.id, editText);
                        setEditId(null);
                      }}
                    >
                      <Check size={11} /> Save
                    </button>
                    <button type="button" className="btn-mini ghost" onClick={() => setEditId(null)}>
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="mem-text">{note.text}</p>
                  <div className="mem-meta">
                    {note.title && <span className="mem-meta-title">{note.title.slice(0, 70)}</span>}
                    <span>{timeAgo(note.ts)}</span>
                  </div>
                </>
              )}
            </div>
            {editId !== note.id && (
              <div className="mem-row-tools">
                <button
                  type="button"
                  aria-label="Edit note"
                  onClick={() => {
                    setEditId(note.id);
                    setEditText(note.text);
                  }}
                >
                  <Pencil size={11} />
                </button>
                <button type="button" aria-label="Delete note" onClick={() => void onRemove(note.id)}>
                  <Trash2 size={11} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ProjectsTab({
  projects,
  threads,
  onSave,
  onDelete,
  onNewTask,
}: {
  projects: Project[];
  threads: ThreadSummary[];
  onSave: (input: { id?: string; name: string; instruction?: string }) => Promise<Project | null>;
  onDelete: (id: string) => void;
  onNewTask: (projectId: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [instruction, setInstruction] = useState("");

  const reset = () => {
    setCreating(false);
    setEditingId(null);
    setName("");
    setInstruction("");
  };

  const counts = new Map<string, number>();
  for (const thread of threads) {
    if (thread.projectId) counts.set(thread.projectId, (counts.get(thread.projectId) ?? 0) + 1);
  }

  const editorOpen = creating || Boolean(editingId);

  const save = async () => {
    if (!name.trim()) return;
    await onSave({ id: editingId ?? undefined, name: name.trim(), instruction: instruction.trim() });
    reset();
  };

  return (
    <div className="prof-projects">
      <div className="prof-proj-head">
        <span className="prof-proj-hint">Projects keep standing instructions beside every task inside them.</span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setCreating(true);
            setEditingId(null);
            setName("");
            setInstruction("");
          }}
        >
          <Plus size={12} /> New project
        </button>
      </div>

      {editorOpen && (
        <div className="prof-proj-form">
          <input
            className="prof-input"
            value={name}
            maxLength={60}
            placeholder="Project name"
            onChange={(event) => setName(event.target.value)}
          />
          <textarea
            className="prof-textarea"
            value={instruction}
            rows={3}
            maxLength={2000}
            placeholder="Instructions Ordinal should follow in every task here — tone, format, what to always check."
            onChange={(event) => setInstruction(event.target.value)}
          />
          <div className="prof-form-actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={!name.trim()} onClick={() => void save()}>
              {editingId ? "Save changes" : "Create project"}
            </button>
            <button type="button" className="btn-mini ghost" onClick={reset}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="prof-proj-list">
        {projects.length === 0 && (
          <div className="model-empty">No projects yet. Make one for recurring work — research, writing, a client.</div>
        )}
        {projects.map((project) => {
          const count = counts.get(project.id) ?? 0;
          return (
            <div className="proj-card" key={project.id}>
              <div className="proj-card-top">
                <span className="proj-card-icon">
                  <Folder size={13} />
                </span>
                <div className="proj-card-body">
                  <span className="proj-card-name">{project.name}</span>
                  <span className="proj-card-meta">
                    {count} task{count === 1 ? "" : "s"} · updated {timeAgo(project.updatedAt)}
                  </span>
                </div>
                <div className="proj-card-tools">
                  <button type="button" className="proj-card-new" onClick={() => onNewTask(project.id)}>
                    New task
                  </button>
                  <button
                    type="button"
                    aria-label="Edit project"
                    onClick={() => {
                      setEditingId(project.id);
                      setCreating(false);
                      setName(project.name);
                      setInstruction(project.instruction);
                    }}
                  >
                    <Pencil size={11} />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete project"
                    onClick={() => {
                      if (window.confirm(`Delete “${project.name}”? Its tasks stay, but lose the project.`)) onDelete(project.id);
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
              {project.instruction && <p className="proj-card-note">{project.instruction}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
