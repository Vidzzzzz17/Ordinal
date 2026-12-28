import { useEffect, useRef, useState } from "react";
import {
  History,
  KeyRound,
  MessageSquare,
  Plug,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
  X,
  Check,
  Info,
  Puzzle,
} from "lucide-react";
import type { MemoryNote, ModelsState, SettingsData, Skill } from "../types";
import type { BrowserBookmark, BrowserExtension, BrowserImportPreview, DetectedBrowserProfile, ReadingListItem, UpdateState } from "../bridge";
import { allSkills } from "../lib/skills";
import { HEAT_WEEKS, buildHeat, topHosts } from "../lib/stats";
import { hostOf, timeAgo } from "../lib/util";
import { LoomGlyph, SectionLabel, Toggle } from "./ui";

interface SettingsModalProps {
  initialSection?: string;
  settings: SettingsData;
  models: ModelsState | null;
  memory: MemoryNote[];
  onClose: () => void;
  onPatch: (patch: Partial<SettingsData>) => void;
  onSetKey: (provider: string, key: string) => Promise<void>;
  onClearKey: (provider: string) => Promise<void>;
  onTest: (payload: { provider: string; key?: string; model?: string; url?: string }) => Promise<{ ok: boolean; model?: string; models?: string[] }>;
  onClearHistory: () => void;
  onClearMemory: () => void;
}

const SECTIONS = [
  { id: "stats", label: "Your Ordinal" },
  { id: "appearance", label: "Appearance" },
  { id: "protection", label: "Protection" },
  { id: "ai", label: "Intelligence" },
  { id: "skills", label: "Skills" },
  { id: "memory", label: "Memory & data" },
  { id: "extensions", label: "Extensions" },
  { id: "about", label: "About" },
];

