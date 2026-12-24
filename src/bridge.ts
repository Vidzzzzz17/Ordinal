import type {
  SiteProtectionState,
  ChatEvent,
  HistoryEntry,
  MemoryNote,
  ModelsState,
  Project,
  SettingsData,
  Skill,
  Thread,
  ThreadSummary,
  UsageEntry,
} from "./types";

export interface PassportProfile {
  version: 1;
  displayName: string;
  username: string;
  bio: string;
  locale: string;
  avatarDataUrl: string | null;
  profileVisibility: boolean;
  customization: {
    accentColor: string;
    surface: "ivory" | "paper" | "midnight";
    header: "lavender" | "solid" | "minimal";
    typography: "modern" | "editorial";
    cornerStyle: "rounded" | "soft" | "classic";
  };
  createdAt: number;
  updatedAt: number;
}

export interface BrowserImportPreview {
  token: string;
  filename: string;
  bookmarks: number;
  history: number;
  readingList?: number;
  browserSettings?: {
    searchEngine?: "google" | "duckduckgo" | "brave" | "bing";
    homepage?: string;
    startupUrls?: string[];
  };
  sources?: string[];
}

export interface DetectedBrowserProfile {
  id: string;
  browser: "Chrome" | "Edge" | "Firefox" | "Brave" | "Arc" | "Opera" | "Vivaldi";
  profileName: string;
  bookmarksAvailable: boolean;
  historyAvailable: boolean;
  readingListAvailable?: boolean;
  preferencesAvailable?: boolean;
}

export interface BrowserBookmark {
  id: string;
  url: string;
  title: string;
  folder?: string;
  addedAt: number;
  importedAt: number;
}

export interface ReadingListItem {
  id: string;
  url: string;
  title: string;
  addedAt: number;
  readAt?: number;
  isRead: boolean;
  importedAt: number;
}

export interface DownloadRecord {
  id: string;
  filename: string;
  savePath: string;
  url: string;
  state: "started" | "progress" | "interrupted" | "completed" | "cancelled";
  receivedBytes: number;
  totalBytes: number;
  startedAt: number;
  completedAt?: number;
}

export interface UpdateState {
  status: "idle" | "unavailable" | "checking" | "current" | "downloading" | "downloaded" | "error";
  currentVersion: string;
  availableVersion: string | null;
  percent: number;
  message: string;
}

export interface BrowserExtension {
  id: string;
  name: string;
  version: string;
  path: string;
}

