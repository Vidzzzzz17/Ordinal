const { contextBridge, ipcRenderer } = require("electron");
const privatePartitionArg = process.argv.find((arg) => arg.startsWith("--loom-private-partition="));
const privatePartition = privatePartitionArg ? privatePartitionArg.slice("--loom-private-partition=".length) : "";

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);
const listen = (channel, callback) => {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld("loom", {
  platform: process.platform,
  private: process.argv.includes("--loom-private=1"),
  privatePartition,
  window: {
    minimize: () => invoke("window:minimize"),
    toggleMaximize: () => invoke("window:toggleMaximize"),
    close: () => invoke("window:close"),
    isMaximized: () => invoke("window:isMaximized"),
    onMaximized: (callback) => listen("window:maximized", callback),
    openPrivate: () => invoke("window:newPrivate"),
    openNew: () => invoke("window:new"),
  },
  app: {
    info: () => invoke("app:info"),
    openDefaultApps: () => invoke("app:openDefaultApps"),
    quit: () => invoke("app:quit"),
  },
  updates: {
    status: () => invoke("updates:status"),
    check: () => invoke("updates:check"),
    install: () => invoke("updates:install"),
    onStatus: (callback) => listen("updates:status", callback),
  },
  settings: {
    get: () => invoke("settings:get"),
    setPreference: (patch) => invoke("settings:setPreference", patch),
    setKey: (provider, key) => invoke("settings:setKey", provider, key),
    clearKey: (provider) => invoke("settings:clearKey", provider),
  },
  extensions: {
    list: () => invoke("extensions:list"),
    install: () => invoke("extensions:install"),
    remove: (id) => invoke("extensions:remove", id),
  },
  permissions: {
    list: () => invoke("permissions:list"),
    revoke: (origin, permission) => invoke("permissions:revoke", origin, permission),
  },
  protection: {
    siteState: (url) => invoke("protection:siteState", url),
    setSite: (url, allowed) => invoke("protection:setSite", url, allowed),
  },
  ai: {
    models: () => invoke("ai:models"),
    chat: (payload) => invoke("ai:chat", payload),
    abort: (requestId) => invoke("ai:abort", requestId),
    test: (payload) => invoke("ai:test", payload),
    onEvent: (callback) => listen("ai:event", callback),
  },
  history: {
    add: (visit) => invoke("history:add", visit),
    list: (limit) => invoke("history:list", limit),
    clear: () => invoke("history:clear"),
  },
  threads: {
    list: () => invoke("threads:list"),
    save: (thread) => invoke("threads:save", thread),
    get: (id) => invoke("threads:get", id),
    delete: (id) => invoke("threads:delete", id),
  },
  memory: {
    add: (note) => invoke("memory:add", note),
    list: () => invoke("memory:list"),
    update: (id, text) => invoke("memory:update", id, text),
    remove: (id) => invoke("memory:remove", id),
    clear: () => invoke("memory:clear"),
  },
  projects: {
    list: () => invoke("projects:list"),
    save: (project) => invoke("projects:save", project),
    delete: (id) => invoke("projects:delete", id),
  },
  usage: {
    add: (entry) => invoke("usage:add", entry),
    list: (limit) => invoke("usage:list", limit),
  },
  migration: {
    discover: () => invoke("migration:discover"),
    selectDiscovered: (profileIds) => invoke("migration:select-discovered", profileIds),
    select: () => invoke("migration:select"),
    commit: (token, approvedSettings) => invoke("migration:commit", token, approvedSettings),
  },
  readingList: {
    list: (limit) => invoke("reading-list:list", limit),
    remove: (id) => invoke("reading-list:remove", id),
  },
  bookmarks: {
    list: (limit) => invoke("bookmarks:list", limit),
    add: (bookmark) => invoke("bookmarks:add", bookmark),
    remove: (id) => invoke("bookmarks:remove", id),
    find: (url) => invoke("bookmarks:find", url),
  },
  passport: {
    get: () => invoke("passport:get"),
    update: (patch) => invoke("passport:update", patch),
    export: () => invoke("passport:export"),
    delete: () => invoke("passport:delete"),
  },
  browser: {
    openTab: (url) => invoke("browser:openTab", url),
  },
  downloads: {
    list: () => invoke("downloads:list"),
    cancel: (id) => invoke("downloads:cancel", id),
    reveal: (id) => invoke("downloads:reveal", id),
  },
  shell: {
    openExternal: (url) => invoke("shell:openExternal", url),
  },
  onOpenTab: (callback) => listen("loom:open-tab", callback),
  onDownloadEvent: (callback) => listen("browser:download-event", callback),
});
