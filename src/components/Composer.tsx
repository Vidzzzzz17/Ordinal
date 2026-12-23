import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useSpring } from "framer-motion";
import {
  AtSign,
  Check,
  ChevronDown,
  Folder,
  FolderPlus,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Square,
  X,
  Zap,
} from "lucide-react";
import type { Attachment, Autonomy, ModelsState, Project, SettingsData, Skill, Tab } from "../types";
import { allSkills } from "../lib/skills";
import { hostOf } from "../lib/util";
import { Favicon, IconButton, LoomGlyph, trackSpotlight, useDismiss } from "./ui";

interface ComposerProps {
  busy: boolean;
  settings: SettingsData;
  models: ModelsState | null;
  tabs: Tab[];
  sourceTab: Tab | null;
  attachments: Attachment[];
  pagePinned: boolean;
  focusToken: number;
  projects: Project[];
  projectId?: string;
  autonomy: Autonomy;
  placeholder?: string;
  onSend: (text: string, skill?: Skill) => void;
  onStop: () => void;
  onAttachTab: (tabId: string) => void;
  onRemoveAttachment: (tabId: string) => void;
  onTogglePage: () => void;
  onOpenSettings: () => void;
  onPatchSettings: (patch: Partial<SettingsData>) => void;
  onSetProject: (projectId?: string) => void;
  onSetAutonomy: (autonomy: Autonomy) => void;
  onOpenProjects: () => void;
}

