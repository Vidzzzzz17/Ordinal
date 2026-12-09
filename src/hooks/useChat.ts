import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Attachment,
  Autonomy,
  ChatAction,
  ChatMessage,
  Project,
  SettingsData,
  Skill,
  Thread,
} from "../types";
import { plainText, uid } from "../lib/util";
import { extractAction, stripActionFence } from "../lib/agent";

const NEW_TITLE = "New task";

export function freshThread(): Thread {
  const now = Date.now();
  return { id: uid(), title: NEW_TITLE, messages: [], createdAt: now, updatedAt: now, autonomy: "ask" };
}

export interface ChatSendInput {
  text: string;
  skill?: Skill;
  attachments?: Attachment[];
  temperature?: number;
  event?: boolean;
}

export interface ChatController {
  thread: Thread;
  busy: boolean;
  send: (input: ChatSendInput) => void;
  stop: () => void;
  startNew: () => Thread;
  openThread: (id: string) => Promise<Thread | null>;
  setProject: (projectId?: string) => void;
  setAutonomy: (autonomy: Autonomy) => void;
  updateAction: (actionId: string, patch: Partial<ChatAction>) => void;
}

interface ChatOptions {
  onMemorySaved?: (note: string) => void;
  resolveProject?: (id?: string) => Project | undefined;
  onAction?: (action: ChatAction) => void;
}