interface LoomBridge {
  platform: string;
  private: boolean;
  privatePartition: string;
  permissions: {
    list: () => Promise<{ origin: string; permission: "media" | "geolocation" | "notifications" }[]>;
    revoke: (origin: string, permission: "media" | "geolocation" | "notifications") => Promise<boolean>;
  };
  protection: {
    siteState: (url: string) => Promise<SiteProtectionState>;
    setSite: (url: string, allowed: boolean) => Promise<SiteProtectionState>;
  };
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximized: (callback: (maximized: boolean) => void) => () => void;
    openPrivate: () => Promise<boolean>;
    openNew: () => Promise<boolean>;
  };
  app: { info: () => Promise<{ version: string; platform: string; private: boolean }>; openDefaultApps: () => Promise<boolean>; quit: () => Promise<void> };
  updates: {
    status: () => Promise<UpdateState>;
    check: () => Promise<UpdateState>;
    install: () => Promise<boolean>;
    onStatus: (callback: (state: UpdateState) => void) => () => void;
  };
  extensions: {
    list: () => Promise<BrowserExtension[]>;
    install: () => Promise<BrowserExtension | null>;
    remove: (id: string) => Promise<boolean>;
  };
  settings: {
    get: () => Promise<SettingsData>;
    setPreference: (patch: Partial<SettingsData> & { skills?: Skill[] }) => Promise<SettingsData>;
    setKey: (provider: string, key: string) => Promise<SettingsData>;
    clearKey: (provider: string) => Promise<SettingsData>;
  };
  ai: {
    models: () => Promise<ModelsState>;
    chat: (payload: {
      requestId: string;
      provider?: string;
      model?: string;
      messages: { role: "user" | "assistant"; content: string }[];
      context?: { title: string; url: string; description?: string; text?: string; selection?: string }[];
      skill?: { name: string; instruction: string };
      project?: { name: string; instruction: string };
      agent?: boolean;
      temperature?: number;
    }) => Promise<{ ok: boolean; text: string; model: string; provider: string }>;
    abort: (requestId: string) => Promise<boolean>;
    test: (payload: { provider?: string; key?: string; model?: string; url?: string }) => Promise<{
      ok: boolean;
      model?: string;
      models?: string[];
    }>;
    onEvent: (callback: (event: ChatEvent) => void) => () => void;
  };
  history: {
    add: (visit: { url: string; title?: string }) => Promise<void>;
    list: (limit?: number) => Promise<HistoryEntry[]>;
    clear: () => Promise<boolean>;
  };
  threads: {
    list: () => Promise<ThreadSummary[]>;
    save: (thread: Thread) => Promise<boolean>;
    get: (id: string) => Promise<Thread | null>;
    delete: (id: string) => Promise<boolean>;
  };
  memory: {
    add: (note: { text: string; url?: string; title?: string }) => Promise<boolean>;
    list: () => Promise<MemoryNote[]>;
    update: (id: string, text: string) => Promise<boolean>;
    remove: (id: string) => Promise<boolean>;
    clear: () => Promise<boolean>;
  };
  projects: {
    list: () => Promise<Project[]>;
    save: (project: { id?: string; name: string; instruction?: string }) => Promise<{ project: Project; projects: Project[] }>;
    delete: (id: string) => Promise<Project[]>;
  };
  usage: {
    add: (entry: { kind: "chat" | "action"; tokens?: number }) => Promise<boolean>;
    list: (limit?: number) => Promise<UsageEntry[]>;
  };
  migration: {
    discover: () => Promise<DetectedBrowserProfile[]>;
    selectDiscovered: (profileIds: string[]) => Promise<BrowserImportPreview>;
    select: () => Promise<BrowserImportPreview | null>;
    commit: (token: string, approvedSettings?: { searchEngine?: boolean; homepage?: boolean; startupUrls?: boolean }) => Promise<{ importedBookmarks: number; importedHistory: number; importedReadingList: number; totalBookmarks: number; totalReadingList: number; appliedSettings?: { searchEngine?: "google" | "duckduckgo" | "brave"; homepage?: string; startupUrls?: string[] } }>;
  };
  readingList: {
    list: (limit?: number) => Promise<ReadingListItem[]>;
    remove: (id: string) => Promise<boolean>;
  };
  bookmarks: {
    list: (limit?: number) => Promise<BrowserBookmark[]>;
    add: (bookmark: { url: string; title?: string }) => Promise<BrowserBookmark>;
    remove: (id: string) => Promise<boolean>;
    find: (url: string) => Promise<BrowserBookmark | null>;
  };
  passport: {
    get: () => Promise<PassportProfile>;
    update: (patch: Partial<Pick<PassportProfile, "displayName" | "username" | "bio" | "locale" | "avatarDataUrl" | "profileVisibility">> & { customization?: Partial<PassportProfile["customization"]> }) => Promise<PassportProfile>;
    export: () => Promise<string>;
    delete: () => Promise<boolean>;
  };
  browser: { openTab: (url: string) => Promise<boolean> };
  downloads: {
    list: () => Promise<DownloadRecord[]>;
    cancel: (id: string) => Promise<boolean>;
    reveal: (id: string) => Promise<boolean>;
  };
  shell: { openExternal: (url: string) => Promise<void> };
  onOpenTab: (callback: (url: string) => void) => () => void;
  onDownloadEvent: (callback: (event: DownloadRecord) => void) => () => void;
}

declare global {
  interface Window {
    loom?: LoomBridge;
    __loomSmoke?: {
      navigate: (url: string) => void;
      setTheme: (theme: "light" | "dark") => void;
      openSidebar: () => void;
      newTask: () => void;
      ask: (text: string) => void;
      openProfile?: () => void;
      state: () => { url: string; loading: boolean; chatDone: boolean };
    };
  }
}

export const bridge = (): LoomBridge | undefined => window.loom;
export const isElectron = (): boolean => Boolean(window.loom);
