import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  FileText,
  GitCompareArrows,
  Search,
  Check,
  Compass,
  FileText,
  Globe,
  Lock,
  Play,
  RotateCw,
  SkipForward,
  Sparkles,
} from "lucide-react";
import type {
  Attachment,
  Autonomy,
  ChatAction,
  ChatMessage,
  ModelsState,
  Project,
  SettingsData,
  Skill,
  Tab,
} from "../types";
import type { ChatController } from "../hooks/useChat";
import { Markdown } from "../lib/markdown";
import { classifyInput, hostOf, searchUrl } from "../lib/util";
import { Composer } from "./Composer";
import { LoomGlyph } from "./ui";
import "./task-home.css";

interface TaskViewProps {
  tab: Tab;
  privateMode: boolean;
  searchEngine: string;
  settings: SettingsData;
  models: ModelsState | null;
  chat: ChatController;
  tabs: Tab[];
  projects: Project[];
  projectId?: string;
  autonomy: Autonomy;
  onSetProject: (projectId?: string) => void;
  onSetAutonomy: (autonomy: Autonomy) => void;
  onOpenProjects: () => void;
  onRunAction: (action: ChatAction) => void;
  onSkipAction: (action: ChatAction) => void;
  attachments: Attachment[];
  pagePinned: boolean;
  focusToken: number;
  onAsk: (text: string, opts?: { skill?: Skill }) => void;
  onStop: () => void;
  onAttachTab: (tabId: string) => void;
  onRemoveAttachment: (tabId: string) => void;
  onTogglePage: () => void;
  onOpenSettings: () => void;
  onPatchSettings: (patch: Partial<SettingsData>) => void;
  onNavigate: (url: string) => void;
}

const reveal = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { type: "spring" as const, stiffness: 320, damping: 30 },
};

export function TaskView(props: TaskViewProps) {
  if (props.privateMode) return <PrivateHome searchEngine={props.searchEngine} onNavigate={props.onNavigate} />;
  return <TaskConversation {...props} />;
}

