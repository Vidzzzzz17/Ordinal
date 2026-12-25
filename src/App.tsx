import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Attachment,
  ChatAction,
  HistoryEntry,
  MemoryNote,
  ModelsState,
  Project,
  SettingsData,
  SiteProtectionState,
  Skill,
  Tab,
  ThreadSummary,
  WebviewElement,
} from "./types";
import { useChat } from "./hooks/useChat";
import { allSkills, BUILTIN_SKILLS } from "./lib/skills";
import { hostOf, uid } from "./lib/util";
import { normalizeWorkflowSteps } from "./lib/workflows";
import { TitleBar } from "./components/TitleBar";
import { VerticalTabRail } from "./components/VerticalTabRail";
import { ContentToolbar } from "./components/ContentToolbar";
import { TaskRail } from "./components/TaskRail";
import { OrdinalStudio } from "./components/OrdinalStudio";
import { PrivacyDashboard } from "./components/PrivacyDashboard";
import { TaskView } from "./components/TaskView";
import { WebViewHost } from "./components/WebViewHost";
import { Bubble } from "./components/Bubble";
import { CommandBar } from "./components/CommandBar";
import { SettingsModal } from "./components/Settings";
import { ProfilePanel } from "./components/ProfilePanel";
import { SetupWizard } from "./components/SetupWizard";
import { DownloadsPanel } from "./components/DownloadsPanel";
import { WhatsNewPanel } from "./components/WhatsNewPanel";
import type { DownloadRecord } from "./bridge";

const makeTaskTab = (threadId?: string, workspaceId = "default"): Tab => ({
  id: uid(),
  workspaceId,
  kind: "task",
  threadId,
  url: "",
  title: "New task",
  loading: false,
  canBack: false,
  canForward: false,
});

const makeWebTab = (url = "about:blank", workspaceId = "default"): Tab => ({
  id: uid(),
  workspaceId,
  kind: "web",
  src: url,
  url: url === "about:blank" ? "" : url,
  title: url === "about:blank" ? "New tab" : "",
  loading: url !== "about:blank",
  canBack: false,
  canForward: false,
});