export function Composer({
  busy,
  settings,
  models,
  tabs,
  sourceTab,
  attachments,
  pagePinned,
  focusToken,
  projects,
  projectId,
  autonomy,
  placeholder,
  onSend,
  onStop,
  onAttachTab,
  onRemoveAttachment,
  onTogglePage,
  onOpenSettings,
  onPatchSettings,
  onSetProject,
  onSetAutonomy,
  onOpenProjects,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mentionRef = useRef<HTMLDivElement | null>(null);
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  useDismiss(mentionRef, mentionOpen, () => setMentionOpen(false));

  const hasPage = Boolean(sourceTab);
  const webTabCount = tabs.filter((tab) => tab.kind === "web").length;

  useEffect(() => {
    if (focusToken > 0) textareaRef.current?.focus();
  }, [focusToken]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(180, el.scrollHeight)}px`;
  }, [text]);

  const mentionQuery = useMemo(() => {
    const at = text.lastIndexOf("@");
    if (at === -1) return null;
    if (at > 0 && !/\s/.test(text[at - 1])) return null;
    const tail = text.slice(at + 1);
    if (/\s/.test(tail)) return null;
    return tail;
  }, [text]);

  useEffect(() => {
    setMentionOpen(mentionQuery !== null);
    setMentionIndex(0);
  }, [mentionQuery]);

  const mentionTabs = useMemo(() => {
    const query = (mentionQuery ?? "").toLowerCase();
    return tabs
      .filter((tab) => tab.kind === "web")
      .filter((tab) => !attachments.some((attachment) => attachment.tabId === tab.id))
      .filter((tab) => tab.id !== sourceTab?.id)
      .filter((tab) => !query || `${tab.title} ${hostOf(tab.url)}`.toLowerCase().includes(query))
      .slice(0, 6);
  }, [mentionQuery, tabs, attachments, sourceTab]);

  const attach = (tab: Tab) => {
    const at = text.lastIndexOf("@");
    setText(at >= 0 ? text.slice(0, at) : text);
    setMentionOpen(false);
    onAttachTab(tab.id);
    textareaRef.current?.focus();
  };

  const submit = () => {
    const clean = text.trim();
    if (!clean) return;
    setText("");
    setMentionOpen(false);
    onSend(clean);
  };

  return (
    <div className="composer-wrap">
      {(hasPage || attachments.length > 0) && (
        <div className="composer-chips">
          {hasPage && sourceTab && (
            <button
              type="button"
              className={`ctx-chip ${pagePinned ? "is-on" : ""}`}
              onClick={onTogglePage}
              title={pagePinned ? "Remove this page from context" : "Include this page as context"}
            >
              <Favicon url={sourceTab.url} favicon={sourceTab.favicon} size={12} />
              <span>{hostOf(sourceTab.url) || "this page"}</span>
              {pagePinned ? <Check size={10} /> : <span className="ctx-plus">+</span>}
            </button>
          )}
          {attachments.map((attachment) => (
            <span className="ctx-chip" key={attachment.tabId}>
              <Favicon url={attachment.url} size={12} />
              <span>{attachment.title.slice(0, 26)}</span>
              <button type="button" aria-label="Remove tab" onClick={() => onRemoveAttachment(attachment.tabId)}>
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className={`composer-shell ${focused ? "is-focused" : ""}`}>
        <div className="composer-inner">
          {mentionOpen && mentionTabs.length > 0 && (
            <div className="mention-pop" ref={mentionRef}>
              <div className="mention-label">Pull in a tab</div>
              {mentionTabs.map((tab, index) => (
                <button
                  type="button"
                  key={tab.id}
                  className={`mention-row ${index === mentionIndex ? "is-active" : ""}`}
                  onMouseMove={trackSpotlight}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setMentionIndex(index)}
                  onClick={() => attach(tab)}
                >
                  <Favicon url={tab.url} favicon={tab.favicon} size={13} />
                  <span className="mention-title">{tab.title || "Loading…"}</span>
                  <span className="mention-host">{hostOf(tab.url)}</span>
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            placeholder={placeholder ?? "Give Ordinal a task or ask anything, @ for context"}
            onChange={(event) => setText(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (mentionOpen && mentionTabs.length) {
                  attach(mentionTabs[mentionIndex] ?? mentionTabs[0]);
                  return;
                }
                submit();
              } else if (event.key === "ArrowDown" && mentionOpen) {
                event.preventDefault();
                setMentionIndex((index) => Math.min(index + 1, mentionTabs.length - 1));
              } else if (event.key === "ArrowUp" && mentionOpen) {
                event.preventDefault();
                setMentionIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === "Escape" && mentionOpen) {
                setMentionOpen(false);
              }
            }}
          />
          <div className="composer-row">
            <div className="composer-tools">
              <PlusMenu
                skills={allSkills(settings.skills)}
                hasPage={hasPage}
                webTabCount={webTabCount}
                onRun={(skill) => onSend(skill.name, skill)}
                onAttach={() => {
                  setText((current) => `${current}${current && !current.endsWith(" ") ? " " : ""}@`);
                  textareaRef.current?.focus();
                }}
                onManage={onOpenSettings}
              />
              <ProjectPicker
                projects={projects}
                projectId={projectId}
                onSet={onSetProject}
                onManage={onOpenProjects}
              />
              <AutonomyPicker autonomy={autonomy} onSet={onSetAutonomy} />
            </div>
            <div className="composer-right">
              <ModelPicker settings={settings} models={models} onPatch={onPatchSettings} onOpenSettings={onOpenSettings} />
              <SendButton busy={busy} onSend={submit} onStop={onStop} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SendButton({ busy, onSend, onStop }: { busy: boolean; onSend: () => void; onStop: () => void }) {
  const x = useSpring(0, { stiffness: 340, damping: 24, mass: 0.4 });
  const y = useSpring(0, { stiffness: 340, damping: 24, mass: 0.4 });
  return (
    <motion.button
      type="button"
      className={`send-btn ${busy ? "is-stop" : ""}`}
      style={{ x, y }}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.9 }}
      transition={{ type: "spring", stiffness: 420, damping: 28 }}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const dx = event.clientX - (rect.left + rect.width / 2);
        const dy = event.clientY - (rect.top + rect.height / 2);
        x.set(Math.max(-4, Math.min(4, dx * 0.3)));
        y.set(Math.max(-4, Math.min(4, dy * 0.3)));
      }}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
      onClick={busy ? onStop : onSend}
      aria-label={busy ? "Stop" : "Send"}
    >
      {busy && <span className="send-ring" aria-hidden />}
      {busy ? <Square size={9} fill="currentColor" /> : <LoomGlyph size={17} strokeWidth={1.7} />}
    </motion.button>
  );
}

function PlusMenu({
  skills,
  hasPage,
  webTabCount,
  onRun,
  onAttach,
  onManage,
}: {
  skills: Skill[];
  hasPage: boolean;
  webTabCount: number;
  onRun: (skill: Skill) => void;
  onAttach: () => void;
  onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useDismiss(ref, open, () => setOpen(false));

  return (
    <div className="pop-wrap" ref={ref}>
      <IconButton label="Add context or a skill" className={`plus-btn ${open ? "is-on" : ""}`} onClick={() => setOpen((value) => !value)}>
        <Plus size={15} />
      </IconButton>
      {open && (
        <div className="popover plus-pop">
          <button
            type="button"
            className="pop-row"
            onMouseMove={trackSpotlight}
            onClick={() => {
              setOpen(false);
              onAttach();
            }}
          >
            <AtSign size={13} />
            <span>Attach a tab</span>
            <span className="pop-hint">@</span>
          </button>
          <div className="pop-sep" />
          <div className="popover-label">Skills</div>
          {skills.map((skill) => {
            const disabled = skill.needs === "page" ? !hasPage : skill.needs === "tabs2" ? webTabCount < 2 : false;
            return (
              <button
                type="button"
                key={skill.id}
                className="pop-row"
                disabled={disabled}
                title={disabled ? (skill.needs === "tabs2" ? "Open two pages first" : "Open a page first") : skill.instruction}
                onMouseMove={trackSpotlight}
                onClick={() => {
                  setOpen(false);
                  onRun(skill);
                }}
              >
                <Sparkles size={12} />
                <span className="pop-row-label">{skill.name}</span>
                {!skill.builtin && <span className="skill-custom">custom</span>}
              </button>
            );
          })}
          <button
            type="button"
            className="popover-foot"
            onClick={() => {
              setOpen(false);
              onManage();
            }}
          >
            <Settings2 size={12} /> Manage skills
          </button>
        </div>
      )}
    </div>
  );
}

function ProjectPicker({
  projects,
  projectId,
  onSet,
  onManage,
}: {
  projects: Project[];
  projectId?: string;
  onSet: (projectId?: string) => void;
  onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useDismiss(ref, open, () => setOpen(false));
  const active = projects.find((project) => project.id === projectId);

  return (
    <div className="pop-wrap" ref={ref}>
      <button
        type="button"
        className={`proj-chip ${active ? "is-on" : ""}`}
        onClick={() => setOpen((value) => !value)}
        title={active?.instruction || "Keep this task with a project"}
      >
        <Folder size={12} />
        <span>{active?.name ?? "Project"}</span>
        <ChevronDown size={10} />
      </button>
      {open && (
        <div className="popover proj-pop">
          <div className="popover-label">Task project</div>
          <button
            type="button"
            className={`proj-row ${!active ? "is-active" : ""}`}
            onMouseMove={trackSpotlight}
            onClick={() => {
              onSet(undefined);
              setOpen(false);
            }}
          >
            <span className="proj-row-name">No project</span>
            {!active && <Check size={11} />}
          </button>
          {projects.map((project) => (
            <button
              type="button"
              key={project.id}
              className={`proj-row ${project.id === projectId ? "is-active" : ""}`}
              onMouseMove={trackSpotlight}
              onClick={() => {
                onSet(project.id);
                setOpen(false);
              }}
            >
              <span className="proj-row-name">{project.name}</span>
              {project.id === projectId && <Check size={11} />}
            </button>
          ))}
          <button
            type="button"
            className="popover-foot"
            onClick={() => {
              setOpen(false);
              onManage();
            }}
          >
            <FolderPlus size={12} /> Manage projects
          </button>
        </div>
      )}
    </div>
  );
}

function AutonomyPicker({ autonomy, onSet }: { autonomy: Autonomy; onSet: (autonomy: Autonomy) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useDismiss(ref, open, () => setOpen(false));
  const auto = autonomy === "auto";

  return (
    <div className="pop-wrap" ref={ref}>
      <button
        type="button"
        className={`mode-chip ${auto ? "is-auto" : ""}`}
        onClick={() => setOpen((value) => !value)}
        title={auto ? "Browser actions run without asking" : "Review each browser action first"}
      >
        {auto ? <Zap size={11} /> : <ShieldCheck size={11} />}
        <span>{auto ? "Skip confirmation" : "Ask first"}</span>
        <ChevronDown size={10} />
      </button>
      {open && (
        <div className="popover mode-pop">
          <div className="popover-label">Browser actions</div>
          <button
            type="button"
            className={`mode-row ${!auto ? "is-active" : ""}`}
            onMouseMove={trackSpotlight}
            onClick={() => {
              onSet("ask");
              setOpen(false);
            }}
          >
            <ShieldCheck size={13} />
            <span className="mode-row-body">
              <span className="mode-row-name">Ask first</span>
              <span className="mode-row-desc">Review each action before Ordinal opens or reads a page.</span>
            </span>
            {!auto && <Check size={12} />}
          </button>
          <button
            type="button"
            className={`mode-row ${auto ? "is-active" : ""}`}
            onMouseMove={trackSpotlight}
            onClick={() => {
              onSet("auto");
              setOpen(false);
            }}
          >
            <Zap size={13} />
            <span className="mode-row-body">
              <span className="mode-row-name">Skip confirmation</span>
              <span className="mode-row-desc">Let Ordinal open and read pages on its own.</span>
            </span>
            {auto && <Check size={12} />}
          </button>
        </div>
      )}
    </div>
  );
}

export function ModelPicker({
  settings,
  models,
  onPatch,
  onOpenSettings,
}: {
  settings: SettingsData;
  models: ModelsState | null;
  onPatch: (patch: Partial<SettingsData>) => void;
  onOpenSettings: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useDismiss(ref, open, () => setOpen(false));

  const label = settings.model || "Auto model";
  const short = label.length > 22 ? `${label.slice(0, 22)}…` : label;
  const ollamaLive = models?.ollama.available ?? false;
  const dotClass = settings.provider === "ollama" ? (ollamaLive ? "is-live" : "is-down") : "is-cloud";

  return (
    <div className="pop-wrap" ref={ref}>
      <button type="button" className="model-chip" onClick={() => setOpen((value) => !value)} title="Model">
        <span className={`model-dot ${dotClass}`} />
        <span className="model-name">{short}</span>
        <ChevronDown size={11} />
      </button>
      {open && (
        <div className="popover model-pop">
          {models ? (
            models.providers.map((provider) => {
              const list = models.models.filter((model) => model.provider === provider.id);
              if (!list.length) {
                return (
                  <div key={provider.id} className="model-group">
                    <div className="model-group-label">{provider.name}</div>
                    <div className="model-empty">{provider.requiresKey ? "Add a key in settings to see models" : "No models installed"}</div>
                  </div>
                );
              }
              return (
                <div key={provider.id} className="model-group">
                  <div className="model-group-label">{provider.name}</div>
                  {list.map((model) => {
                    const active = model.id === settings.model && model.provider === settings.provider;
                    return (
                      <button
                        type="button"
                        key={`${model.provider}-${model.id}`}
                        className={`model-row ${active ? "is-active" : ""}`}
                        onMouseMove={trackSpotlight}
                        onClick={() => {
                          onPatch({ provider: model.provider as SettingsData["provider"], model: model.id });
                          setOpen(false);
                        }}
                      >
                        <span className="model-row-name">{model.name}</span>
                        {model.note && <span className="model-row-note">{model.note}</span>}
                        {model.free && <span className="free-badge">free</span>}
                        {active && <Check size={12} />}
                      </button>
                    );
                  })}
                </div>
              );
            })
          ) : (
            <div className="model-empty">Loading models…</div>
          )}
          <button type="button" className="popover-foot" onClick={() => { setOpen(false); onOpenSettings(); }}>
            <Settings2 size={12} /> AI settings
          </button>
        </div>
      )}
    </div>
  );
}
