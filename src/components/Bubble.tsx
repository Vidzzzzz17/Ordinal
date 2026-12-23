import { useEffect, useRef, useState } from "react";
import { ArrowUp, Maximize2, Sparkles, Square, X } from "lucide-react";
import type { ModelsState, SettingsData, Skill, Tab } from "../types";
import type { ChatController } from "../hooks/useChat";
import { Markdown } from "../lib/markdown";
import { hostOf } from "../lib/util";
import { BUILTIN_SKILLS } from "../lib/skills";
import { LoomGlyph } from "./ui";

interface BubbleProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chat: ChatController;
  settings: SettingsData;
  models: ModelsState | null;
  activeTab: Tab | null;
  onAsk: (text: string, skill?: Skill) => void;
  onExpand: () => void;
}

const BUBBLE_SKILLS = ["summarize", "explain", "keypoints"];

export function Bubble({ open, onOpenChange, chat, settings, activeTab, onAsk, onExpand }: BubbleProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [text, setText] = useState("");

  const hasPage = activeTab?.kind === "web";

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && event.target instanceof Node && !rootRef.current.contains(event.target)) onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.thread.messages, open]);

  const submit = () => {
    const clean = text.trim();
    if (!clean) return;
    setText("");
    onAsk(clean);
  };

  const quickSkills = BUILTIN_SKILLS.filter((skill) => BUBBLE_SKILLS.includes(skill.id));
  const messages = chat.thread.messages.slice(-8);

  return (
    <div className="bubble-root" ref={rootRef}>
      {open && (
        <div className="bubble-panel">
          <div className="bubble-head">
            <span className="brand-orb brand-orb-sm">
              <LoomGlyph size={12} strokeWidth={1.7} />
            </span>
            <span className="bubble-title">Ask Ordinal</span>
            <span className="bubble-model">{settings.model || "auto"}</span>
            <button type="button" className="bubble-icon" aria-label="Open as task" onClick={onExpand}>
              <Maximize2 size={12} />
            </button>
            <button type="button" className="bubble-icon" aria-label="Close" onClick={() => onOpenChange(false)}>
              <X size={13} />
            </button>
          </div>
          <div className="bubble-list" ref={listRef}>
            {messages.length === 0 ? (
              <div className="bubble-empty">
                <p>{hasPage ? `Ask about ${hostOf(activeTab?.url ?? "")} — or anything else.` : "Ask anything. The internet is listening."}</p>
                <div className="bubble-skills">
                  {quickSkills.map((skill) => (
                    <button
                      key={skill.id}
                      type="button"
                      className="bubble-chip"
                      disabled={!hasPage}
                      onClick={() => onAsk(skill.name, skill)}
                    >
                      <Sparkles size={10} /> {skill.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="bubble-user">
                    {message.skill && (
                      <span className="bubble-user-skill">
                        <Sparkles size={9} /> {message.skill}
                      </span>
                    )}
                    {message.content}
                  </div>
                ) : (
                  <div key={message.id} className={`bubble-assistant ${message.error ? "is-error" : ""}`}>
                    {message.content ? <Markdown text={message.content} /> : <span className="stream-caret" />}
                  </div>
                ),
              )
            )}
          </div>
          <div className="bubble-input-row">
            <input
              ref={inputRef}
              value={text}
              placeholder={hasPage ? "Ask about this page…" : "Ask Ordinal anything…"}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <button
              type="button"
              className={`bubble-send ${chat.busy ? "is-stop" : ""}`}
              onClick={chat.busy ? chat.stop : submit}
              aria-label={chat.busy ? "Stop" : "Send"}
            >
              {chat.busy ? <Square size={9} fill="currentColor" /> : <ArrowUp size={13} />}
            </button>
          </div>
          <div className="bubble-foot">Answers open as a task beside your tabs</div>
        </div>
      )}
      <button
        type="button"
        className={`bubble-orb ${open ? "is-open" : ""}`}
        aria-label={open ? "Close Ordinal" : "Ask Ordinal"}
        onClick={() => onOpenChange(!open)}
      >
        <span className="orb-glow" />
        <LoomGlyph size={18} strokeWidth={1.6} />
      </button>
    </div>
  );
}