function PrivateHome({ searchEngine, onNavigate }: { searchEngine: string; onNavigate: (url: string) => void }) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = () => {
    const intent = classifyInput(value);
    if (intent.kind === "empty") return;
    if (intent.kind === "url") onNavigate(intent.url);
    else onNavigate(searchUrl(searchEngine, intent.query));
    setValue("");
  };

  return (
    <div className="task-view is-private">
      <div className="task-scroll">
        <div className="task-col private-col">
          <div className="task-empty-mark" aria-hidden>
            <LoomGlyph size={40} strokeWidth={1.1} />
          </div>
          <span className="private-chip">
            <Lock size={10} /> Private window
          </span>
          <h1 className="task-empty-title shimmer">Your space. Your business.</h1>
          <p className="task-empty-sub">Pages stay out of history and Ordinal&apos;s mind stays quiet.</p>
          <div className="private-input">
            <Compass size={15} />
            <input
              ref={inputRef}
              value={value}
              spellCheck={false}
              placeholder="Search privately or enter an address"
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <button type="button" className="send-btn" onClick={submit} aria-label="Go">
              <ArrowUp size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TaskConversation({
  tab,
  settings,
  models,
  chat,
  tabs,
  projects,
  projectId,
  autonomy,
  onSetProject,
  onSetAutonomy,
  onOpenProjects,
  onRunAction,
  onSkipAction,
  attachments,
  pagePinned,
  focusToken,
  onAsk,
  onStop,
  onAttachTab,
  onRemoveAttachment,
  onTogglePage,
  onOpenSettings,
  onPatchSettings,
  onNavigate,
}: TaskViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const messages = chat.thread.messages;
  const sourceTab = tab.sourceTabId ? tabs.find((entry) => entry.id === tab.sourceTabId && entry.kind === "web") ?? null : null;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, chat.busy]);

  const send = (text: string, skill?: Skill) => {
    if (!skill) {
      const intent = classifyInput(text);
      if (intent.kind === "url") {
        onNavigate(intent.url);
        return;
      }
    }
    onAsk(text, { skill });
  };

  return (
    <div className="task-view">
      <div className="task-scroll" ref={scrollRef}>
        <div className="task-col">
          {messages.length === 0 ? (
            <div className="task-empty task-home">
              <div className="task-empty-mark" aria-hidden><LoomGlyph size={46} strokeWidth={1.1} /></div>
              <span className="task-home-eyebrow">YOUR AI WORKSPACE</span>
              <h1 className="task-empty-title">A little more room to think.</h1>
              <p className="task-empty-sub">Ask across the web, turn open pages into useful context, or pick up where your research left off.</p>
              <div className="task-quick-grid" aria-label="Quick actions">
                <button type="button" className="task-quick-card" onClick={() => onAsk(sourceTab ? "Summarize this page into its key ideas, important details, and practical takeaways. Cite the page sections where possible." : "Help me research a topic. Start by asking what I want to understand.")}>
                  <span className="task-quick-icon"><BookOpen size={16}/></span><span className="task-quick-text"><b>{sourceTab ? "Summarize this page" : "Start researching"}</b><small>{sourceTab ? hostOf(sourceTab.url) : "Build an answer from sources"}</small></span><ArrowUpRight size={14} className="task-quick-arrow"/>
                </button>
                <button type="button" className="task-quick-card" disabled={tabs.filter(item => item.kind === "web").length < 2} onClick={() => onAsk("Compare the open browser tabs. Identify their main claims, differences, evidence quality, and what each source contributes. Cite the relevant pages.")}>
                  <span className="task-quick-icon"><GitCompareArrows size={16}/></span><span className="task-quick-text"><b>Compare open pages</b><small>{tabs.filter(item => item.kind === "web").length} web tabs available</small></span><ArrowUpRight size={14} className="task-quick-arrow"/>
                </button>
                <button type="button" className="task-quick-card" onClick={() => onAsk("Help me understand this topic step by step. Explain the core idea, then give me a concise example and useful follow-up questions.")}>
                  <span className="task-quick-icon"><Search size={16}/></span><span className="task-quick-text"><b>Understand a topic</b><small>Clear explanations, with context</small></span><ArrowUpRight size={14} className="task-quick-arrow"/>
                </button>
                <button type="button" className="task-quick-card" onClick={() => onAsk("Help me turn my current research into a concise, well-structured brief with headings, key findings, and source links.")}>
                  <span className="task-quick-icon"><FileText size={16}/></span><span className="task-quick-text"><b>Create a research brief</b><small>Organize findings into a document</small></span><ArrowUpRight size={14} className="task-quick-arrow"/>
                </button>
              </div>
              <div className="task-home-hint"><span>TIP</span> Type <kbd>@</kbd> in the composer to bring another open tab into the conversation.</div>
            </div>
          ) : (
            <div className="msg-list">
              {messages.map((message) => (
                <MessageItem
                  key={message.id}
                  message={message}
                  onOpenSettings={onOpenSettings}
                  onRunAction={onRunAction}
                  onSkipAction={onSkipAction}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="task-dock">
        <div className="task-dock-inner">
          <Composer
            busy={chat.busy}
            settings={settings}
            models={models}
            tabs={tabs}
            sourceTab={sourceTab}
            attachments={attachments}
            pagePinned={pagePinned}
            focusToken={focusToken}
            projects={projects}
            projectId={projectId}
            autonomy={autonomy}
            onSetProject={onSetProject}
            onSetAutonomy={onSetAutonomy}
            onOpenProjects={onOpenProjects}
            onSend={send}
            onStop={onStop}
            onAttachTab={onAttachTab}
            onRemoveAttachment={onRemoveAttachment}
            onTogglePage={onTogglePage}
            onOpenSettings={onOpenSettings}
            onPatchSettings={onPatchSettings}
          />
        </div>
      </div>
    </div>
  );
}

function MessageItem({
  message,
  onOpenSettings,
  onRunAction,
  onSkipAction,
}: {
  message: ChatMessage;
  onOpenSettings: () => void;
  onRunAction: (action: ChatAction) => void;
  onSkipAction: (action: ChatAction) => void;
}) {
  if (message.role === "user") {
    if (message.event) {
      return (
        <motion.div className="msg-event" {...reveal}>
          <span className="msg-event-dot" />
          <span>{message.content.replace(/(https?:\/\/\S+)/, (url) => hostOf(url))}</span>
        </motion.div>
      );
    }
    return (
      <motion.div className="msg msg-user" {...reveal}>
        {message.skill && (
          <span className="msg-skill">
            <Sparkles size={10} /> {message.skill}
          </span>
        )}
        <div className="msg-user-body">{message.content}</div>
      </motion.div>
    );
  }
  if (message.error) {
    return (
      <motion.div className="msg msg-error" {...reveal}>
        <div className="msg-error-title">
          <AlertTriangle size={13} /> Ordinal couldn’t answer
        </div>
        <p>{message.content}</p>
        <button type="button" className="msg-error-link" onClick={onOpenSettings}>
          Open AI settings
        </button>
      </motion.div>
    );
  }
  return (
    <motion.div className="msg msg-assistant" {...reveal}>
      {message.content ? (
        <Markdown text={message.content} />
      ) : message.streaming ? (
        <div className="msg-thinking">
          <span />
          <span />
          <span />
        </div>
      ) : null}
      {message.streaming && message.content && <span className="stream-caret" />}
      {message.action && <ActionCard action={message.action} onRun={onRunAction} onSkip={onSkipAction} />}
    </motion.div>
  );
}

function ActionCard({
  action,
  onRun,
  onSkip,
}: {
  action: ChatAction;
  onRun: (action: ChatAction) => void;
  onSkip: (action: ChatAction) => void;
}) {
  const icon = action.type === "open" ? <Globe size={13} /> : <FileText size={13} />;
  return (
    <div className={`action-card is-${action.status}`}>
      <span className="action-card-icon">{icon}</span>
      <div className="action-card-body">
        <span className="action-card-title">{action.label}</span>
        <span className="action-card-detail">
          {action.status === "running"
            ? "Working…"
            : action.status === "skipped"
              ? "Skipped"
              : action.status === "error"
                ? action.detail || "That didn’t work."
                : action.detail || action.url || (action.type === "open" ? "Opens in a new tab" : "Reads the page")}
        </span>
      </div>
      {action.status === "pending" && (
        <div className="action-card-actions">
          <button type="button" className="action-run" onClick={() => onRun(action)}>
            <Play size={10} fill="currentColor" /> Run
          </button>
          <button type="button" className="action-skip" onClick={() => onSkip(action)}>
            <SkipForward size={10} /> Skip
          </button>
        </div>
      )}
      {action.status === "running" && <RotateCw size={12} className="action-spin" />}
      {action.status === "done" && <Check size={13} className="action-done" />}
    </div>
  );
}