export function useChat(settings: SettingsData | null, options: ChatOptions = {}): ChatController {
  const [thread, setThreadState] = useState<Thread>(freshThread);
  const [busy, setBusy] = useState(false);
  const threadRef = useRef(thread);
  const settingsRef = useRef(settings);
  const busyRef = useRef(false);
  const requestRef = useRef<string | null>(null);
  const accumRef = useRef("");
  const flushRef = useRef<number | null>(null);
  const inputCharsRef = useRef(0);
  const lastInputRef = useRef<ChatSendInput | null>(null);
  const memoryCallbackRef = useRef(options.onMemorySaved);
  const resolveProjectRef = useRef(options.resolveProject);
  const actionCallbackRef = useRef(options.onAction);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    memoryCallbackRef.current = options.onMemorySaved;
    resolveProjectRef.current = options.resolveProject;
    actionCallbackRef.current = options.onAction;
  }, [options.onMemorySaved, options.resolveProject, options.onAction]);

  const commit = useCallback((updater: (prev: Thread) => Thread) => {
    const next = updater(threadRef.current);
    threadRef.current = next;
    setThreadState(next);
    return next;
  }, []);

  const persist = useCallback((next: Thread) => {
    window.loom?.threads
      .save({
        ...next,
        messages: next.messages.filter(
          (message) => !message.streaming && (message.content.trim() || message.action),
        ),
      })
      .catch(() => {});
  }, []);

  const clearFlush = useCallback(() => {
    if (flushRef.current !== null) {
      window.clearTimeout(flushRef.current);
      flushRef.current = null;
    }
  }, []);

  const flushStream = useCallback(() => {
    flushRef.current = null;
    const content = stripActionFence(accumRef.current);
    const next: Thread = {
      ...threadRef.current,
      messages: threadRef.current.messages.map((message) =>
        message.streaming ? { ...message, content } : message,
      ),
    };
    threadRef.current = next;
    setThreadState(next);
  }, []);

  const finalize = useCallback(
    (text: string, aborted = false) => {
      clearFlush();
      const clean = text.trim();
      const continuation = Boolean(lastInputRef.current?.event);
      const parsed = aborted
        ? { text: clean, action: null }
        : continuation
          ? { text: stripActionFence(clean), action: null }
          : extractAction(clean);
      const draft = parsed.action;
      let created: ChatAction | null = null;

      busyRef.current = false;
      setBusy(false);
      const next = commit((prev) => {
        const messages = prev.messages.map((message) => {
          if (!message.streaming) return message;
          if (draft) {
            created = { id: uid(), type: draft.type, url: draft.url, label: draft.label, status: "pending" };
          }
          const content =
            parsed.text || (draft ? "" : aborted ? "_Stopped._" : "_No response — try again or pick another model._");
          return {
            ...message,
            content,
            streaming: false,
            action: created ?? undefined,
          };
        });
        return { ...prev, messages, updatedAt: Date.now() };
      });
      persist(next);

      const tokens = Math.round((inputCharsRef.current + clean.length) / 4);
      if (tokens > 0) window.loom?.usage.add({ kind: "chat", tokens }).catch(() => {});

      const last = lastInputRef.current;
      if (!aborted && last?.skill?.id === "memory" && parsed.text) {
        const note = plainText(parsed.text).slice(0, 400);
        const page = last.attachments?.[0];
        if (note) {
          window.loom?.memory.add({ text: note, url: page?.url, title: page?.title }).catch(() => {});
          memoryCallbackRef.current?.(note);
        }
      }

      if (created && next.autonomy === "auto") actionCallbackRef.current?.(created);
      requestRef.current = null;
    },
    [clearFlush, commit, persist],
  );

  const fail = useCallback(
    (message: string) => {
      clearFlush();
      busyRef.current = false;
      setBusy(false);
      const next = commit((prev) => ({
        ...prev,
        messages: prev.messages.map((entry) =>
          entry.streaming ? { ...entry, content: message, streaming: false, error: true } : entry,
        ),
        updatedAt: Date.now(),
      }));
      persist(next);
      requestRef.current = null;
    },
    [clearFlush, commit, persist],
  );

  useEffect(() => {
    if (!window.loom) return;
    const unsubscribe = window.loom.ai.onEvent((event) => {
      if (!requestRef.current || event.requestId !== requestRef.current) return;
      if (event.type === "delta" && event.text) {
        accumRef.current += event.text;
        if (accumRef.current.length > 80_000) {
          window.loom?.ai.abort(event.requestId).catch(() => {});
          finalize(accumRef.current.slice(0, 80_000), true);
          return;
        }
        if (flushRef.current === null) flushRef.current = window.setTimeout(flushStream, 60);
      } else if (event.type === "done") {
        finalize(event.text ?? accumRef.current, Boolean(event.aborted));
      } else if (event.type === "error") {
        fail(event.message ?? "Something went wrong. Try again.");
      }
    });
    return unsubscribe;
  }, [fail, finalize, flushStream]);

  const send = useCallback(
    (input: ChatSendInput) => {
      if (busyRef.current) return;
      const text = input.text.trim();
      if (!text && !input.skill) return;
      const project = resolveProjectRef.current?.(threadRef.current.projectId);
      lastInputRef.current = input;

      const requestId = uid();
      requestRef.current = requestId;
      clearFlush();
      accumRef.current = "";
      busyRef.current = true;
      setBusy(true);

      const userText = input.skill && !input.event ? (text ? `${input.skill.name}: ${text}` : input.skill.name) : text;
      const userMessage: ChatMessage = {
        id: uid(),
        role: "user",
        content: userText,
        skill: input.skill?.name,
        ts: Date.now(),
        event: input.event || undefined,
      };
      const assistantMessage: ChatMessage = {
        id: uid(),
        role: "assistant",
        content: "",
        ts: Date.now(),
        streaming: true,
      };

      const next = commit((prev) => ({
        ...prev,
        title:
          prev.title === NEW_TITLE && !input.event
            ? (input.skill ? input.skill.name : userText).slice(0, 80)
            : prev.title,
        messages: [...prev.messages, userMessage, assistantMessage],
        updatedAt: Date.now(),
      }));
      persist(next);

      const apiMessages = next.messages
        .filter((message) => !message.streaming && !message.error)
        .map((message) => ({
          role: message.role,
          content:
            message.content.trim() ||
            (message.action
              ? message.action.type === "open"
                ? `Opening ${message.action.url ?? "the page"}`
                : "Reading the current page."
              : ""),
        }))
        .filter((message) => message.content);
      const context = (input.attachments ?? []).map((attachment) => ({
        title: attachment.title,
        url: attachment.url,
        description: attachment.description,
        text: attachment.text,
        selection: attachment.selection,
      }));
      inputCharsRef.current =
        apiMessages.reduce((sum, message) => sum + message.content.length, 0) +
        context.reduce((sum, item) => sum + (item.text?.length ?? 0) + (item.description?.length ?? 0), 0);

      const current = settingsRef.current;
      window.loom?.ai
        .chat({
          requestId,
          provider: current?.provider,
          model: current?.model || undefined,
          messages: apiMessages,
          context,
          skill: input.skill
            ? { name: input.skill.name, instruction: input.skill.instruction }
            : undefined,
          project: project ? { name: project.name, instruction: project.instruction } : undefined,
          agent: true,
          temperature: input.temperature,
        })
        .catch((error) => {
          if (requestRef.current === requestId) fail(String(error?.message ?? error));
        });
    },
    [clearFlush, commit, fail, persist],
  );

  const stop = useCallback(() => {
    const requestId = requestRef.current;
    if (!requestId) return;
    window.loom?.ai.abort(requestId).catch(() => {});
    finalize(accumRef.current, true);
  }, [finalize]);

  const startNew = useCallback(() => {
    if (busyRef.current) stop();
    const next = freshThread();
    threadRef.current = next;
    setThreadState(next);
    return next;
  }, [stop]);

  const openThread = useCallback(async (id: string) => {
    if (busyRef.current) return null;
    const stored = await window.loom?.threads.get(id).catch(() => null);
    if (!stored) return null;
    const restored: Thread = {
      id: stored.id,
      title: stored.title,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
      projectId: stored.projectId,
      autonomy: stored.autonomy === "auto" ? "auto" : "ask",
      messages: stored.messages.map((message) => ({ ...message, streaming: false })),
    };
    threadRef.current = restored;
    setThreadState(restored);
    return restored;
  }, []);

  const persistStarted = useCallback(
    (next: Thread) => {
      const started = next.messages.some(
        (message) => !message.streaming && (message.content.trim() || message.action),
      );
      if (started) persist(next);
    },
    [persist],
  );

  const setProject = useCallback(
    (projectId?: string) => {
      const next = commit((prev) => ({ ...prev, projectId, updatedAt: Date.now() }));
      persistStarted(next);
    },
    [commit, persistStarted],
  );

  const setAutonomy = useCallback(
    (autonomy: Autonomy) => {
      const next = commit((prev) => ({ ...prev, autonomy, updatedAt: Date.now() }));
      persistStarted(next);
    },
    [commit, persistStarted],
  );

  const updateAction = useCallback(
    (actionId: string, patch: Partial<ChatAction>) => {
      const next = commit((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.action?.id === actionId
            ? { ...message, action: { ...message.action, ...patch } }
            : message,
        ),
        updatedAt: Date.now(),
      }));
      persist(next);
    },
    [commit, persist],
  );

  return { thread, busy, send, stop, startNew, openThread, setProject, setAutonomy, updateAction };
}