export function SettingsModal({
  initialSection,
  settings,
  models,
  memory,
  onClose,
  onPatch,
  onSetKey,
  onClearKey,
  onTest,
  onClearHistory,
  onClearMemory,
}: SettingsModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const [ollamaDraft, setOllamaDraft] = useState(settings.ollamaUrl);
  const [modelDraft, setModelDraft] = useState(settings.model);
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [gatewayKey, setGatewayKey] = useState("");
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [flash, setFlash] = useState<string | null>(null);
  const [skillName, setSkillName] = useState("");
  const [skillInstruction, setSkillInstruction] = useState("");
  const [importPreview, setImportPreview] = useState<BrowserImportPreview | null>(null);
  const [approvedImportSettings, setApprovedImportSettings] = useState({ searchEngine: false, homepage: false, startupUrls: false });
  const [startupUrlsDraft, setStartupUrlsDraft] = useState<string | null>(null);
  const [homepageDraft, setHomepageDraft] = useState(settings.homepage ?? "");
  const [detectedProfiles, setDetectedProfiles] = useState<DetectedBrowserProfile[]>([]);
  const [selectedProfileIds, setSelectedProfileIds] = useState<string[]>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [bookmarks, setBookmarks] = useState<BrowserBookmark[]>([]);
  const [readingList, setReadingList] = useState<ReadingListItem[]>([]);
  const [bookmarkSearch, setBookmarkSearch] = useState("");
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [bookmarkTitleDraft, setBookmarkTitleDraft] = useState("");
  const [bookmarkUrlDraft, setBookmarkUrlDraft] = useState("");
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [permissionGrants, setPermissionGrants] = useState<{ origin: string; permission: "media" | "geolocation" | "notifications" }[]>([]);
  const [permissionsBusy, setPermissionsBusy] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [extensions, setExtensions] = useState<BrowserExtension[]>([]);
  const [extensionsBusy, setExtensionsBusy] = useState(false);
  const [extensionMessage, setExtensionMessage] = useState("");
  const [stats, setStats] = useState<{
    pages: number;
    tasks: number;
    notes: number;
    skills: number;
    history: { url: string; ts: number }[];
  } | null>(null);

  useEffect(() => {
    if (!window.loom) return;
    let alive = true;
    window.loom.bookmarks.list(5000).then(setBookmarks).catch(() => {});
    if (!window.loom.private) window.loom.readingList.list(5000).then(setReadingList).catch(() => {});
    window.loom.extensions.list().then(setExtensions).catch((error) => setExtensionMessage(String((error as Error)?.message ?? error)));
    window.loom.permissions.list().then(setPermissionGrants).catch(() => {});
    window.loom.migration.discover().then((profiles) => { if (alive) setDetectedProfiles(profiles); }).catch(() => {});
    Promise.all([window.loom.history.list(400), window.loom.threads.list(), window.loom.memory.list()])
      .then(([history, threads, notes]) => {
        if (!alive) return;
        setStats({
          pages: history.length,
          tasks: threads.length,
          notes: notes.length,
          skills: allSkills(settings.skills).length,
          history: history.map(({ url, ts }) => ({ url, ts })),
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!window.loom) return;
    let alive = true;
    const unsubscribe = window.loom.updates.onStatus((state) => {
      if (alive) setUpdateState(state);
    });
    window.loom.updates.status().then((state) => {
      if (alive) setUpdateState(state);
    }).catch(() => {});
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const checkForUpdates = async () => {
    if (!window.loom || updateBusy) return;
    setUpdateBusy(true);
    try {
      setUpdateState(await window.loom.updates.check());
    } catch (error) {
      setUpdateState((current) => current ? {
        ...current,
        status: "error",
        message: String((error as Error)?.message ?? error),
      } : null);
    } finally {
      setUpdateBusy(false);
    }
  };

  const installUpdate = async () => {
    if (!window.loom) return;
    try {
      await window.loom.updates.install();
    } catch (error) {
      setUpdateState((current) => current ? {
        ...current,
        status: "error",
        message: String((error as Error)?.message ?? error),
      } : null);
    }
  };

  useEffect(() => {
    setModelDraft(settings.model);
  }, [settings.model]);
  useEffect(() => { setHomepageDraft(settings.homepage ?? ""); }, [settings.homepage]);
  useEffect(() => {
    setOllamaDraft(settings.ollamaUrl);
  }, [settings.ollamaUrl]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const jump = (id: string) => {
    sectionRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (!initialSection) return;
    const timer = window.setTimeout(() => jump(initialSection), 80);
    return () => window.clearTimeout(timer);
  }, [initialSection]);

  const scanBrowserProfiles = async () => {
    if (!window.loom || importBusy) return;
    setImportBusy(true);
    setImportMessage("");
    try {
      const profiles = await window.loom.migration.discover();
      setDetectedProfiles(profiles);
      setSelectedProfileIds([]);
      setImportPreview(null);
      setImportMessage(profiles.length ? `Found ${profiles.length} browser profile(s) on this device.` : "No supported browser profiles were found. You can still choose exported files manually.");
    } catch (error) {
      setImportMessage(String((error as Error)?.message ?? error));
    } finally {
      setImportBusy(false);
    }
  };

  const chooseDetectedProfiles = async () => {
    if (!window.loom || importBusy || selectedProfileIds.length === 0) return;
    setImportBusy(true);
    setImportMessage("");
    try {
      const preview = await window.loom.migration.selectDiscovered(selectedProfileIds);
      setImportPreview(preview);
      setApprovedImportSettings({ searchEngine: false, homepage: false, startupUrls: false });
    } catch (error) {
      setImportMessage(String((error as Error)?.message ?? error));
    } finally {
      setImportBusy(false);
    }
  };

  const chooseBrowserExport = async () => {
    if (!window.loom || importBusy) return;
    setImportBusy(true);
    setImportMessage("");
    try {
      const preview = await window.loom.migration.select();
      if (preview) {
        setImportPreview(preview);
        setApprovedImportSettings({ searchEngine: false, homepage: false, startupUrls: false });
      }
    } catch (error) {
      setImportMessage(String((error as Error)?.message ?? error));
    } finally {
      setImportBusy(false);
    }
  };

  const confirmBrowserImport = async () => {
    if (!window.loom || !importPreview || importBusy) return;
    setImportBusy(true);
    setImportMessage("");
    try {
      const result = await window.loom.migration.commit(importPreview.token, approvedImportSettings);
      if (result.appliedSettings && Object.keys(result.appliedSettings).length) onPatch(result.appliedSettings);
      const saved = await window.loom.bookmarks.list(5000);
      setBookmarks(saved);
      if (!window.loom.private) setReadingList(await window.loom.readingList.list(5000));
      setImportPreview(null);
      const applied = result.appliedSettings ? [
        result.appliedSettings.searchEngine ? "search engine (" + result.appliedSettings.searchEngine + ")" : "",
        result.appliedSettings.homepage ? "homepage" : "",
        result.appliedSettings.startupUrls ? result.appliedSettings.startupUrls.length + " startup page(s)" : "",
      ].filter(Boolean) : [];
      setImportMessage("Imported " + result.importedBookmarks + " bookmarks, " + result.importedHistory + " history entries and " + result.importedReadingList + " reading-list items" + (applied.length ? "; applied " + applied.join(", ") : "") + ". " + result.totalBookmarks + " bookmarks and " + result.totalReadingList + " reading-list items are now saved on this device.");
      const history = await window.loom.history.list(400);
      setStats((previous) => previous ? { ...previous, pages: history.length, history: history.map(({ url, ts }) => ({ url, ts })) } : previous);
    } catch (error) {
      setImportMessage(String((error as Error)?.message ?? error));
      setImportPreview(null);
    } finally {
      setImportBusy(false);
    }
  };

  const saveKey = async (provider: "openrouter" | "gateway", value: string) => {
    if (!value.trim()) return;
    try {
      await onSetKey(provider, value.trim());
      if (provider === "openrouter") setOpenrouterKey("");
      else setGatewayKey("");
      setFlash(provider);
      window.setTimeout(() => setFlash(null), 2200);
    } catch (error) {
      setTestResult((prev) => ({ ...prev, [provider]: { ok: false, text: String((error as Error)?.message ?? error) } }));
    }
  };

  const runTest = async (provider: "ollama" | "openrouter" | "gateway") => {
    setTesting(provider);
    try {
      const result = await onTest({
        provider,
        url: provider === "ollama" ? ollamaDraft : undefined,
        model: provider === "ollama" ? modelDraft || undefined : undefined,
        key: provider === "openrouter" ? openrouterKey || undefined : provider === "gateway" ? gatewayKey || undefined : undefined,
      });
      setTestResult((prev) => ({
        ...prev,
        [provider]: {
          ok: true,
          text:
            provider === "ollama"
              ? `Connected${result.model ? ` · ${result.model}` : ""}${result.models?.length ? ` · ${result.models.length} model${result.models.length > 1 ? "s" : ""} installed` : ""}`
              : `Connected${result.model ? ` · ${result.model}` : ""}`,
        },
      }));
    } catch (error) {
      setTestResult((prev) => ({
        ...prev,
        [provider]: { ok: false, text: String((error as Error)?.message ?? error) },
      }));
    } finally {
      setTesting(null);
    }
  };

  const providerModels = models?.models.filter((model) => model.provider === settings.provider) ?? [];
  const ollamaState = testResult.ollama;
  const liveOllama = models?.ollama.available;

  const addSkill = () => {
    const name = skillName.trim();
    const instruction = skillInstruction.trim();
    if (!name || !instruction) return;
    const next: Skill[] = [
      ...settings.skills,
      { id: `custom-${Date.now()}`, name: name.slice(0, 60), instruction: instruction.slice(0, 600) },
    ];
    onPatch({ skills: next });
    setSkillName("");
    setSkillInstruction("");
  };

  const removeSkill = (id: string) => {
    onPatch({ skills: settings.skills.filter((skill) => skill.id !== id) });
  };

  const heat = buildHeat(stats?.history ?? []);
  const sites = topHosts(stats?.history ?? []);
  const statsCards = [
    { label: "Pages visited", value: stats?.pages ?? 0, icon: <History size={13} /> },
    { label: "Tasks started", value: stats?.tasks ?? 0, icon: <MessageSquare size={13} /> },
    { label: "Skills", value: stats?.skills ?? 0, icon: <Sparkles size={13} /> },
    { label: "Notes kept", value: stats?.notes ?? 0, icon: <StickyNote size={13} /> },
  ];

  return (
    <div className="settings-overlay" onMouseDown={onClose}>
      <div className="settings-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="settings-head">
          <div>
            <div className="settings-title">Settings</div>
            <div className="settings-sub">Ordinal {settings.version} · preview</div>
          </div>
          <button type="button" className="settings-close" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="settings-body">
          <nav className="settings-rail">
            {SECTIONS.map((section) => (
              <button key={section.id} type="button" className="rail-link" onClick={() => jump(section.id)}>
                {section.label}
              </button>
            ))}
          </nav>
          <div className="settings-content" ref={scrollRef}>
            <section id="stats" ref={(el) => { sectionRefs.current.stats = el; }}>
              <SectionLabel>Your Ordinal</SectionLabel>
              {!settings.secureStorageProtected && (
                <div className="settings-card" role="status">
                  <div className="setting-info" style={{ padding: "12px 0" }}>
                    <div className="setting-name">Local encryption needs attention</div>
                    <div className="setting-desc full">
                      Current system keyring backend: {settings.secureStorageBackend}. Ordinal encrypts profile files,
                      but this backend does not provide strong OS-backed protection. Configure a desktop credential
                      store for stronger protection.
                    </div>
                  </div>
                </div>
              )}
              <div className="stats-grid">
                {statsCards.map((card) => (
                  <div className="stat-card" key={card.label}>
                    <span className="stat-icon">{card.icon}</span>
                    <span className="stat-value">{card.value.toLocaleString()}</span>
                    <span className="stat-label">{card.label}</span>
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
            </section>

            <section id="appearance" ref={(el) => { sectionRefs.current.appearance = el; }}>
              <SectionLabel>Appearance</SectionLabel>
              <div className="settings-card">
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Theme</div>
                    <div className="setting-desc">Light keeps the canvas quiet. Dark dims everything but the work.</div>
                  </div>
                  <div className="segmented">
                    {(["light", "dark", "system"] as const).map((theme) => (
                      <button
                        key={theme}
                        type="button"
                        className={settings.theme === theme ? "is-active" : ""}
                        onClick={() => onPatch({ theme })}
                      >
                        {theme === "light" ? "Light" : theme === "dark" ? "Dark" : "System"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Search engine</div>
                    <div className="setting-desc">Used when you type a search instead of a URL or question.</div>
                  </div>
                  <select
                    className="select"
                    value={settings.searchEngine}
                    onChange={(event) => onPatch({ searchEngine: event.target.value as SettingsData["searchEngine"] })}
                  >
                    <option value="duckduckgo">DuckDuckGo</option>
                    <option value="google">Google</option>
                    <option value="brave">Brave Search</option>
                    <option value="bing">Bing</option>
                  </select>
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Floating bubble</div>
                    <div className="setting-desc">A quiet orb for quick questions without opening the companion.</div>
                  </div>
                  <Toggle checked={settings.bubbleEnabled} label="Floating bubble" onChange={(value) => onPatch({ bubbleEnabled: value })} />
                </div>
              </div>
            </section>

            <section id="protection" ref={(el) => { sectionRefs.current.protection = el; }}>
              <SectionLabel>Privacy & protection</SectionLabel>
              <div className="settings-card">
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Block ads & trackers</div>
                    <div className="setting-desc">Blocks ads and trackers at the network level. Regular windows also hide matching page elements; private windows keep filtering isolated. Filter lists refresh when they are older than 24 hours. If an update fails, Ordinal keeps the last saved filter set instead of dropping protection.</div>
                  </div>
                  <Toggle
                    checked={settings.adBlockingEnabled}
                    label="Ad and tracker blocking"
                    onChange={(value) => onPatch({ adBlockingEnabled: value })}
                  />
                </div>
                {settings.adBlockingAllowlist.length > 0 && (
                  <div className="setting-row">
                    <div className="setting-info">
                      <div className="setting-name">Sites with protection paused</div>
                      <div className="setting-desc">These exceptions are shared by your regular windows. Private-window exceptions disappear when that window closes.</div>
                      <div className="skill-list">
                        {settings.adBlockingAllowlist.map((host) => (
                          <div className="skill-item" key={host}>
                            <div className="skill-item-name">{host}</div>
                            <button
                              type="button"
                              className="btn btn-quiet"
                              aria-label={`Restore protection on ${host}`}
                              onClick={() => onPatch({ adBlockingAllowlist: settings.adBlockingAllowlist.filter((entry) => entry !== host) })}
                            >
                              Restore
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Website permissions</div>
                    <div className="setting-desc">Review and revoke session approvals for camera and microphone, location, and notifications. New requests are blocked until approved.</div>
                  </div>
                  <button type="button" className="btn" disabled={permissionsBusy} onClick={async () => { setPermissionsBusy(true); try { setPermissionGrants(await window.loom!.permissions.list()); } catch (error) { setFlash(String((error as Error)?.message ?? error)); } finally { setPermissionsBusy(false); } }}>{permissionsBusy ? "Refreshing…" : "Refresh"}</button>
                </div>
                <div className="memory-list">
                  {permissionGrants.length === 0 && <div className="model-empty">No active website permissions.</div>}
                  {permissionGrants.map((grant) => (
                    <div className="memory-item" key={grant.origin + ":" + grant.permission}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="memory-text">{grant.origin}</div>
                        <div className="memory-meta">{grant.permission === "media" ? "Camera & microphone" : grant.permission === "geolocation" ? "Location" : "Notifications"} · This session</div>
                      </div>
                      <button type="button" className="btn btn-quiet" disabled={permissionsBusy} onClick={async () => { setPermissionsBusy(true); try { await window.loom!.permissions.revoke(grant.origin, grant.permission); setPermissionGrants(await window.loom!.permissions.list()); setFlash("Website permission revoked"); } catch (error) { setFlash(String((error as Error)?.message ?? error)); } finally { setPermissionsBusy(false); } }}>Revoke</button>
                    </div>
                  ))}
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Protection status</div>
                    <div className="setting-desc">
                      {settings.adBlockingStatus === "ready"
                        ? `Active · ${settings.adBlockingCount.toLocaleString()} requests blocked this run${settings.adBlockingError ? ` · ${settings.adBlockingError}` : ""}`
                        : settings.adBlockingStatus === "loading"
                          ? "Preparing filter lists…"
                          : settings.adBlockingStatus === "disabled"
                            ? "Ad and tracker blocking is turned off."
                            : settings.adBlockingError || "Filter lists could not be loaded. Browsing remains available without blocking."}
                    </div>
                  </div>
                  <span className={`status-dot ${settings.adBlockingStatus === "ready" ? "is-live" : settings.adBlockingStatus === "unavailable" ? "is-down" : ""}`} />
                </div>
              </div>
            </section>

            <section id="ai" ref={(el) => { sectionRefs.current.ai = el; }}>
              <SectionLabel>Intelligence</SectionLabel>
              <div className="settings-card">
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Provider</div>
                    <div className="setting-desc">
                      {models?.providers.find((provider) => provider.id === settings.provider)?.subtitle ?? "Choose which AI provider Ordinal uses."}
                    </div>
                  </div>
                  <div className="segmented">
                    {(models?.providers ?? []).map((provider) => (
                      <button
                        key={provider.id}
                        type="button"
                        className={settings.provider === provider.id ? "is-active" : ""}
                        onClick={() => onPatch({ provider: provider.id as SettingsData["provider"] })}
                      >
                        {provider.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Model</div>
                    <div className="setting-desc">Used for chat, skills and the omnibox.</div>
                  </div>
                  <div className="model-stack">
                    <select
                      className="select"
                      value={settings.model}
                      onChange={(event) => onPatch({ model: event.target.value })}
                    >
                      <option value="">Auto (best available)</option>
                      {providerModels.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.name}
                          {model.free ? " · free" : ""}
                        </option>
                      ))}
                      {settings.model && !providerModels.some((model) => model.id === settings.model) && (
                        <option value={settings.model}>{settings.model}</option>
                      )}
                    </select>
                    <input
                      className="input"
                      value={modelDraft}
                      placeholder="…or type a model id"
                      spellCheck={false}
                      onChange={(event) => setModelDraft(event.target.value)}
                      onBlur={() => onPatch({ model: modelDraft.trim() })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") onPatch({ model: modelDraft.trim() });
                      }}
                    />
                  </div>
                </div>

                <div className="key-card">
                  <div className="key-head">
                    <span className="key-icon"><Plug size={13} /></span>
                    <span className="key-name">Ollama</span>
                    <span className={`status-dot ${liveOllama ? "is-live" : "is-down"}`} />
                    <span className="key-status">{liveOllama ? "running on this PC" : "not reachable"}</span>
                  </div>
                  <div className="key-row">
                    <input
                      className="input grow"
                      value={ollamaDraft}
                      spellCheck={false}
                      onChange={(event) => setOllamaDraft(event.target.value)}
                      onBlur={() => {
                        if (/^https?:\/\//.test(ollamaDraft.trim())) onPatch({ ollamaUrl: ollamaDraft.trim() });
                        else setOllamaDraft(settings.ollamaUrl);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && /^https?:\/\//.test(ollamaDraft.trim())) onPatch({ ollamaUrl: ollamaDraft.trim() });
                      }}
                    />
                    <button type="button" className="btn" disabled={testing === "ollama"} onClick={() => runTest("ollama")}>
                      {testing === "ollama" ? "Testing…" : "Test"}
                    </button>
                  </div>
                  <div className="key-hint">
                    Install Ollama and run <code>ollama pull qwen2.5-coder:7b</code> for a strong local default.
                  </div>
                  {ollamaState && <div className={`test-result ${ollamaState.ok ? "is-ok" : "is-err"}`}>{ollamaState.text}</div>}
                </div>

                {(["openrouter", "gateway"] as const).map((provider) => {
                  const keySet = provider === "openrouter" ? settings.openrouterKeySet : settings.gatewayKeySet;
                  const value = provider === "openrouter" ? openrouterKey : gatewayKey;
                  const setValue = provider === "openrouter" ? setOpenrouterKey : setGatewayKey;
                  return (
                    <div className="key-card" key={provider}>
                      <div className="key-head">
                        <span className="key-icon"><KeyRound size={13} /></span>
                        <span className="key-name">{provider === "openrouter" ? "OpenRouter" : "Vercel AI Gateway"}</span>
                        {keySet && (
                          <span className="key-saved">
                            <Check size={10} /> saved
                          </span>
                        )}
                        {flash === provider && <span className="key-flash">encrypted</span>}
                      </div>
                      <div className="key-row">
                        <input
                          className="input grow"
                          type="password"
                          value={value}
                          placeholder={keySet ? "Replace your saved key" : provider === "openrouter" ? "sk-or-…" : "Gateway API key"}
                          spellCheck={false}
                          onChange={(event) => setValue(event.target.value)}
                        />
                        <button type="button" className="btn btn-primary" disabled={!value.trim()} onClick={() => saveKey(provider, value)}>
                          Save
                        </button>
                        <button type="button" className="btn" disabled={testing === provider} onClick={() => runTest(provider)}>
                          {testing === provider ? "Testing…" : "Test"}
                        </button>
                        {keySet && (
                          <button
                            type="button"
                            className="btn btn-quiet"
                            onClick={() => {
                              onClearKey(provider).catch(() => {});
                            }}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="key-hint">
                        {provider === "openrouter"
                          ? "Free models end in :free and share a daily limit. Keys are encrypted on this PC."
                          : "Premium hosted models. Keys are encrypted on this PC."}
                      </div>
                      {testResult[provider] && (
                        <div className={`test-result ${testResult[provider].ok ? "is-ok" : "is-err"}`}>{testResult[provider].text}</div>
                      )}
                    </div>
                  );
                })}
                <div className="settings-note">
                  <Info size={12} /> Page context is only sent when you attach a page. In private windows, AI is off.
                </div>
              </div>
            </section>

            <section id="skills" ref={(el) => { sectionRefs.current.skills = el; }}>
              <SectionLabel>Skills</SectionLabel>
              <div className="settings-card">
                <div className="setting-desc full">Reusable actions, available from the composer, the bubble, or ⌘K.</div>
                <div className="builtin-skills">
                  {["Summarize this page", "Explain it simply", "Key takeaways", "Find the answer", "Compare my tabs", "Extract the data", "Save to memory"].map((name) => (
                    <span key={name} className="builtin-chip">
                      <Sparkles size={10} /> {name}
                    </span>
                  ))}
                </div>
                <div className="skill-list">
                  {settings.skills.length === 0 && <div className="model-empty">No custom skills yet.</div>}
                  {settings.skills.map((skill) => (
                    <div className="skill-item" key={skill.id}>
                      <div>
                        <div className="skill-item-name">{skill.name}</div>
                        <div className="skill-item-instruction">{skill.instruction}</div>
                      </div>
                      <button type="button" className="btn btn-quiet" aria-label="Delete skill" onClick={() => removeSkill(skill.id)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="skill-new">
                  <input className="input" placeholder="Skill name — e.g. “Draft a reply”" value={skillName} onChange={(event) => setSkillName(event.target.value)} />
                  <textarea
                    className="input textarea"
                    rows={2}
                    placeholder="Instruction — e.g. “Draft a short, warm reply to the highlighted message in my voice.”"
                    value={skillInstruction}
                    onChange={(event) => setSkillInstruction(event.target.value)}
                  />
                  <button type="button" className="btn btn-primary" disabled={!skillName.trim() || !skillInstruction.trim()} onClick={addSkill}>
                    <Plus size={13} /> Add skill
                  </button>
                </div>
              </div>
            </section>

            <section id="memory" ref={(el) => { sectionRefs.current.memory = el; }}>
              <SectionLabel>Memory & data</SectionLabel>
              <div className="settings-card">
                <div className="setting-desc full">
                  Ordinal keeps recent pages, saved notes and past threads beside you — stored only on this PC.
                </div>
                <div className="memory-list">
                  {memory.length === 0 && <div className="model-empty">Nothing saved yet. Use “Save to memory” on any page.</div>}
                  {memory.slice(0, 8).map((note) => (
                    <div className="memory-item" key={note.id}>
                      <span className="memory-mark">✳</span>
                      <div>
                        <div className="memory-text">{note.text}</div>
                        <div className="memory-meta">
                          {note.title ? `${note.title} · ` : ""}
                          {note.url ? `${hostOf(note.url)} · ` : ""}
                          {timeAgo(note.ts)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Bring your browser data</div>
                    <div className="setting-desc">Ordinal automatically checks standard local profile locations for Chrome, Edge, Brave, Firefox, Arc, Opera and Vivaldi. Supported imports include bookmark folders, reading-list entries and recent history with visit counts. Safari bookmarks can be imported from an exported HTML file. Detection and parsing stay on this device; select only the profiles you want to import. Close source browsers first for the most consistent database snapshot.</div>
                  </div>
                  <button type="button" className="btn" disabled={importBusy} onClick={scanBrowserProfiles}>
                    {importBusy ? "Scanning…" : "Scan again"}
                  </button>
                </div>
                <div className="memory-list">
                  {detectedProfiles.length === 0 && <div className="model-empty">No profiles detected yet. You can scan again or import exported files manually.</div>}
                  {detectedProfiles.map((profile) => (
                    <label className="memory-item" key={profile.id} style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={selectedProfileIds.includes(profile.id)}
                        disabled={importBusy}
                        onChange={(event) => setSelectedProfileIds((current) => event.target.checked ? [...current, profile.id] : current.filter((id) => id !== profile.id))}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="memory-text">{profile.browser} · {profile.profileName}</div>
                        <div className="memory-meta">{[profile.bookmarksAvailable ? "Bookmarks + folders" : "", profile.historyAvailable ? "History + visit counts" : "", profile.readingListAvailable ? "Reading list (if present)" : "", profile.preferencesAvailable ? "Search, homepage + startup preferences" : ""].filter(Boolean).join(" · ") || "No transferable data found"}</div>
                      </div>
                    </label>
                  ))}
                </div>
                <div className="setting-row">
                  <button type="button" className="btn btn-primary" disabled={importBusy || selectedProfileIds.length === 0} onClick={chooseDetectedProfiles}>Preview selected profiles</button>
                  <button type="button" className="btn" disabled={importBusy} onClick={chooseBrowserExport}>Choose files manually</button>
                </div>
                {importPreview && (
                  <div className="settings-card">
                    <div className="setting-name">Ready to import · {importPreview.filename}</div>
                    <div className="setting-desc full">{importPreview.bookmarks} bookmarks, {importPreview.history} history entries and {importPreview.readingList ?? 0} reading-list items found{importPreview.sources?.length ? ` · detected ${[...new Set(importPreview.sources)].join(", ")}` : ""}. Existing entries are kept and duplicates are consolidated. Passwords, cookies, payment data, autofill, extensions, active sessions, private windows and authentication tokens are not imported. Source browser files are read-only; imported data stays on this device.</div>
                    {importPreview.browserSettings && Object.keys(importPreview.browserSettings).length > 0 && (
                      <div className="memory-list" style={{ marginTop: 10 }}>
                        <div className="setting-name">Browser preferences found — choose what to apply</div>
                        {importPreview.browserSettings.searchEngine && <label className="memory-item"><input type="checkbox" checked={approvedImportSettings.searchEngine} disabled={importBusy} onChange={(event) => setApprovedImportSettings((current) => ({ ...current, searchEngine: event.target.checked }))} /><div style={{ minWidth: 0, flex: 1 }}><div className="memory-text">Default search engine</div><div className="memory-meta">{importPreview.browserSettings.searchEngine}</div></div></label>}
                        {importPreview.browserSettings.homepage && <label className="memory-item"><input type="checkbox" checked={approvedImportSettings.homepage} disabled={importBusy} onChange={(event) => setApprovedImportSettings((current) => ({ ...current, homepage: event.target.checked }))} /><div style={{ minWidth: 0, flex: 1 }}><div className="memory-text">Homepage</div><div className="memory-meta">{importPreview.browserSettings.homepage}</div></div></label>}
                        {importPreview.browserSettings.startupUrls && importPreview.browserSettings.startupUrls.length > 0 && <label className="memory-item"><input type="checkbox" checked={approvedImportSettings.startupUrls} disabled={importBusy} onChange={(event) => setApprovedImportSettings((current) => ({ ...current, startupUrls: event.target.checked }))} /><div style={{ minWidth: 0, flex: 1 }}><div className="memory-text">Startup pages ({importPreview.browserSettings.startupUrls.length})</div><div className="memory-meta">{importPreview.browserSettings.startupUrls.join(" · ")}</div></div></label>}
                        <div className="setting-desc full">Nothing in this section changes unless you tick its checkbox and confirm the import. Unsupported or unrecognized search providers are skipped.</div>
                      </div>
                    )}
                    <div className="setting-row">
                      <button type="button" className="btn btn-primary" disabled={importBusy} onClick={confirmBrowserImport}>Import selected data</button>
                      <button type="button" className="btn" disabled={importBusy} onClick={() => setImportPreview(null)}>Cancel</button>
                    </div>
                  </div>
                )}
                {importMessage && <div className="setting-desc full" role="status" aria-live="polite">{importMessage}</div>}
                <div className="settings-card">
                  <div className="setting-name">Ordinal browser preferences</div>
                  <div className="setting-desc full">These local preferences control Ordinal. Startup pages open when the browser launches; private windows do not use saved startup pages.</div>
                  <label className="field-label" htmlFor="ordinal-homepage">Homepage</label>
                  <input id="ordinal-homepage" className="input" type="url" placeholder="https://example.com" value={homepageDraft} onChange={(event) => setHomepageDraft(event.target.value)} onBlur={() => onPatch({ homepage: homepageDraft })} />
                  <label className="field-label" htmlFor="ordinal-startup-urls">Startup pages (one URL per line)</label>
                  <textarea id="ordinal-startup-urls" className="input" rows={3} value={startupUrlsDraft ?? (settings.startupUrls ?? []).join("\n")} onChange={(event) => setStartupUrlsDraft(event.target.value)} onBlur={() => { const urls = (startupUrlsDraft ?? (settings.startupUrls ?? []).join("\n")).split(/\r?\n/).map((url) => url.trim()).filter(Boolean); onPatch({ startupUrls: urls }); setStartupUrlsDraft(null); }} placeholder="https://example.com" />
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Bookmarks · {bookmarks.length}</div>
                    <div className="setting-desc">Search, open, rename, or remove your saved bookmarks.</div>
                  </div>
                  <button type="button" className="btn" onClick={async () => { try { setBookmarks(await window.loom!.bookmarks.list(5000)); } catch (error) { setFlash(String((error as Error)?.message ?? error)); } }}>Refresh</button>
                </div>
                <input className="input" aria-label="Search bookmarks" placeholder="Search bookmarks by title or address…" value={bookmarkSearch} onChange={(event) => setBookmarkSearch(event.target.value)} />
                <div className="memory-list">
                  {bookmarks.length === 0 && <div className="model-empty">No bookmarks saved yet. Use Save in the address bar to add one.</div>}
                  {bookmarks.filter((bookmark) => (bookmark.title + " " + bookmark.url).toLowerCase().includes(bookmarkSearch.trim().toLowerCase())).map((bookmark) => (
                    <div className="memory-item" key={bookmark.id}>
                      <span className="memory-mark">↗</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {editingBookmarkId === bookmark.id ? <><input className="input" aria-label="Bookmark title" value={bookmarkTitleDraft} onChange={(event) => setBookmarkTitleDraft(event.target.value)} /><input className="input" aria-label="Bookmark address" value={bookmarkUrlDraft} onChange={(event) => setBookmarkUrlDraft(event.target.value)} /></> : <div className="memory-text">{bookmark.title || bookmark.url}</div>}
                        <div className="memory-meta">{bookmark.folder ? `${bookmark.folder} · ` : ""}{hostOf(bookmark.url)} · {bookmark.url}</div>
                      </div>
                      {editingBookmarkId === bookmark.id ? (
                        <>
                          <button type="button" className="btn" disabled={bookmarkBusy || !bookmarkTitleDraft.trim() || !bookmarkUrlDraft.trim()} onClick={async () => { setBookmarkBusy(true); try { const updated = await window.loom!.bookmarks.add({ url: bookmarkUrlDraft.trim(), title: bookmarkTitleDraft.trim() }); if (updated.id !== bookmark.id) await window.loom!.bookmarks.remove(bookmark.id); setBookmarks(await window.loom!.bookmarks.list(5000)); setEditingBookmarkId(null); setFlash("Bookmark renamed"); } catch (error) { setFlash(String((error as Error)?.message ?? error)); } finally { setBookmarkBusy(false); } }}>Save</button>
                          <button type="button" className="btn" onClick={() => setEditingBookmarkId(null)}>Cancel</button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="btn" onClick={() => window.loom?.browser.openTab(bookmark.url)}>Open</button>
                          <button type="button" className="btn" onClick={() => { setEditingBookmarkId(bookmark.id); setBookmarkTitleDraft(bookmark.title); setBookmarkUrlDraft(bookmark.url); }}>Rename</button>
                          <button type="button" className="btn btn-quiet" aria-label={"Remove bookmark " + bookmark.title} onClick={async () => { try { await window.loom!.bookmarks.remove(bookmark.id); setBookmarks((current) => current.filter((item) => item.id !== bookmark.id)); setFlash("Bookmark removed"); } catch (error) { setFlash(String((error as Error)?.message ?? error)); } }}><Trash2 size={12} /></button>
                        </>
                      )}
                    </div>
                  ))}
                  {bookmarks.length > 0 && bookmarks.filter((bookmark) => (bookmark.title + " " + bookmark.url).toLowerCase().includes(bookmarkSearch.trim().toLowerCase())).length === 0 && <div className="model-empty">No bookmarks match that search.</div>}
                </div>
                {!window.loom?.private && <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Reading list · {readingList.length}</div>
                    <div className="setting-desc">Articles imported from supported browser reading lists. Stored locally and kept separate from bookmarks.</div>
                  </div>
                  <button type="button" className="btn" onClick={async () => { try { setReadingList(await window.loom!.readingList.list(5000)); } catch (error) { setFlash(String((error as Error)?.message ?? error)); } }}>Refresh</button>
                </div>}
                {!window.loom?.private && <div className="memory-list">
                  {readingList.length === 0 && <div className="model-empty">No reading-list items imported yet.</div>}
                  {readingList.slice(0, 40).map((item) => <div className="memory-item" key={item.id}>
                    <span className="memory-mark">{item.isRead ? "✓" : "↗"}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="memory-text">{item.title}</div>
                      <div className="memory-meta">{item.isRead ? "Read" : "Unread"} · {hostOf(item.url)} · {item.url}</div>
                    </div>
                    <button type="button" className="btn" onClick={() => window.loom?.browser.openTab(item.url)}>Open</button>
                    <button type="button" className="btn btn-quiet" aria-label={"Remove reading-list item " + item.title} onClick={async () => { try { await window.loom!.readingList.remove(item.id); setReadingList((current) => current.filter((entry) => entry.id !== item.id)); } catch (error) { setFlash(String((error as Error)?.message ?? error)); } }}><Trash2 size={12}/></button>
                  </div>)}
                  {readingList.length > 40 && <div className="model-empty">{readingList.length - 40} more items saved on this device.</div>}
                </div>}
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Forget browsing history</div>
                    <div className="setting-desc">Clears the recent-pages list used for suggestions and memory.</div>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      if (window.confirm("Clear recent browsing history?")) onClearHistory();
                    }}
                  >
                    Clear history
                  </button>
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Forget saved notes</div>
                    <div className="setting-desc">Clears everything saved with “Save to memory”.</div>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      if (window.confirm("Clear Ordinal's memory notes?")) onClearMemory();
                    }}
                  >
                    Clear memory
                  </button>
                </div>
              </div>
            </section>

            <section id="extensions" ref={(el) => { sectionRefs.current.extensions = el; }}>
              <SectionLabel>Extensions</SectionLabel>
              <div className="settings-card">
                <div className="setting-desc full">
                  Install unpacked Chromium extensions from a folder containing manifest.json. Extension files remain in their original folder, so keep that folder in place. Extensions run only in your regular browser profile, never in private windows.
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Installed extensions · {extensions.length}</div>
                    <div className="setting-desc">Manifest V2 and V3 extensions supported by the bundled Chromium engine.</div>
                  </div>
                  <button type="button" className="btn btn-primary" disabled={extensionsBusy || extensions.length >= 30} onClick={async () => {
                    if (!window.loom || extensionsBusy) return;
                    setExtensionsBusy(true);
                    setExtensionMessage("");
                    try {
                      const installed = await window.loom.extensions.install();
                      if (installed) {
                        setExtensions(await window.loom.extensions.list());
                        setExtensionMessage("Installed " + installed.name + " · " + installed.version + ".");
                      }
                    } catch (error) {
                      setExtensionMessage(String((error as Error)?.message ?? error));
                    } finally {
                      setExtensionsBusy(false);
                    }
                  }}>
                    <Plus size={12} /> {extensionsBusy ? "Working…" : "Install extension"}
                  </button>
                </div>
                {extensions.length === 0 && <div className="model-empty">No extensions installed. Choose an unpacked extension folder to add one.</div>}
                <div className="memory-list">
                  {extensions.map((extension) => (
                    <div className="memory-item" key={extension.id}>
                      <span className="memory-mark"><Puzzle size={14} /></span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="memory-text">{extension.name}</div>
                        <div className="memory-meta">Version {extension.version} · {extension.id}</div>
                      </div>
                      <button type="button" className="btn btn-quiet" disabled={extensionsBusy} aria-label={"Remove " + extension.name} onClick={async () => {
                        if (!window.confirm("Remove " + extension.name + "?")) return;
                        setExtensionsBusy(true);
                        try {
                          await window.loom!.extensions.remove(extension.id);
                          setExtensions(await window.loom!.extensions.list());
                          setExtensionMessage(extension.name + " removed.");
                        } catch (error) {
                          setExtensionMessage(String((error as Error)?.message ?? error));
                        } finally {
                          setExtensionsBusy(false);
                        }
                      }}><Trash2 size={12} /></button>
                    </div>
                  ))}
                </div>
                {extensionMessage && <div className="setting-desc full" role="status" aria-live="polite">{extensionMessage}</div>}
              </div>
            </section>

            <section id="about" ref={(el) => { sectionRefs.current.about = el; }}>
              <SectionLabel>About</SectionLabel>
              <div className="settings-card about-card">
                <div className="about-brand">
                  <span className="brand-orb about-orb">
                    <LoomGlyph size={16} strokeWidth={1.6} />
                  </span>
                  <div>
                    <div className="about-name">ordinal<span className="about-dot">.</span></div>
                    <div className="about-tag">A browser that thinks alongside you.</div>
                  </div>
                </div>
                <div className="about-rows">
                  <div><span>Account</span><span>Local-only profile · no account sign-in/out</span></div>
                  <div><span>Version</span><span>{settings.version} · early preview</span></div>
                  <div><span>Engine</span><span>Chromium (Electron)</span></div>
                  <div><span>AI</span><span>Ollama · OpenRouter · AI Gateway</span></div>
                  <div><span>Privacy</span><span>Local-first. Tasks and notes live on this PC.</span></div>
                </div>
                <div className="setting-row">
                  <div className="setting-info">
                    <div className="setting-name">Software updates</div>
                    <div className="setting-desc" role="status" aria-live="polite">
                      {updateState?.message ?? "Ordinal checks for updates automatically."}
                    </div>
                    {updateState?.status === "downloading" && (
                      <div className="setting-desc">{updateState.percent}% downloaded</div>
                    )}
                  </div>
                  {updateState?.status === "downloaded" ? (
                    <button type="button" className="btn btn-primary" onClick={installUpdate}>Restart to update</button>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      disabled={updateBusy || updateState?.status === "checking" || updateState?.status === "downloading" || updateState?.status === "unavailable"}
                      onClick={checkForUpdates}
                    >
                      {updateBusy || updateState?.status === "checking" ? "Checking…" : updateState?.status === "downloading" ? "Downloading…" : "Check for updates"}
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