export default function App() {
  const privateMode = Boolean(window.loom?.private);

  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [models, setModels] = useState<ModelsState | null>(null);
  const [railOpen, setRailOpen] = useState(true);
  const [tabOrientation, setTabOrientation] = useState<"horizontal" | "vertical">(() => {
    if (privateMode) return "horizontal";
    try { return localStorage.getItem("ordinal.tab-orientation.v1") === "vertical" ? "vertical" : "horizontal"; } catch { return "horizontal"; }
  });
  const [verticalTabWidth, setVerticalTabWidth] = useState(() => {
    if (privateMode) return 232;
    try { const value = Number(localStorage.getItem("ordinal.vertical-tab-width.v1")); return Number.isFinite(value) ? Math.max(180, Math.min(320, value)) : 232; } catch { return 232; }
  });
  const [compactVerticalTabs, setCompactVerticalTabs] = useState(() => {
    if (privateMode) return false;
    try { return localStorage.getItem("ordinal.vertical-tabs-compact.v1") === "true"; } catch { return false; }
  });
  useEffect(() => {
    if (privateMode) return;
    try {
      localStorage.setItem("ordinal.tab-orientation.v1", tabOrientation);
      localStorage.setItem("ordinal.vertical-tab-width.v1", String(verticalTabWidth));
      localStorage.setItem("ordinal.vertical-tabs-compact.v1", String(compactVerticalTabs));
    } catch {}
  }, [privateMode, tabOrientation, verticalTabWidth, compactVerticalTabs]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [pagePinned, setPagePinned] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<string | undefined>(undefined);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [siteProtection, setSiteProtection] = useState<SiteProtectionState | null>(null);
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [omniboxFocus, setOmniboxFocus] = useState(0);
  const [composerFocus, setComposerFocus] = useState(0);
  const [recentHistory, setRecentHistory] = useState<HistoryEntry[]>([]);
  const [activeBookmarkId, setActiveBookmarkId] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [memory, setMemory] = useState<MemoryNote[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [profileTab, setProfileTab] = useState<"activity" | "memory" | "projects">("activity");

  const projectsRef = useRef<Project[]>(projects);
  projectsRef.current = projects;
  const runActionRef = useRef<(action: ChatAction) => void>(() => {});

  const chat = useChat(settings, {
    onMemorySaved: (note) => {
      setToast(`Saved to Ordinal’s memory — “${note.slice(0, 60)}${note.length > 60 ? "…" : ""}”`);
      window.loom?.memory.list().then(setMemory).catch(() => {});
    },
    resolveProject: (id) => (id ? projectsRef.current.find((project) => project.id === id) : undefined),
    onAction: (action) => runActionRef.current(action),
  });

  const [activeSpaceId, setActiveSpaceId] = useState(() => { if (privateMode) return "default"; try { return localStorage.getItem("ordinal.active-space.v1") || "default"; } catch { return "default"; } });
  const [ambientLight, setAmbientLight] = useState(() => { if (privateMode) return false; try { return localStorage.getItem("ordinal.ambient-light.v1") !== "off"; } catch { return true; } });
  useEffect(() => { document.documentElement.dataset.ordinalLight = ambientLight ? "on" : "off"; if (!privateMode) { try { localStorage.setItem("ordinal.ambient-light.v1", ambientLight ? "on" : "off"); } catch {} } }, [ambientLight, privateMode]);
  useEffect(() => { if (!privateMode) localStorage.setItem("ordinal.active-space.v1", activeSpaceId); }, [activeSpaceId, privateMode]);
  const activeSpaceIdRef = useRef(activeSpaceId);
  activeSpaceIdRef.current = activeSpaceId;

  const initialRef = useRef<Tab[] | null>(null);
  if (!initialRef.current) initialRef.current = [makeTaskTab(privateMode ? undefined : chat.thread.id, activeSpaceIdRef.current)];
  const [tabs, setTabs] = useState<Tab[]>(initialRef.current);
  const [recentlyClosedTabs, setRecentlyClosedTabs] = useState<string[]>([]);
  const startupAppliedRef = useRef(false);
  useEffect(() => {
    if (!settings || privateMode || startupAppliedRef.current) return;
    startupAppliedRef.current = true;
    const startupUrls = (settings.startupUrls ?? []).filter((url) => /^https?:\/\//i.test(url)).slice(0, 10);
    if (!startupUrls.length) return;
    const startupTabs = startupUrls.map((url) => makeWebTab(url, activeSpaceIdRef.current));
    setTabs(startupTabs);
    setActiveId(startupTabs[0].id);
  }, [settings, privateMode]);
  const [splitIds, setSplitIds] = useState<string[] | null>(null);
  const [activeId, setActiveId] = useState(initialRef.current[0].id);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const pagePinnedRef = useRef(pagePinned);
  pagePinnedRef.current = pagePinned;
  const webviewsRef = useRef(new Map<string, WebviewElement>());
  const closedTabsRef = useRef<string[]>([]);
  const zoomRef = useRef(1);

  const visibleTabs = tabs.filter((tab) => (tab.workspaceId ?? "default") === activeSpaceId);
  const activeTab = visibleTabs.find((tab) => tab.id === activeId) ?? visibleTabs[0] ?? tabs[0];
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  useEffect(() => {
    if (!window.loom || privateMode || activeTab.kind !== "web" || !/^https?:\/\//i.test(activeTab.url)) {
      setActiveBookmarkId(null);
      return;
    }
    let cancelled = false;
    window.loom.bookmarks.find(activeTab.url)
      .then((bookmark) => { if (!cancelled) setActiveBookmarkId(bookmark?.id ?? null); })
      .catch(() => { if (!cancelled) setActiveBookmarkId(null); });
    return () => { cancelled = true; };
  }, [activeTab.id, activeTab.kind, activeTab.url, privateMode]);

  const toggleBookmark = useCallback(async () => {
    if (!window.loom || privateMode || activeTab.kind !== "web" || !/^https?:\/\//i.test(activeTab.url)) return;
    try {
      if (activeBookmarkId) {
        await window.loom.bookmarks.remove(activeBookmarkId);
        setActiveBookmarkId(null);
        setToast("Bookmark removed");
      } else {
        const bookmark = await window.loom.bookmarks.add({ url: activeTab.url, title: activeTab.title || activeTab.url });
        setActiveBookmarkId(bookmark.id);
        setToast("Page saved to bookmarks");
      }
    } catch (error) {
      setToast(String((error as Error)?.message ?? error));
    }
  }, [activeBookmarkId, activeTab.kind, activeTab.title, activeTab.url, privateMode]);

  useEffect(() => {
    if (!window.loom || activeTab.kind !== "web" || !(activeTab.url.startsWith("http://") || activeTab.url.startsWith("https://"))) {
      setSiteProtection(null);
      return;
    }
    let cancelled = false;
    window.loom.protection.siteState(activeTab.url)
      .then((value) => { if (!cancelled) setSiteProtection(value); })
      .catch(() => { if (!cancelled) setSiteProtection(null); });
    return () => { cancelled = true; };
  }, [activeTab.id, activeTab.kind, activeTab.url]);

  const toggleSiteProtection = useCallback(async () => {
    if (!window.loom || !siteProtection || activeTab.kind !== "web") return;
    try {
      const next = await window.loom.protection.setSite(activeTab.url, !siteProtection.allowed);
      setSiteProtection(next);
      window.loom.settings.get().then(setSettings).catch(() => {});
      setToast(next.allowed
        ? `Ads and trackers are allowed on ${next.host}.`
        : `Protection restored on ${next.host}.`);
    } catch (error) {
      setToast(String((error as Error)?.message ?? error));
    }
  }, [activeTab.kind, activeTab.url, siteProtection]);

  const chatDone =
    !chat.busy &&
    !chat.thread.messages.some((message) => message.streaming) &&
    chat.thread.messages.some(
      (message) =>
        message.role === "assistant" && !message.error && (message.content.trim().length > 0 || message.action),
    );
  const smokeDoneRef = useRef(false);
  smokeDoneRef.current = chatDone;

  const refreshModels = useCallback(() => {
    window.loom?.ai.models().then(setModels).catch(() => {});
  }, []);

  const patchSettings = useCallback((patch: Partial<SettingsData>) => {
    if (!window.loom) return;
    window.loom.settings
      .setPreference(patch)
      .then((next) => {
        setSettings(next);
        if ("provider" in patch || "model" in patch || "ollamaUrl" in patch || "skills" in patch) refreshModels();
      })
      .catch((error) => setToast(String((error as Error)?.message ?? error)));
  }, [refreshModels]);

  const setKey = useCallback(async (provider: string, key: string) => {
    if (!window.loom) return;
    const next = await window.loom.settings.setKey(provider, key);
    setSettings(next);
    refreshModels();
  }, [refreshModels]);

  const clearKey = useCallback(async (provider: string) => {
    if (!window.loom) return;
    const next = await window.loom.settings.clearKey(provider);
    setSettings(next);
  }, []);

  const refreshMemory = useCallback(() => {
    window.loom?.memory.list().then(setMemory).catch(() => {});
  }, []);

  const openProfile = useCallback((tab: "activity" | "memory" | "projects" = "activity") => {
    if (!window.loom) return;
    setProfileTab(tab);
    setProfileOpen(true);
    setPaletteOpen(false);
  }, []);

  const saveProject = useCallback(
    async (input: { id?: string; name: string; instruction?: string }) => {
      if (!window.loom) return null;
      const result = await window.loom.projects.save(input);
      setProjects(result.projects);
      return result.project;
    },
    [],
  );

  const deleteProject = useCallback(
    async (id: string) => {
      if (!window.loom) return;
      const next = await window.loom.projects.delete(id);
      setProjects(next);
      if (chat.thread.projectId === id) chat.setProject(undefined);
      window.loom.threads.list().then(setThreads).catch(() => {});
    },
    [chat],
  );

  const addMemory = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      await window.loom?.memory.add({ text: text.trim() }).catch(() => {});
      refreshMemory();
    },
    [refreshMemory],
  );

  const updateMemory = useCallback(
    async (id: string, text: string) => {
      if (!text.trim()) return;
      await window.loom?.memory.update(id, text.trim()).catch(() => {});
      refreshMemory();
    },
    [refreshMemory],
  );

  const removeMemory = useCallback(
    async (id: string) => {
      await window.loom?.memory.remove(id).catch(() => {});
      refreshMemory();
    },
    [refreshMemory],
  );

  const updateTab = useCallback(
    (id: string, patch: Partial<Tab>) => {
      setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab)));
      if (window.loom && !privateMode && (patch.url || patch.title)) {
        const current = tabsRef.current.find((tab) => tab.id === id);
        const url = patch.url ?? current?.url ?? "";
        const title = patch.title ?? current?.title ?? url;
        if (/^https?:\/\//.test(url)) window.loom.history.add({ url, title }).catch(() => {});
      }
    },
    [privateMode],
  );

  const openUrlInNewTab = useCallback((url: string) => {
    const tab = makeWebTab(url, activeSpaceIdRef.current);
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
  }, []);

  const navigateActive = useCallback((url: string) => {
    const id = activeIdRef.current;
    const tab = tabsRef.current.find((entry) => entry.id === id);
    if (!tab) return;
    if (tab.kind === "task") {
      const hasMessages = tab.threadId === chat.thread.id && chat.thread.messages.length > 0;
      if (hasMessages) {
        openUrlInNewTab(url);
        return;
      }
      setTabs((prev) =>
        prev.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                kind: "web",
                src: url,
                url,
                title: "",
                loading: true,
                error: undefined,
                favicon: undefined,
                threadId: undefined,
                sourceTabId: undefined,
              }
            : entry,
        ),
      );
    } else {
      webviewsRef.current.get(id)?.loadURL(url).catch(() => {});
      setTabs((prev) => prev.map((entry) => (entry.id === id ? { ...entry, url, loading: true } : entry)));
    }
  }, [chat.thread.id, chat.thread.messages.length, openUrlInNewTab]);

  const activateTab = useCallback(
    (id: string) => {
      const tab = tabsRef.current.find((entry) => entry.id === id);
      if (!tab) return;
      if (tab.kind === "task" && !privateMode) {
        if (chat.busy) {
          setToast("Let the current answer finish first");
          return;
        }
        if (tab.threadId && tab.threadId !== chat.thread.id) {
          void chat.openThread(tab.threadId).then((loaded) => {
            if (loaded) {
              setActiveId(id);
              return;
            }
            const fresh = chat.startNew();
            setTabs((prev) => prev.map((entry) => (entry.id === id ? { ...entry, threadId: fresh.id, title: fresh.title } : entry)));
            setActiveId(id);
          });
          return;
        }
        if (!tab.threadId) {
          const fresh = chat.startNew();
          setTabs((prev) => prev.map((entry) => (entry.id === id ? { ...entry, threadId: fresh.id, title: fresh.title } : entry)));
        }
      }
      setActiveId(id);
    },
    [chat, privateMode],
  );

  const newTask = useCallback(
    (projectId?: string) => {
      if (chat.busy) {
        setToast("Let the current answer finish first");
        return;
      }
      const thread = privateMode ? null : chat.startNew();
      if (thread && typeof projectId === "string" && projectsRef.current.some((project) => project.id === projectId)) {
        chat.setProject(projectId);
      }
      const tab = makeTaskTab(thread?.id, activeSpaceIdRef.current);
      setTabs((prev) => [...prev, tab]);
      setActiveId(tab.id);
      setPaletteOpen(false);
      setBubbleOpen(false);
      setProfileOpen(false);
      setComposerFocus((value) => value + 1);
    },
    [chat, privateMode],
  );

  const newWebTab = useCallback(() => {
    if (privateMode) return;
    const tab = makeWebTab("about:blank", activeSpaceIdRef.current);
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
    setOmniboxFocus((value) => value + 1);
  }, [privateMode]);

  const closeTab = useCallback(
    (id: string) => {
      const current = tabsRef.current;
      const workspaceId = activeSpaceIdRef.current;
      const currentWorkspace = current.filter((tab) => (tab.workspaceId ?? "default") === workspaceId);
      const index = currentWorkspace.findIndex((tab) => tab.id === id);
      const closed = current.find((tab) => tab.id === id);
      if (!closed) return;
      if (closed.kind === "web" && closed.url) {
        closedTabsRef.current = [...closedTabsRef.current.slice(-9), closed.url];
        setRecentlyClosedTabs((items) => [...items.slice(-9), closed.url]);
      }
      const remaining = current.filter((tab) => tab.id !== id);
      const remainingWorkspace = remaining.filter((tab) => (tab.workspaceId ?? "default") === workspaceId);
      if (remainingWorkspace.length === 0) {
        const fresh = makeTaskTab(privateMode ? undefined : chat.startNew().id, workspaceId);
        setTabs([...remaining, fresh]);
        setActiveId(fresh.id);
        return;
      }
      setTabs(remaining);
      if (id === activeIdRef.current) {
        const fallback = remainingWorkspace[Math.min(Math.max(index, 0), remainingWorkspace.length - 1)];
        setActiveId(fallback.id);
      }
    },
    [chat, privateMode],
  );

  const deleteThread = useCallback(
    (threadId: string) => {
      if (chat.busy && chat.thread.id === threadId) {
        setToast("Let the current answer finish first");
        return;
      }
      window.loom?.threads.delete(threadId).catch(() => {});
      setThreads((prev) => prev.filter((thread) => thread.id !== threadId));
      const current = tabsRef.current;
      const remaining = current.filter((tab) => !(tab.kind === "task" && tab.threadId === threadId));
      if (remaining.length === current.length) {
        if (chat.thread.id === threadId) chat.startNew();
        return;
      }
      if (chat.thread.id === threadId && !chat.busy) chat.startNew();
      const workspaceId = activeSpaceIdRef.current;
      const remainingWorkspace = remaining.filter((tab) => (tab.workspaceId ?? "default") === workspaceId);
      if (remainingWorkspace.length === 0) {
        const fresh = makeTaskTab(privateMode ? undefined : chat.thread.id, workspaceId);
        setTabs([...remaining, fresh]);
        setActiveId(fresh.id);
        return;
      }
      setTabs(remaining);
      if (!remainingWorkspace.some((tab) => tab.id === activeIdRef.current)) setActiveId(remainingWorkspace[remainingWorkspace.length - 1].id);
    },
    [chat, privateMode],
  );

  const reopenClosed = useCallback(() => {
    const url = closedTabsRef.current.pop();
    if (url) {
      setRecentlyClosedTabs((items) => items.slice(0, -1));
      openUrlInNewTab(url);
    }
  }, [openUrlInNewTab]);

  const restoreClosedUrl = useCallback((url: string) => {
    const index = closedTabsRef.current.lastIndexOf(url);
    if (index >= 0) closedTabsRef.current.splice(index, 1);
    setRecentlyClosedTabs((items) => { const next = [...items]; const itemIndex = next.lastIndexOf(url); if (itemIndex >= 0) next.splice(itemIndex, 1); return next; });
    openUrlInNewTab(url);
  }, [openUrlInNewTab]);

  const reloadActive = useCallback(() => {
    webviewsRef.current.get(activeIdRef.current)?.reload();
  }, []);
  const stopActive = useCallback(() => {
    webviewsRef.current.get(activeIdRef.current)?.stop();
  }, []);
  const backActive = useCallback(() => {
    webviewsRef.current.get(activeIdRef.current)?.goBack();
  }, []);
  const forwardActive = useCallback(() => {
    webviewsRef.current.get(activeIdRef.current)?.goForward();
  }, []);
  const toggleMuteActive = useCallback(() => {
    const id = activeIdRef.current;
    const el = webviewsRef.current.get(id);
    if (!el) return;
    try {
      const muted = !el.isAudioMuted();
      el.setAudioMuted(muted);
      updateTab(id, { audioMuted: muted });
    } catch {
      // Audio controls are unavailable until the webview has initialized.
    }
  }, [updateTab]);

  const retryTab = useCallback(
    (id: string) => {
      const el = webviewsRef.current.get(id);
      if (!el) return;
      updateTab(id, { error: undefined, loading: true });
      el.reload();
    },
    [updateTab],
  );

  const registerWebview = useCallback((id: string, el: WebviewElement | null) => {
    if (el) webviewsRef.current.set(id, el);
    else webviewsRef.current.delete(id);
  }, []);

  const extractTab = useCallback(async (tabId: string): Promise<Attachment | null> => {
    const el = webviewsRef.current.get(tabId);
    if (!el) return null;
    try {
      const data = (await el.executeJavaScript(
        `(() => {
          const meta = document.querySelector('meta[name="description"]') || document.querySelector('meta[property="og:description"]');
          const selection = String(window.getSelection ? window.getSelection() : '').trim();
          const body = String((document.body && document.body.innerText) || '').replace(/\\s+/g, ' ').trim();
          return {
            title: document.title || location.href,
            url: location.href,
            description: (meta && meta.getAttribute('content')) || '',
            selection: selection.slice(0, 4000),
            text: body.slice(0, 12000)
          };
        })()`,
        true,
      )) as { title: string; url: string; description: string; selection: string; text: string };
      return {
        tabId,
        title: data.title,
        url: data.url,
        description: data.description.slice(0, 500),
        text: data.text,
        selection: data.selection || undefined,
      };
    } catch {
      return null;
    }
  }, []);

  const attachTab = useCallback(
    async (tabId: string) => {
      if (attachmentsRef.current.some((attachment) => attachment.tabId === tabId)) return;
      const attachment = await extractTab(tabId);
      if (attachment) {
        setAttachments((prev) =>
          prev.some((entry) => entry.tabId === tabId) ? prev : [...prev, attachment],
        );
      }
    },
    [extractTab],
  );

  const waitForTabReady = useCallback(
    (tabId: string, timeoutMs = 25_000) =>
      new Promise<"ready" | "error" | "timeout">((resolve) => {
        const started = Date.now();
        const tick = () => {
          const tab = tabsRef.current.find((entry) => entry.id === tabId);
          if (tab?.error) return resolve("error");
          if (tab && !tab.loading && tab.url) return resolve("ready");
          if (Date.now() - started > timeoutMs) return resolve("timeout");
          window.setTimeout(tick, 300);
        };
        tick();
      }),
    [],
  );

  const runAction = useCallback(
    async (action: ChatAction) => {
      if (privateMode || action.status !== "pending") return;
      const workspaceId = activeSpaceIdRef.current;
      const taskTab = tabsRef.current.find((tab) => (tab.workspaceId ?? "default") === workspaceId && tab.kind === "task" && tab.threadId === chat.thread.id);
      chat.updateAction(action.id, { status: "running" });

      let target: Tab | undefined;
      if (action.type === "open" && action.url) {
        const wanted = action.url.replace(/\/+$/, "");
        target = tabsRef.current.find(
          (entry) => (entry.workspaceId ?? "default") === workspaceId && entry.kind === "web" && (entry.url ?? "").replace(/\/+$/, "") === wanted,
        );
        if (!target) {
          target = makeWebTab(action.url, activeSpaceIdRef.current);
          setTabs((prev) => [...prev, target!]);
        }
      } else {
        const sourceId = taskTab?.sourceTabId;
        target =
          (sourceId
            ? tabsRef.current.find((entry) => entry.id === sourceId && entry.kind === "web")
            : undefined) ?? [...tabsRef.current].reverse().find((entry) => entry.kind === "web");
      }

      if (!target) {
        chat.updateAction(action.id, { status: "error", detail: "No page is open to read yet." });
        return;
      }

      const tabId = target.id;
      if (target.loading || !target.url) {
        const state = await waitForTabReady(tabId);
        if (state !== "ready") {
          chat.updateAction(action.id, {
            status: "error",
            detail: state === "timeout" ? "The page took too long to load." : "The page didn’t load.",
          });
          return;
        }
      }

      const attachment = await extractTab(tabId);
      if (!attachment) {
        chat.updateAction(action.id, { status: "error", detail: "Couldn’t read that page." });
        return;
      }

      window.loom?.usage.add({ kind: "action" }).catch(() => {});
      chat.updateAction(action.id, {
        status: "done",
        url: attachment.url,
        detail: `${attachment.title} · ${hostOf(attachment.url)}`,
      });
      setToast(action.type === "open" ? `Opened ${hostOf(attachment.url)}` : `Read ${hostOf(attachment.url)}`);
      chat.send({
        text: `${action.type === "open" ? "Opened" : "Read"} ${attachment.url}`,
        attachments: [attachment],
        event: true,
      });
    },
    [chat, extractTab, privateMode, waitForTabReady],
  );

  useEffect(() => {
    runActionRef.current = runAction;
  }, [runAction]);

  const skipAction = useCallback(
    (action: ChatAction) => {
      if (action.status !== "pending") return;
      chat.updateAction(action.id, { status: "skipped" });
    },
    [chat],
  );

  const askLoom = useCallback(
    async (text: string, opts: { skill?: Skill; usePage?: boolean; attachments?: Attachment[] } = {}) => {
      if (privateMode) return;
      if (chat.busy) {
        setToast("Let the current answer finish first");
        return;
      }
      setPaletteOpen(false);
      setSettingsOpen(false);
      setBubbleOpen(false);

      const active = activeTabRef.current;
      let target = active.kind === "task" ? active : null;

      if (!target) {
        const thread = chat.startNew();
        const tab: Tab = {
          ...makeTaskTab(thread.id, activeSpaceIdRef.current),
          sourceTabId: active.kind === "web" ? active.id : undefined,
        };
        setTabs((prev) => [...prev, tab]);
        setActiveId(tab.id);
        target = tab;
      } else if (target.threadId && target.threadId !== chat.thread.id) {
        const loaded = await chat.openThread(target.threadId);
        if (!loaded) {
          const fresh = chat.startNew();
          target = { ...target, threadId: fresh.id };
          setTabs((prev) => prev.map((tab) => (tab.id === target!.id ? { ...tab, threadId: fresh.id } : tab)));
        }
      }

      const collected: Attachment[] = [];
      const skill = opts.skill;
      const sourceId = (active.kind === "web" ? active.id : undefined) ?? target.sourceTabId;
      const usePage = opts.usePage ?? pagePinnedRef.current;

      if (skill?.needs === "tabs2") {
        const webTabs = tabsRef.current.filter((tab) => (tab.workspaceId ?? "default") === activeSpaceIdRef.current && tab.kind === "web");
        const ordered = [...webTabs]
          .sort((a, b) => (a.id === active.id ? -1 : b.id === active.id ? 1 : 0))
          .slice(0, 3);
        for (const tab of ordered) {
          const attachment = await extractTab(tab.id);
          if (attachment) collected.push(attachment);
        }
      } else if (sourceId && (skill?.needs === "page" || usePage)) {
        const attachment = await extractTab(sourceId);
        if (attachment) collected.push(attachment);
      }

      for (const extra of opts.attachments ?? []) {
        if (extra && !collected.some((entry) => entry.tabId === extra.tabId)) collected.push(extra);
      }
      for (const attachment of attachmentsRef.current) {
        if (!collected.some((entry) => entry.tabId === attachment.tabId)) collected.push(attachment);
      }

      chat.send({ text, skill, attachments: collected });
      setAttachments([]);
    },
    [chat, extractTab, privateMode],
  );

  const openThread = useCallback(
    async (threadId: string) => {
      if (privateMode) return;
      if (chat.busy) {
        setToast("Let the current answer finish first");
        return;
      }
      const existing = tabsRef.current.find((tab) => tab.kind === "task" && tab.threadId === threadId);
      if (existing) {
        setActiveSpaceId(existing.workspaceId ?? "default");
        activateTab(existing.id);
        return;
      }
      const loaded = await chat.openThread(threadId);
      if (!loaded) {
        setToast("That task isn’t stored anymore");
        return;
      }
      const tab = makeTaskTab(loaded.id, activeSpaceIdRef.current);
      tab.title = loaded.title;
      setTabs((prev) => [...prev, tab]);
      setActiveId(tab.id);
      setPaletteOpen(false);
    },
    [activateTab, chat, privateMode],
  );

  const toggleSplitView = useCallback(() => {
    if (splitIds) { setSplitIds(null); return; }
    const available = tabsRef.current.filter((tab) => (tab.workspaceId ?? "default") === activeSpaceIdRef.current && tab.kind === "web");
    if (available.length >= 2) setSplitIds([available[0].id, available[1].id]);
    else {
      const first = available[0];
      if (!first) { setToast("Open a web page to use Split View"); return; }
      const second = makeWebTab("about:blank", activeSpaceIdRef.current);
      setTabs((current) => [...current, second]);
      setSplitIds([first.id, second.id]);
      setToast("A second tab is ready in Split View");
    }
  }, [splitIds]);

  const toggleReadingMode = useCallback(() => {
    const webview = webviewsRef.current.get(activeIdRef.current);
    if (!webview || activeTabRef.current.kind !== "web") { setToast("Open a web page to use Reading Mode"); return; }
    const script = '(() => { const id = "ordinal-reading-mode-style"; const existing = document.getElementById(id); if (existing) { existing.remove(); return false; } const style = document.createElement("style"); style.id = id; style.textContent = "html,body{background:#f7f4ed!important;color:#25231f!important}body{max-width:760px!important;margin:48px auto!important;padding:32px!important;font-family:Georgia,serif!important;font-size:18px!important;line-height:1.8!important}nav,aside,footer,header,[role=navigation],[role=banner],[role=contentinfo],.ad,.ads,.advertisement{display:none!important}img,video{max-width:100%!important;height:auto!important}"; document.head.appendChild(style); return true; })()';
    void webview.executeJavaScript(script, true).then((enabled) => setToast(enabled ? "Reading Mode enabled" : "Reading Mode disabled")).catch(() => setToast("This page does not allow Reading Mode"));
  }, []);

  const askPage = useCallback(() => {
    if (privateMode || chat.busy) return;
    const active = activeTabRef.current;
    if (active.kind !== "web") return;
    const thread = chat.startNew();
    const tab: Tab = { ...makeTaskTab(thread.id, activeSpaceIdRef.current), sourceTabId: active.id };
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
    setComposerFocus((value) => value + 1);
  }, [chat, privateMode]);

  const expandBubble = useCallback(() => {
    setBubbleOpen(false);
    if (privateMode) return;
    const existing = tabsRef.current.find((tab) => tab.kind === "task" && tab.threadId === chat.thread.id);
    if (existing) {
      setActiveSpaceId(existing.workspaceId ?? "default");
      setActiveId(existing.id);
      return;
    }
    const tab = makeTaskTab(chat.thread.id, activeSpaceIdRef.current);
    tab.title = chat.thread.title;
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
  }, [chat.thread.id, chat.thread.title, privateMode]);

  useEffect(() => {
    if (!window.loom) return;
    let cancelled = false;
    window.loom.settings
      .get()
      .then((value) => {
        if (cancelled) return;
        setSettings(value);
        setRailOpen(value.sidebarOpen);
        setSetupOpen(!value.onboarded);
      })
      .catch(() => {});
    window.loom.ai.models().then((value) => !cancelled && setModels(value)).catch(() => {});
    window.loom.history.list(10).then((value) => !cancelled && setRecentHistory(value)).catch(() => {});
    window.loom.threads.list().then((value) => !cancelled && setThreads(value)).catch(() => {});
    window.loom.projects.list().then((value) => !cancelled && setProjects(value)).catch(() => {});
    window.loom.memory.list().then((value) => !cancelled && setMemory(value)).catch(() => {});
    const off = window.loom.onOpenTab((url) => openUrlInNewTab(url));
    return () => {
      cancelled = true;
      off?.();
    };
  }, [openUrlInNewTab]);

  useEffect(() => {
    if (!settings) return;
    const apply = () => {
      const dark =
        settings.theme === "dark" ||
        (settings.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [settings]);

  useEffect(() => {
    document.title =
      activeTab.kind === "web" && activeTab.title
        ? `${activeTab.title} — Ordinal`
        : activeTab.kind === "task" && chat.thread.title !== "New task"
          ? `${chat.thread.title} — Ordinal`
          : "Ordinal";
  }, [activeTab.kind, activeTab.title, chat.thread.title]);

  useEffect(() => {
    if (!window.loom || privateMode) return;
    const timer = window.setTimeout(() => {
      window.loom?.history.list(10).then(setRecentHistory).catch(() => {});
    }, 700);
    return () => window.clearTimeout(timer);
  }, [activeId, activeTab.url, activeTab.title, privateMode]);

  useEffect(() => {
    if (privateMode) return;
    const thread = chat.thread;
    setTabs((prev) =>
      prev.map((tab) =>
        tab.kind === "task" &&
        tab.id === activeIdRef.current &&
        tab.threadId === thread.id &&
        tab.title !== thread.title
          ? { ...tab, title: thread.title }
          : tab,
      ),
    );
  }, [chat.thread.id, chat.thread.title, privateMode]);

  useEffect(() => {
    if (!window.loom) return;
    window.loom.threads.list().then(setThreads).catch(() => {});
  }, [chat.thread.id, chat.thread.updatedAt]);

  useEffect(() => {
    if (settingsOpen && window.loom) {
      window.loom.memory.list().then(setMemory).catch(() => {});
    }
  }, [settingsOpen, chat.thread.messages.length]);

  useEffect(() => {
    if (profileOpen && window.loom) {
      window.loom.memory.list().then(setMemory).catch(() => {});
      window.loom.projects.list().then(setProjects).catch(() => {});
      window.loom.threads.list().then(setThreads).catch(() => {});
    }
  }, [profileOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!window.loom) return;
    if (!privateMode) window.loom.downloads.list().then(setDownloads).catch(() => {});
    return window.loom.onDownloadEvent((event) => {
      if (!privateMode && event.id) {
        setDownloads((previous) => {
          const next = previous.filter((entry) => entry.id !== event.id);
          return [event, ...next].slice(0, 100);
        });
      }
      if (event.state === "started") setToast(`Downloading ${event.filename}…`);
      else if (event.state === "completed") setToast(`Download saved: ${event.filename}`);
      else if (event.state === "interrupted") setToast(`Download interrupted: ${event.filename}`);
      else if (event.state === "cancelled") setToast(`Download cancelled: ${event.filename}`);
    });
  }, [privateMode]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const webview = () => webviewsRef.current.get(activeIdRef.current);
      if (mod && key === "j") {
        event.preventDefault();
        if (!privateMode) setDownloadsOpen((value) => !value);
        return;
      }
      if (event.altKey && event.shiftKey && key === "k") {
        event.preventDefault();
        const workspaceId = activeSpaceIdRef.current;
        const current = tabsRef.current.find((tab) => tab.id === activeIdRef.current);
        setTabs((all) => all.filter((tab) => (tab.workspaceId ?? "default") !== workspaceId || tab.id === current?.id));
        closedTabsRef.current = [];
        setRecentlyClosedTabs([]);
        setToast("Closed all other tabs");
        return;
      }
      if (mod && key === "k" && !event.shiftKey) {
        event.preventDefault();
        setPaletteOpen((value) => !value);
        return;
      }
      if (mod && event.shiftKey && key === "n") {
        event.preventDefault();
        if (!privateMode) window.loom?.window.openPrivate();
        return;
      }
      if (mod && event.key === ",") {
        event.preventDefault();
        if (!privateMode) setSettingsOpen(true);
        return;
      }
      if (mod && key === "l") {
        event.preventDefault();
        if (activeTabRef.current.kind === "web") setOmniboxFocus((value) => value + 1);
        else newWebTab();
        return;
      }
      if (mod && event.shiftKey && key === "t") {
        event.preventDefault();
        reopenClosed();
        return;
      }
      if (mod && key === "t") {
        event.preventDefault();
        newWebTab();
        return;
      }
      if (mod && key === "n") {
        event.preventDefault();
        void window.loom?.window.openNew();
        return;
      }
      if (mod && key === "p") {
        event.preventDefault();
        if (activeTabRef.current.kind === "web") webviewsRef.current.get(activeIdRef.current)?.print();
        return;
      }
      if (mod && key === "tab") {
        event.preventDefault();
        const current = tabsRef.current;
        if (current.length > 1) {
          const index = current.findIndex((tab) => tab.id === activeIdRef.current);
          const direction = event.shiftKey ? -1 : 1;
          const next = (index + direction + current.length) % current.length;
          activateTab(current[next].id);
        }
        return;
      }
      if (mod && key === "w") {
        event.preventDefault();
        closeTab(activeIdRef.current);
        return;
      }
      if (mod && key === "b") {
        event.preventDefault();
        if (!privateMode) setRailOpen((value) => !value);
        return;
      }
      if (event.key === "F5" || (mod && key === "r")) {
        event.preventDefault();
        webview()?.reload();
        return;
      }
      if (mod && key === "[") {
        event.preventDefault();
        webview()?.goBack();
        return;
      }
      if (mod && key === "]") {
        event.preventDefault();
        webview()?.goForward();
        return;
      }
      if (mod && /^[1-9]$/.test(event.key)) {
        const tab = tabsRef.current[Number(event.key) - 1];
        if (tab) {
          event.preventDefault();
          activateTab(tab.id);
        }
        return;
      }
      if (mod && (event.key === "=" || event.key === "+")) {
        event.preventDefault();
        const el = webview();
        if (el) {
          zoomRef.current = Math.min(2, zoomRef.current + 0.1);
          el.setZoomFactor(zoomRef.current);
        }
        return;
      }
      if (mod && event.key === "-") {
        event.preventDefault();
        const el = webview();
        if (el) {
          zoomRef.current = Math.max(0.5, zoomRef.current - 0.1);
          el.setZoomFactor(zoomRef.current);
        }
        return;
      }
      if (event.key === "Escape") {
        setPaletteOpen(false);
        setSettingsOpen(false);
        setBubbleOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activateTab, closeTab, newTask, newWebTab, privateMode, reopenClosed]);

  useEffect(() => {
    window.__loomSmoke = {
      navigate: (url) => navigateActive(url),
      setTheme: (theme) => {
        document.documentElement.dataset.theme = theme;
      },
      openSidebar: () => setRailOpen(true),
      newTask: () => newTask(),
      openProfile: () => openProfile("activity"),
      ask: (text) => {
        void askLoom(text);
      },
      state: () => {
        const tab = tabsRef.current.find((entry) => entry.id === activeIdRef.current);
        return { url: tab?.url ?? "", loading: Boolean(tab?.loading), chatDone: smokeDoneRef.current };
      },
    };
  }, [navigateActive, askLoom, newTask, openProfile]);

  if (!settings) {
    return (
      <div className="boot">
        <span className="boot-orb">✳</span>
        <span className="boot-word">ordinal</span>
      </div>
    );
  }

  const showBubble = !privateMode && settings.bubbleEnabled && activeTab.kind === "web";
  const toggleTheme = () =>
    patchSettings({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" });

  return (
    <div className="loom-shell">
      <OrdinalStudio activeSpaceId={activeSpaceId} tabs={visibleTabs} history={recentHistory} activeId={activeTab.id} privateMode={privateMode} onSelectTab={activateTab} onOpenUrl={openUrlInNewTab} onAsk={(prompt, usePage) => void askLoom(prompt, { usePage })} onCompare={(prompt) => { const skill = BUILTIN_SKILLS.find((item) => item.id === "compare"); void askLoom(prompt, { skill, usePage: false }); }} splitEnabled={Boolean(splitIds)} onToggleReadingMode={toggleReadingMode} onOpenPrivacy={() => setPrivacyOpen(true)} onOpenImport={() => { setSettingsInitialSection("memory"); setSettingsOpen(true); }} recentlyClosedTabs={privateMode ? [] : recentlyClosedTabs} onRestoreClosed={restoreClosedUrl} onSwitchWorkspace={(spaceId, savedTabs) => { setActiveSpaceId(spaceId); const existing = tabsRef.current.filter((tab) => (tab.workspaceId ?? "default") === spaceId); const hasLiveWebTabs = existing.some((tab) => tab.kind === "web"); if (existing.length && (hasLiveWebTabs || !savedTabs.length)) setActiveId(existing[0].id); else { const restored = normalizeWorkflowSteps(savedTabs).map((item) => makeWebTab(item.url, spaceId)); if (!restored.length && existing.length) setActiveId(existing[0].id); else if (!restored.length) { const fresh = makeTaskTab(privateMode ? undefined : chat.thread.id, spaceId); setTabs((current) => [...current, fresh]); setActiveId(fresh.id); } else { setTabs((current) => [...current, ...restored]); setActiveId(restored[0].id); } } setSplitIds(null); setToast("Workspace switched"); }} onDeleteWorkspace={(spaceId) => { setTabs((current) => current.filter((tab) => (tab.workspaceId ?? "default") !== spaceId)); }} onRunWorkflow={(steps) => { const created = normalizeWorkflowSteps(steps).map((item) => makeWebTab(item.url, activeSpaceIdRef.current)); if (!created.length) return; setTabs((current) => [...current, ...created]); setActiveId(created[0].id); setToast("Approved workflow opened " + created.length + " pages"); }} onCleanDuplicates={() => { const seen = new Set<string>(); const workspaceId = activeSpaceIdRef.current; const current = tabsRef.current; const duplicates = new Set<string>(); for (const tab of current) { if ((tab.workspaceId ?? "default") !== workspaceId || tab.kind !== "web" || !tab.url) continue; let key = tab.url; try { const url = new URL(tab.url); url.hash = ""; key = url.toString().replace(/\/$/, ""); } catch {} if (seen.has(key)) duplicates.add(tab.id); else seen.add(key); } if (!duplicates.size) { setToast("No duplicate tabs found"); return; } const remaining = current.filter((tab) => !duplicates.has(tab.id)); const visibleRemaining = remaining.filter((tab) => (tab.workspaceId ?? "default") === workspaceId); if (!visibleRemaining.length) { const fresh = makeTaskTab(privateMode ? undefined : chat.thread.id, workspaceId); setTabs([...remaining, fresh]); setActiveId(fresh.id); } else { setTabs(remaining); if (duplicates.has(activeIdRef.current)) setActiveId(visibleRemaining[0].id); } setToast("Closed " + duplicates.size + " duplicate tabs in this workspace"); }} onFocusMode={(enabled) => setRailOpen(!enabled)} onToggleSplit={toggleSplitView} onRestore={(saved) => { const restored = saved.map((item) => makeWebTab(item.url, activeSpaceIdRef.current)); setTabs((current) => [...current, ...restored]); if (restored[0]) setActiveId(restored[0].id); setToast("Restored " + restored.length + " pages"); }} />
      <TitleBar
        tabs={visibleTabs}
        activeId={activeTab.id}
        privateMode={privateMode}
        railOpen={railOpen}
        tabOrientation={tabOrientation}
        onToggleTabOrientation={() => setTabOrientation((value) => value === "horizontal" ? "vertical" : "horizontal")}
        theme={settings.theme}
        onSelect={activateTab}
        onClose={closeTab}
        onNewTask={newTask}
        onNewTab={newWebTab}
        onToggleRail={() => {
          const next = !railOpen;
          setRailOpen(next);
          patchSettings({ sidebarOpen: next });
        }}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenProfile={() => openProfile("activity")}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenDownloads={() => setDownloadsOpen(true)}
        onOpenWhatsNew={() => setWhatsNewOpen(true)}
        onNewPrivate={() => window.loom?.window.openPrivate()}
        onNewWindow={() => void window.loom?.window.openNew()}
        onCleanTabs={() => {
          const workspaceId = activeSpaceIdRef.current;
          const current = tabsRef.current.find((tab) => tab.id === activeIdRef.current);
          setTabs((all) => all.filter((tab) => (tab.workspaceId ?? "default") !== workspaceId || tab.id === current?.id));
          closedTabsRef.current = [];
          setToast("Closed all other tabs in this workspace");
        }}
        onImportBrowser={() => setSettingsOpen(true)}
        onOpenHistory={() => setSettingsOpen(true)}
        onOpenBookmarks={() => setSettingsOpen(true)}
        onPrint={() => {
          if (activeTabRef.current.kind === "web") webviewsRef.current.get(activeIdRef.current)?.print();
          else setToast("Print is available on web pages");
        }}
        onSetDefaultBrowser={() => {
          window.loom?.app.openDefaultApps().catch((error) => setToast(String((error as Error)?.message ?? error)));
        }}
        onQuit={() => void window.loom?.app.quit()}
        onPeek={async (id) => { try { const view = webviewsRef.current.get(id); if (!view?.capturePage) return null; const image = await view.capturePage(); return image.toDataURL(); } catch { return null; } }}
        onCheckUpdates={() => {
          window.loom?.updates.status().then(async (state) => {
            if (state.status === "downloaded") {
              await window.loom?.updates.install();
              return undefined;
            }
            return window.loom?.updates.check();
          }).then((state) => {
            if (state) setToast(state.message);
          }).catch((error) => setToast(String((error as Error)?.message ?? error)));
        }}
      />
      <div className="body-row">
        {tabOrientation === "vertical" && (
          <VerticalTabRail
            tabs={visibleTabs}
            activeId={activeTab.id}
            privateMode={privateMode}
            width={verticalTabWidth}
            compact={compactVerticalTabs}
            onWidthChange={setVerticalTabWidth}
            onToggleCompact={() => setCompactVerticalTabs((value) => !value)}
            onSelect={activateTab}
            onClose={closeTab}
            onNewTab={newWebTab}
            onNewTask={newTask}
          />
        )}
        {!privateMode && (
          <TaskRail
            open={railOpen}
            threads={threads}
            tabs={visibleTabs}
            projects={projects}
            activeId={activeTab.id}
            onNewTask={newTask}
            onOpenThread={(threadId) => void openThread(threadId)}
            onSelectTab={activateTab}
            onDeleteThread={deleteThread}
            onOpenApp={openUrlInNewTab}
          />
        )}
        <main className="workspace">
          <div className={`surface ${privateMode ? "is-private" : ""}`}>
            {activeTab.kind === "web" && (
              <ContentToolbar
                tab={activeTab}
                privateMode={privateMode}
                searchEngine={settings.searchEngine}
                history={recentHistory}
                focusToken={omniboxFocus}
                siteProtection={siteProtection}
                onToggleSiteProtection={() => void toggleSiteProtection()}
                onBack={backActive}
                onForward={forwardActive}
                onReload={reloadActive}
                onHome={() => { if (settings.homepage) navigateActive(settings.homepage); }}
                homepageAvailable={Boolean(settings.homepage)}
                onStop={stopActive}
                onNavigate={navigateActive}
                onAsk={(text) => void askLoom(text)}
                onAskPage={askPage}
                onOpenSettings={() => setSettingsOpen(true)}
                onNewPrivate={() => window.loom?.window.openPrivate()}
                onOpenDownloads={() => setDownloadsOpen(true)}
                onOpenWhatsNew={() => setWhatsNewOpen(true)}
                isBookmarked={Boolean(activeBookmarkId)}
                onToggleBookmark={() => void toggleBookmark()}
                onToggleMute={toggleMuteActive}
              />
            )}
            <div className={`canvas ${activeTab.kind === "task" ? "has-task" : ""}`}>
              <WebViewHost
                tabs={tabs}
                activeId={activeTab.id}
                splitIds={splitIds ?? undefined}
                partition={privateMode ? window.loom!.privatePartition : "persist:loom"}
                onUpdate={updateTab}
                onRegister={registerWebview}
                onRetry={retryTab}
              />
              {activeTab.kind === "task" && (
                <TaskView
                  tab={activeTab}
                  privateMode={privateMode}
                  searchEngine={settings.searchEngine}
                  settings={settings}
                  models={models}
                  chat={chat}
                  tabs={visibleTabs}
                  projects={projects}
                  projectId={chat.thread.projectId}
                  autonomy={chat.thread.autonomy ?? "ask"}
                  onSetProject={chat.setProject}
                  onSetAutonomy={chat.setAutonomy}
                  onOpenProjects={() => openProfile("projects")}
                  onRunAction={(action) => void runAction(action)}
                  onSkipAction={skipAction}
                  attachments={attachments}
                  pagePinned={pagePinned}
                  focusToken={composerFocus}
                  onAsk={(text, opts) => void askLoom(text, opts)}
                  onStop={chat.stop}
                  onAttachTab={attachTab}
                  onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((entry) => entry.tabId !== id))}
                  onTogglePage={() => setPagePinned((value) => !value)}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onPatchSettings={patchSettings}
                  onNavigate={navigateActive}
                />
              )}
              {showBubble && (
                <Bubble
                  open={bubbleOpen}
                  onOpenChange={setBubbleOpen}
                  chat={chat}
                  settings={settings}
                  models={models}
                  activeTab={activeTab}
                  onAsk={(text, skill) => void askLoom(text, { skill })}
                  onExpand={expandBubble}
                />
              )}
            </div>
          </div>
        </main>
      </div>

      {paletteOpen && (
        <CommandBar
          tabs={visibleTabs}
          activeId={activeTab.id}
          threads={threads}
          skills={allSkills(settings.skills)}
          history={recentHistory}
          privateMode={privateMode}
          onClose={() => setPaletteOpen(false)}
          onSelectTab={activateTab}
          onNewTab={newTask}
          onToggleSidebar={() => {
            if (!privateMode) setRailOpen((value) => !value);
          }}
          onToggleTheme={toggleTheme}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenProfile={() => openProfile("activity")}
          onNewPrivate={() => window.loom?.window.openPrivate()}
          onOpenThread={(id) => void openThread(id)}
          onNavigate={navigateActive}
          onAsk={(text) => void askLoom(text)}
          onRunSkill={(skill) => void askLoom(skill.name, { skill })}
          recentlyClosedTabs={privateMode ? [] : recentlyClosedTabs}
          onRestoreClosed={restoreClosedUrl}
          ambientLight={ambientLight}
          onToggleAmbientLight={() => setAmbientLight((value) => !value)}
          onToggleSplit={toggleSplitView}
          onToggleReadingMode={toggleReadingMode}
          onToggleFocusMode={() => setRailOpen((value) => !value)}
          onOpenPrivacy={() => setPrivacyOpen(true)}
          onAskPage={(prompt) => { if (activeTabRef.current.kind !== "web") { setToast("Open a web page to use Page Intelligence"); return; } void askLoom(prompt, { usePage: true }); }}
          onOpenImport={() => { setSettingsInitialSection("memory"); setSettingsOpen(true); }}
        />
      )}

      {setupOpen && settings && !privateMode && (
        <SetupWizard
          initialEngine={settings.searchEngine}
          onComplete={async (searchEngine) => {
            try {
              const next = await window.loom!.settings.setPreference({ searchEngine, onboarded: true });
              setSettings(next);
              setSetupOpen(false);
              setToast(`${searchEngine === "duckduckgo" ? "DuckDuckGo" : searchEngine === "google" ? "Google" : "Brave Search"} is now your search engine.`);
            } catch (error) {
              setToast(String((error as Error)?.message ?? error));
            }
          }}
        />
      )}

      {privacyOpen && settings && (
        <PrivacyDashboard
          settings={settings}
          historyCount={recentHistory.length}
          activeUrl={activeTab.kind === "web" ? activeTab.url : ""}
          siteProtection={siteProtection}
          onClose={() => setPrivacyOpen(false)}
          onToggleProtection={(enabled) => patchSettings({ adBlockingEnabled: enabled })}
          onOpenSettings={() => { setPrivacyOpen(false); setSettingsOpen(true); }}
          onClearHistory={() => { window.loom?.history.clear().then(() => { setRecentHistory([]); setToast("Browsing history cleared"); }); }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          initialSection={settingsInitialSection}
          settings={settings}
          models={models}
          memory={memory}
          onClose={() => { setSettingsOpen(false); setSettingsInitialSection(undefined); }}
          onPatch={patchSettings}
          onSetKey={setKey}
          onClearKey={clearKey}
          onTest={(payload) => window.loom!.ai.test(payload)}
          onClearHistory={() => {
            window.loom?.history.clear().then(() => {
              setRecentHistory([]);
              setToast("Browsing history cleared");
            });
          }}
          onClearMemory={() => {
            window.loom?.memory.clear().then(() => {
              setMemory([]);
              setToast("Memory notes cleared");
            });
          }}
        />
      )}

      {profileOpen && !privateMode && (
        <ProfilePanel
          initialTab={profileTab}
          threads={threads}
          projects={projects}
          memory={memory}
          onClose={() => setProfileOpen(false)}
          onSaveProject={saveProject}
          onDeleteProject={(id) => void deleteProject(id)}
          onNewTaskInProject={(id) => newTask(id)}
          onOpenTask={(id) => {
            setProfileOpen(false);
            void openThread(id);
          }}
          onAddMemory={addMemory}
          onUpdateMemory={updateMemory}
          onRemoveMemory={removeMemory}
          onOpenSettings={() => {
            setProfileOpen(false);
            setSettingsOpen(true);
          }}
        />
      )}

      {whatsNewOpen && !privateMode && (
        <WhatsNewPanel onClose={() => setWhatsNewOpen(false)} />
      )}

      {downloadsOpen && !privateMode && (
        <DownloadsPanel
          downloads={downloads}
          onClose={() => setDownloadsOpen(false)}
          onCancel={(id) => {
            window.loom?.downloads.cancel(id).then(() => setToast("Download cancelled")).catch((error) => setToast(String((error as Error)?.message ?? error)));
          }}
          onReveal={(id) => {
            window.loom?.downloads.reveal(id).catch((error) => setToast(String((error as Error)?.message ?? error)));
          }}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
