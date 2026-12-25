export type TabKind = "task" | "web";
export type Autonomy = "ask" | "auto";
export type ActionKind = "open" | "read";
export type ActionStatus = "pending" | "running" | "done" | "skipped" | "error";

export interface ChatAction {
  id: string;
  type: ActionKind;
  url?: string;
  label: string;
  status: ActionStatus;
  detail?: string;
}

export interface Tab {
  id: string;
  workspaceId?: string;
  kind: TabKind;
  src?: string;
  url: string;
  title: string;
  favicon?: string;
  audioMuted?: boolean;
  audioPlaying?: boolean;
  loading: boolean;
  canBack: boolean;
  canForward: boolean;
  error?: { code: number; description: string; url?: string };
  threadId?: string;
  sourceTabId?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  skill?: string;
  ts: number;
  streaming?: boolean;
  error?: boolean;
  event?: boolean;
  action?: ChatAction;
}

export interface Thread {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  projectId?: string;
  autonomy?: Autonomy;
}

export interface ThreadSummary {
  id: string;
  title: string;
  updatedAt: number;
  preview: string;
  projectId?: string;
}

export interface Project {
  id: string;
  name: string;
  instruction: string;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryNote {
  id: string;
  text: string;
  url?: string;
  title?: string;
  ts: number;
}

export interface UsageEntry {
  ts: number;
  kind: "chat" | "action";
  tokens?: number;
}

export interface Attachment {
  tabId: string;
  title: string;
  url: string;
  description?: string;
  text?: string;
  selection?: string;
}

export interface HistoryEntry {
  url: string;
  title: string;
  ts: number;
}

export interface Skill {
  id: string;
  name: string;
  instruction: string;
  builtin?: boolean;
  needs?: "page" | "tabs2" | "selection";
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  free: boolean;
  note?: string;
}

export interface ProviderInfo {
  id: string;
  name: string;
  subtitle: string;
  requiresKey: boolean;
  docsUrl: string;
  hint: string;
}

export interface ModelsState {
  providers: ProviderInfo[];
  models: ModelInfo[];
  ollama: { available: boolean; models: string[] };
}

export interface SiteProtectionState {
  host: string;
  allowed: boolean;
  enabled: boolean;
}

export interface SettingsData {
  provider: "ollama" | "openrouter" | "gateway";
  model: string;
  theme: "light" | "dark" | "system";
  searchEngine: "duckduckgo" | "google" | "brave" | "bing";
  homepage: string;
  startupUrls: string[];
  ollamaUrl: string;
  sidebarOpen: boolean;
  sidebarWidth: number;
  bubbleEnabled: boolean;
  adBlockingEnabled: boolean;
  adBlockingAllowlist: string[];
  adBlockingStatus: "loading" | "ready" | "disabled" | "unavailable";
  adBlockingError?: string;
  adBlockingCount: number;
  skills: { id: string; name: string; instruction: string }[];
  onboarded: boolean;
  openrouterKeySet: boolean;
  gatewayKeySet: boolean;
  version: string;
  secureStorageBackend: string;
  secureStorageProtected: boolean;
}

export interface ChatEvent {
  requestId: string;
  type: "delta" | "done" | "error";
  text?: string;
  message?: string;
  model?: string;
  provider?: string;
  aborted?: boolean;
}

export interface WebviewElement extends HTMLElement {
  capturePage?: () => Promise<{ toDataURL: () => string }>;
  loadURL: (url: string) => Promise<void>;
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  stop: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  getURL: () => string;
  executeJavaScript: (code: string, userGesture?: boolean) => Promise<unknown>;
  setZoomFactor: (factor: number) => void;
  findInPage: (text: string) => number;
  print: () => void;
  isAudioMuted: () => boolean;
  setAudioMuted: (muted: boolean) => void;
}
