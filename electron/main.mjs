import { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, webContents, session } from "electron";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { ElectronBlocker, parseFilters } from "@ghostery/adblocker-electron";
import * as ai from "./services/ai.mjs";
import * as settings from "./services/settings.mjs";
import * as store from "./services/store.mjs";
import { listPermissionGrants, revokePermissionGrant } from "./services/site-permissions.mjs";
import * as passport from "./services/passport.mjs";
import { parseBrowserImportFiles, IMPORT_LIMITS } from "./services/migration.mjs";
import { discoverInstalledBrowserProfiles } from "./services/browser-discovery.mjs";
import { initializeSecureStorage, migrateLegacyJsonFile, readEncryptedJson } from "./services/secure-json.mjs";
import electronUpdater from "electron-updater";
import { createUpdateController } from "./services/update-controller.mjs";

const { autoUpdater } = electronUpdater;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isSmoke = process.env.LOOM_SMOKE === "1";
const devServerUrl = (() => {
  const value = process.env.VITE_DEV_SERVER_URL;
  if (!value) return null;
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  if (!loopback || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("The development renderer must be served from a loopback address.");
  }
  return url.href;
})();

const windows = new Set();
const browsingSessions = new Map();
const siteAllowlistBySession = new Map();
const siteFilterIdsBySession = new Map();
const permissionGrantsBySession = new WeakMap();
const privacyHeadersConfigured = new WeakSet();
const downloadSessions = new WeakSet();
const downloadRecords = new Map();
const downloadItems = new Map();
const MAX_DOWNLOAD_RECORDS = 100;
const loadedExtensions = new Map();

function publishDownloadRecord(win, record) {
  if (win && !win.isDestroyed()) win.webContents.send("browser:download-event", { ...record });
}
function publishUpdateState(state) {
  for (const win of windows) {
    if (!win.isDestroyed()) win.webContents.send("updates:status", { ...state });
  }
}

const updateController = createUpdateController({
  updater: autoUpdater,
  appVersion: app.getVersion(),
  platform: process.platform,
  isPackaged: app.isPackaged,
  publish: publishUpdateState,
});

async function checkForUpdates() {
  return updateController.check();
}

const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
let updateCheckInterval = null;
function startAutomaticUpdateChecks() {
  if (!updateController.isSupported() || updateCheckInterval) return;
  updateCheckInterval = setInterval(() => {
    void checkForUpdates();
  }, UPDATE_CHECK_INTERVAL_MS);
  updateCheckInterval.unref?.();
}

function configureDownloads(browserSession) {
  if (downloadSessions.has(browserSession)) return;
  downloadSessions.add(browserSession);
  browserSession.on("will-download", (event, item, sourceContents) => {
    const host = sourceContents.hostWebContents;
    const win = host ? BrowserWindow.fromWebContents(host) : null;
    if (!win || win.isDestroyed()) {
      event.preventDefault();
      return;
    }
    item.pause();
    const filename = path.basename(item.getFilename() || "download");
    void dialog.showSaveDialog(win, { title: "Save download", defaultPath: filename })
      .then(({ canceled, filePath }) => {
        if (canceled || !filePath || item.isDone()) {
          if (!item.isDone()) item.cancel();
          return;
        }
        item.setSavePath(filePath);
        item.resume();
        const id = randomUUID();
        const isPrivate = browsingSessions.get(browserSession) === true;
        const record = {
          id,
          filename: path.basename(filePath),
          savePath: filePath,
          url: item.getURL(),
          state: "started",
          receivedBytes: item.getReceivedBytes(),
          totalBytes: item.getTotalBytes(),
          startedAt: Date.now(),
        };
        if (!isPrivate) {
          downloadRecords.set(id, record);
          downloadItems.set(id, item);
          while (downloadRecords.size > MAX_DOWNLOAD_RECORDS) {
            const oldest = downloadRecords.keys().next().value;
            downloadRecords.delete(oldest);
            downloadItems.delete(oldest);
          }
        }
        const send = (state) => {
          const payload = {
            ...record,
            state,
            receivedBytes: item.getReceivedBytes(),
            totalBytes: item.getTotalBytes(),
            completedAt: state === "completed" ? Date.now() : undefined,
          };
          if (!isPrivate) downloadRecords.set(id, payload);
          publishDownloadRecord(win, payload);
        };
        send("started");
        item.on("updated", (_event, state) => send(state === "interrupted" ? "interrupted" : "progress"));
        item.once("done", (_event, state) => {
          send(state);
          downloadItems.delete(id);
        });
      })
      .catch((error) => {
        console.error("DOWNLOAD DIALOG:", error);
        if (!item.isDone()) item.cancel();
      });
  });
}
const pendingBrowserImports = new Map();
const discoveredBrowserProfiles = new Map();
// Core lists: general ads, privacy/tracking, and uBlock's broad network rules.
// Keep annoyance/cookie-wall lists opt-in later; they can break site functionality.
const AD_FILTER_LISTS = [
  "https://easylist.to/easylist/easylist.txt",
  "https://easylist.to/easylist/easyprivacy.txt",
  "https://ublockorigin.github.io/uAssets/filters/filters.txt",
  "https://ublockorigin.github.io/uAssets/filters/privacy.txt",
];
const FILTER_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
let adBlocker = null;
let adBlockerPromise = null;
const privateAdBlockers = new Map();
let adBlockingStatus = "loading";
let adBlockingError = null;
let adBlockingCount = 0;

function settingsSnapshot() {
  return {
    ...settings.publicSettings(),
    adBlockingStatus,
    adBlockingError,
    adBlockingCount,
  };
}

async function getAdBlocker(isPrivate, browserSession) {
  const privateState = isPrivate ? privateAdBlockers.get(browserSession) : null;
  const currentPromise = isPrivate ? privateState?.promise : adBlockerPromise;
  if (currentPromise) return currentPromise;

  const cachePath = path.join(
    app.getPath("userData"),
    isPrivate ? "adblocker-private-engine.bin" : "adblocker-engine.bin",
  );
  const caching = {
    path: cachePath,
    read: async (filePath) => {
      const stat = await fs.promises.stat(filePath);
      if (Date.now() - stat.mtimeMs > FILTER_CACHE_MAX_AGE_MS) {
        throw new Error("Ad-blocking filter cache is older than 24 hours.");
      }
      return fs.promises.readFile(filePath);
    },
    write: (filePath, buffer) => fs.promises.writeFile(filePath, buffer),
  };
  const fetchWithTimeout = (url, init = {}) =>
    globalThis.fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(20_000) });

  // Cosmetic filters use process-global IPC handlers. Keep one cosmetic engine
  // for the shared regular profile; private sessions use a separate network-only
  // engine so multiple private windows remain isolated.
  const config = isPrivate ? { loadCosmeticFilters: false } : {};
  const promise = ElectronBlocker.fromLists(fetchWithTimeout, AD_FILTER_LISTS, config, caching)
    .then((blocker) => {
      if (isPrivate) {
        const state = privateAdBlockers.get(browserSession) ?? {};
        privateAdBlockers.set(browserSession, { ...state, blocker, promise });
      } else {
        adBlocker = blocker;
      }
      blocker.on("request-blocked", () => {
        adBlockingCount += 1;
      });
      return blocker;
    })
    .catch(async (error) => {
      // If an update/download fails, keep the last known-good engine rather
      // than silently dropping all protection while the user is offline.
      try {
        const cached = await fs.promises.readFile(cachePath);
        const restored = ElectronBlocker.deserialize(cached);
        if (isPrivate) {
          const state = privateAdBlockers.get(browserSession) ?? {};
          privateAdBlockers.set(browserSession, { ...state, blocker: restored, promise: Promise.resolve(restored) });
        } else {
          adBlocker = restored;
        }
        restored.on("request-blocked", () => { adBlockingCount += 1; });
        adBlockingError = "Using the last saved filter set; an update will be retried on a later launch.";
        return restored;
      } catch {
        if (isPrivate) privateAdBlockers.delete(browserSession);
        else adBlockerPromise = null;
        throw error;
      }
    });

  if (isPrivate) privateAdBlockers.set(browserSession, { promise });
  else adBlockerPromise = promise;
  return promise;
}

function normalizeSiteHost(value) {
  const safeUrl = safeHttpUrl(value);
  if (!safeUrl) throw new Error("A valid HTTP or HTTPS page is required.");
  const host = new URL(safeUrl).hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw new Error("The current page does not have a valid hostname.");
  return host;
}

function getSessionSiteAllowlist(browserSession, isPrivate) {
  if (!siteAllowlistBySession.has(browserSession)) {
    const initial = isPrivate ? [] : settings.publicSettings().adBlockingAllowlist ?? [];
    siteAllowlistBySession.set(browserSession, new Set(initial));
  }
  return siteAllowlistBySession.get(browserSession);
}

function applySiteAllowlist(browserSession, blocker, isPrivate) {
  const hosts = [...getSessionSiteAllowlist(browserSession, isPrivate)];
  const rules = hosts.flatMap((host) => [
    `@@*$domain=${host}`,
    `@@||${host}^$document`,
    `@@||${host}^$elemhide`,
  ]);
  const parsed = rules.length
    ? parseFilters(rules.join("\n"), { loadNetworkFilters: true, loadCosmeticFilters: false })
    : { networkFilters: [], notSupportedFilters: [] };
  if (parsed.notSupportedFilters.length) {
    throw new Error("Ordinal could not compile a site protection exception.");
  }

  const previousIds = siteFilterIdsBySession.get(browserSession) ?? [];
  const nextIds = parsed.networkFilters.map((filter) => filter.getId());
  blocker.update({
    newNetworkFilters: parsed.networkFilters,
    removedNetworkFilters: previousIds,
  });
  siteFilterIdsBySession.set(browserSession, nextIds);
}

function siteProtectionState(browserSession, isPrivate, url) {
  const host = normalizeSiteHost(url);
  return {
    host,
    allowed: getSessionSiteAllowlist(browserSession, isPrivate).has(host),
    enabled: settings.publicSettings().adBlockingEnabled,
  };
}

function setSiteProtection(browserSession, isPrivate, url, allowed) {
  if (typeof allowed !== "boolean") throw new Error("The protection state must be true or false.");
  const host = normalizeSiteHost(url);
  const allowlist = getSessionSiteAllowlist(browserSession, isPrivate);
  if (allowed) allowlist.add(host);
  else allowlist.delete(host);

  if (!isPrivate) settings.setPreference({ adBlockingAllowlist: [...allowlist] });

  const blocker = isPrivate ? privateAdBlockers.get(browserSession)?.blocker : adBlocker;
  if (blocker && blocker.isBlockingEnabled(browserSession)) {
    applySiteAllowlist(browserSession, blocker, isPrivate);
  }
  return siteProtectionState(browserSession, isPrivate, url);
}

async function applyAdBlocking(browserSession, enabled = settings.publicSettings().adBlockingEnabled, isPrivate = false) {
  browsingSessions.set(browserSession, isPrivate);
  const currentBlocker = isPrivate ? privateAdBlockers.get(browserSession)?.blocker : adBlocker;
  if (!enabled) {
    if (currentBlocker?.isBlockingEnabled(browserSession)) {
      currentBlocker.disableBlockingInSession(browserSession);
    }
    adBlockingStatus = "disabled";
    adBlockingError = null;
    return;
  }

  adBlockingStatus = "loading";
  adBlockingError = null;
  try {
    const blocker = await getAdBlocker(isPrivate, browserSession);
    if (settings.publicSettings().adBlockingEnabled && !blocker.isBlockingEnabled(browserSession)) {
      blocker.enableBlockingInSession(browserSession);
    }
    if (settings.publicSettings().adBlockingEnabled) applySiteAllowlist(browserSession, blocker, isPrivate);
    adBlockingStatus = settings.publicSettings().adBlockingEnabled ? "ready" : "disabled";
  } catch (error) {
    adBlockingStatus = "unavailable";
    adBlockingError = String(error?.message ?? error).slice(0, 240);
    console.error("AD BLOCKER INITIALIZATION:", error);
  }
}

function configurePrivacyHeaders(browserSession) {
  if (privacyHeadersConfigured.has(browserSession)) return;
  privacyHeadersConfigured.add(browserSession);
  browserSession.webRequest.onBeforeSendHeaders({ urls: ["<all_urls>"] }, (details, callback) => {
    const requestHeaders = { ...details.requestHeaders };
    requestHeaders.DNT = "1";
    requestHeaders["Sec-GPC"] = "1";

    const refererKey = Object.keys(requestHeaders).find((key) => key.toLowerCase() === "referer");
    if (refererKey) {
      try {
        const referer = new URL(requestHeaders[refererKey]);
        const target = new URL(details.url);
        if (referer.origin !== target.origin) requestHeaders[refererKey] = referer.origin + "/";
      } catch {
        delete requestHeaders[refererKey];
      }
    }
    callback({ requestHeaders });
  });
}

function configureSitePermissions(browserSession) {
  if (permissionGrantsBySession.has(browserSession)) return;
  const grants = new Map();
  const supported = new Set(["media", "geolocation", "notifications"]);
  permissionGrantsBySession.set(browserSession, grants);

  const secureOrigin = (value) => {
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase();
      const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
      if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) return null;
      return url.origin;
    } catch { return null; }
  };

  browserSession.setPermissionCheckHandler((requestingContents, permission, requestingOrigin, details) => {
    if (!requestingContents || !supported.has(permission) || details?.isMainFrame !== true) return false;
    const origin = secureOrigin(requestingOrigin);
    if (!origin) return false;
    return grants.get(origin)?.has(permission) === true;
  });

  browserSession.setPermissionRequestHandler((requestingContents, permission, callback, details) => {
    let settled = false;
    const finish = (allowed) => {
      if (settled) return;
      settled = true;
      if (allowed) {
        const origin = secureOrigin(details?.requestingUrl ?? requestingContents?.getURL?.() ?? "");
        if (origin) {
          const current = grants.get(origin) ?? new Set();
          current.add(permission);
          grants.set(origin, current);
        }
      }
      callback(Boolean(allowed));
    };

    if (!requestingContents || !supported.has(permission) || details?.isMainFrame !== true) {
      finish(false);
      return;
    }
    const origin = secureOrigin(details?.requestingUrl ?? requestingContents.getURL());
    if (!origin) { finish(false); return; }
    if (grants.get(origin)?.has(permission)) { finish(true); return; }

    const hostContents = requestingContents.hostWebContents ?? requestingContents;
    const owner = BrowserWindow.fromWebContents(hostContents);
    if (!owner || owner.isDestroyed()) { finish(false); return; }
    const requestedFeature = permission === "media"
      ? (details?.mediaTypes ?? ["camera or microphone"]).join(" and ")
      : permission;
    void dialog.showMessageBox(owner, {
      type: "question",
      buttons: ["Block", "Allow"],
      defaultId: 0,
      cancelId: 0,
      title: "Site permission",
      message: "Allow " + origin + " to use " + String(requestedFeature).replace(/-/g, " ") + "?",
      detail: "This approval applies only to this site in this browser session.",
    }).then(({ response }) => finish(response === 1)).catch(() => finish(false));
  });
}
const PRIVATE_BLOCKED_CHANNELS = new Set([
  "settings:setPreference", "settings:setKey", "settings:clearKey",
  "ai:chat", "ai:abort", "ai:test",
  "history:add", "history:list", "history:clear",
  "threads:list", "threads:save", "threads:get", "threads:delete",
  "memory:add", "memory:list", "memory:update", "memory:remove", "memory:clear",
  "projects:list", "projects:save", "projects:delete",
  "usage:add", "usage:list",
  "passport:get", "passport:update", "passport:export", "passport:delete",
  "migration:select", "migration:discover", "migration:select-discovered", "migration:commit",
  "reading-list:list", "reading-list:remove",
  "extensions:list", "extensions:install", "extensions:remove",
]);

function safeHttpUrl(value) {
  try {
    const url = new URL(String(value));
    if (url.username || url.password || !url.hostname) return null;
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

app.setName("Ordinal");
app.setAppUserModelId("com.ordinal.browser");
app.userAgentFallback = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

// Preserve existing Loom profiles so the rebrand does not strand user data.
if (process.env.ORDINAL_USER_DATA || process.env.LOOM_USER_DATA) {
  app.setPath("userData", path.resolve(process.env.ORDINAL_USER_DATA ?? process.env.LOOM_USER_DATA));
} else {
  const appData = app.getPath("appData");
  const legacyProfile = ["Loom", "loom"]
    .map((name) => path.join(appData, name))
    .find((candidate) => fs.existsSync(candidate));
  if (legacyProfile) app.setPath("userData", legacyProfile);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
}

function backgroundForTheme() {
  const theme = settings.publicSettings().theme;
  const dark = theme === "dark" || (theme === "system" && nativeTheme.shouldUseDarkColors);
  return dark ? "#0a0a0a" : "#f2f2f0";
}

async function restoreInstalledExtensions(browserSession) {
  for (const saved of settings.getInstalledExtensions()) {
    if (loadedExtensions.has(saved.id)) continue;
    try {
      const extension = await browserSession.loadExtension(saved.path, { allowFileAccess: false });
      loadedExtensions.set(extension.id, {
        id: extension.id,
        name: extension.name || saved.name,
        version: extension.version || saved.version,
        path: saved.path,
      });
    } catch (error) {
      console.warn(`Could not restore extension "${saved.name}":`, error?.message ?? error);
    }
  }
}

async function createWindow({ private: isPrivate = false } = {}) {
  const privatePartition = isPrivate ? `loom-private-${randomUUID()}` : null;
  const browserPartition = privatePartition ?? "persist:loom";
  const browserSession = session.fromPartition(browserPartition);
  if (!isPrivate) await restoreInstalledExtensions(browserSession);
  // Never hold the browser window hostage to a remote filter-list fetch. The
  // session starts immediately; protection becomes active as soon as the cached
  // or freshly downloaded engine is ready, and the UI reports its loading state.
  void applyAdBlocking(browserSession, settings.publicSettings().adBlockingEnabled, isPrivate);
  configureSitePermissions(browserSession);
  configureDownloads(browserSession);
  configurePrivacyHeaders(browserSession);
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 940,
    minHeight: 600,
    show: false,
    frame: false,
    backgroundColor: backgroundForTheme(),
    title: "Ordinal",
    icon: path.join(__dirname, "../build/icon.png"),
    webPreferences: {
      session: browserSession,
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      webviewTag: true,
      additionalArguments: isPrivate ? ["--loom-private=1", `--loom-private-partition=${privatePartition}`] : [],
    },
  });

  win.__loomPrivate = isPrivate;
  windows.add(win);
  win.on("closed", () => {
    windows.delete(win);
    if (privatePartition) {
      const privateBlocker = privateAdBlockers.get(browserSession)?.blocker;
      if (privateBlocker?.isBlockingEnabled(browserSession)) privateBlocker.disableBlockingInSession(browserSession);
      privateAdBlockers.delete(browserSession);
      siteAllowlistBySession.delete(browserSession);
      siteFilterIdsBySession.delete(browserSession);
      permissionGrantsBySession.delete(browserSession);
      browsingSessions.delete(browserSession);
      void browserSession.clearStorageData().catch((error) => console.error("PRIVATE DATA CLEANUP:", error));
      void browserSession.clearCache().catch((error) => console.error("PRIVATE CACHE CLEANUP:", error));
    }
  });

  win.on("maximize", () => win.webContents.send("window:maximized", true));
  win.on("unmaximize", () => win.webContents.send("window:maximized", false));

  win.webContents.setWindowOpenHandler(({ url }) => {
    const safeUrl = safeHttpUrl(url);
    if (safeUrl) void shell.openExternal(safeUrl).catch((error) => console.error("EXTERNAL OPEN:", error));
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });
  win.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    // A renderer must not be able to attach a webview to another profile or
    // create nested webviews with weaker settings.
    if (params.partition !== browserPartition) {
      event.preventDefault();
      return;
    }
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.webSecurity = true;
    webPreferences.allowRunningInsecureContent = false;
    webPreferences.sandbox = true;
    webPreferences.webviewTag = false;
    webPreferences.nodeIntegrationInSubFrames = false;
    webPreferences.nodeIntegrationInWorker = false;
    webPreferences.experimentalFeatures = false;
    webPreferences.plugins = false;
    delete webPreferences.enableBlinkFeatures;
    if (params.src !== "about:blank" && !safeHttpUrl(params.src)) event.preventDefault();
  });

  if (devServerUrl) win.loadURL(devServerUrl);
  else win.loadFile(path.join(__dirname, "../dist/index.html"));

  win.once("ready-to-show", () => {
    if (!isSmoke) win.show();
  });

  return win;
}

app.on("web-contents-created", (_event, contents) => {
  if (contents.getType() !== "webview") return;
  // Remote pages may browse only to ordinary web URLs. Keep file:, data:,
  // javascript:, and custom-protocol navigations out of the browser surface.
  contents.on("will-navigate", (event, details) => {
    const url = typeof details === "string" ? details : details?.url;
    if (url !== "about:blank" && !safeHttpUrl(url)) event.preventDefault();
  });
  contents.on("will-redirect", (event, details) => {
    // Redirect events may include subframes; leave those alone and constrain
    // only top-level document redirects to avoid breaking embedded content.
    if (details && typeof details === "object" && details.isMainFrame === false) return;
    const url = typeof details === "string" ? details : details?.url;
    if (url !== "about:blank" && !safeHttpUrl(url)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    const safeUrl = safeHttpUrl(url);
    if (safeUrl) {
      const host = contents.hostWebContents;
      if (host && !host.isDestroyed()) host.send("loom:open-tab", safeUrl);
    }
    return { action: "deny" };
  });
});

function windowFrom(event) {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== event.sender.mainFrame) {
    throw new Error("Untrusted renderer request.");
  }

  const frameUrl = event.senderFrame?.url ?? "";
  let trusted = false;
  if (devServerUrl) {
    try {
      const expected = new URL(devServerUrl);
      const actual = new URL(frameUrl);
      trusted = actual.origin === expected.origin && actual.pathname === expected.pathname;
    } catch {
      trusted = false;
    }
  } else {
    const expectedFile = pathToFileURL(path.join(__dirname, "../dist/index.html")).href;
    trusted = frameUrl.split("?")[0] === expectedFile;
  }
  if (!trusted) throw new Error("IPC is only available to Ordinal's local application window.");
  return win;
}

const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => {
  const win = windowFrom(event);
  if (win.__loomPrivate && PRIVATE_BLOCKED_CHANNELS.has(channel)) {
    throw new Error("This feature is unavailable in a private window.");
  }
  return fn(event, ...args);
});

handle("window:minimize", (event) => windowFrom(event).minimize());
handle("window:toggleMaximize", (event) => {
  const win = windowFrom(event);
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
  return win.isMaximized();
});
handle("window:close", (event) => windowFrom(event).close());
handle("window:isMaximized", (event) => windowFrom(event).isMaximized());
handle("window:new", async () => {
  const win = await createWindow();
  if (!isSmoke) win.show();
  return true;
});
handle("window:newPrivate", async () => {
  const win = await createWindow({ private: true });
  if (!isSmoke) win.show();
  return true;
});

handle("app:info", (event) => ({
  version: app.getVersion(),
  platform: process.platform,
  private: Boolean(windowFrom(event).__loomPrivate),
}));

handle("app:openDefaultApps", async () => {
  const target = process.platform === "win32" ? "ms-settings:defaultapps" : "x-apple.systempreferences:com.apple.preference.general";
  await shell.openExternal(target);
  return true;
});
handle("app:quit", () => app.quit());

handle("extensions:list", (event) => {
  if (windowFrom(event).__loomPrivate) return [];
  return [...loadedExtensions.values()].map((entry) => ({ ...entry }));
});
handle("extensions:install", async (event) => {
  const win = windowFrom(event);
  if (win.__loomPrivate) throw new Error("Extensions can only be managed in the regular browser profile.");
  if (loadedExtensions.size >= 30) throw new Error("Ordinal supports up to 30 installed extensions.");
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: "Choose an unpacked Chromium extension folder",
    properties: ["openDirectory"],
  });
  if (canceled || !filePaths?.[0]) return null;
  const extensionPath = await fs.promises.realpath(filePaths[0]);
  const stat = await fs.promises.stat(extensionPath);
  if (!stat.isDirectory()) throw new Error("Choose an extension folder.");
  const manifestPath = path.join(extensionPath, "manifest.json");
  let manifest;
  try {
    manifest = JSON.parse(await fs.promises.readFile(manifestPath, "utf8"));
  } catch {
    throw new Error("That folder does not contain a valid manifest.json.");
  }
  if (![2, 3].includes(manifest?.manifest_version) || typeof manifest?.name !== "string" || typeof manifest?.version !== "string") {
    throw new Error("Choose a valid Chromium extension with a supported manifest.");
  }
  const browserSession = session.fromPartition("persist:loom");
  const extension = await browserSession.loadExtension(extensionPath, { allowFileAccess: false });
  const record = {
    id: extension.id,
    name: extension.name || manifest.name,
    version: extension.version || manifest.version,
    path: extensionPath,
  };
  loadedExtensions.set(record.id, record);
  try {
    settings.setInstalledExtensions([
      ...settings.getInstalledExtensions().filter((item) => item.id !== record.id && item.path !== extensionPath),
      record,
    ]);
  } catch (error) {
    browserSession.removeExtension(record.id);
    loadedExtensions.delete(record.id);
    throw error;
  }
  return { ...record };
});
handle("extensions:remove", (event, extensionId) => {
  const win = windowFrom(event);
  if (win.__loomPrivate) throw new Error("Extensions can only be managed in the regular browser profile.");
  const id = String(extensionId ?? "");
  const record = loadedExtensions.get(id);
  if (!record) return false;
  session.fromPartition("persist:loom").removeExtension(id);
  loadedExtensions.delete(id);
  settings.setInstalledExtensions(settings.getInstalledExtensions().filter((item) => item.id !== id));
  return true;
});

handle("settings:get", () => settingsSnapshot());
handle("updates:status", () => updateController.getState());
handle("updates:check", () => checkForUpdates());
handle("updates:install", () => updateController.install());
handle("permissions:list", (event) => {
  const win = windowFrom(event);
  if (win.__loomPrivate) return [];
  const browserSession = session.fromPartition("persist:loom");
  configureSitePermissions(browserSession);
  return listPermissionGrants(permissionGrantsBySession.get(browserSession));
});
handle("permissions:revoke", (event, originValue, permissionValue) => {
  const win = windowFrom(event);
  if (win.__loomPrivate) throw new Error("Permission controls are unavailable in private windows.");
  const browserSession = session.fromPartition("persist:loom");
  configureSitePermissions(browserSession);
  return revokePermissionGrant(permissionGrantsBySession.get(browserSession), originValue, permissionValue);
});
handle("protection:siteState", (event, url) => {
  const win = windowFrom(event);
  return siteProtectionState(win.webContents.session, Boolean(win.__loomPrivate), url);
});
handle("protection:setSite", (event, url, allowed) => {
  const win = windowFrom(event);
  return setSiteProtection(win.webContents.session, Boolean(win.__loomPrivate), url, allowed);
});
handle("settings:setPreference", async (_event, patch) => {
  settings.setPreference(patch);
  if (Array.isArray(patch?.adBlockingAllowlist)) {
    const regularSession = session.fromPartition("persist:loom");
    const allowlist = getSessionSiteAllowlist(regularSession, false);
    allowlist.clear();
    for (const host of settings.publicSettings().adBlockingAllowlist) allowlist.add(host);
    if (adBlocker?.isBlockingEnabled(regularSession)) applySiteAllowlist(regularSession, adBlocker, false);
  }
  if (typeof patch?.adBlockingEnabled === "boolean") {
    await Promise.all([...browsingSessions.entries()].map(([browserSession, isPrivate]) =>
      applyAdBlocking(browserSession, patch.adBlockingEnabled, isPrivate),
    ));
  }
  for (const win of windows) {
    if (!win.isDestroyed()) win.setBackgroundColor(backgroundForTheme());
  }
  return settingsSnapshot();
});
handle("settings:setKey", (_event, provider, key) => {
  settings.setKey(provider, key);
  return settingsSnapshot();
});
handle("settings:clearKey", (_event, provider) => {
  settings.clearKey(provider);
  return settingsSnapshot();
});

handle("ai:models", () => ai.models());
handle("ai:chat", async (event, payload) => {
  const requestId = String(payload?.requestId ?? "");
  const sender = event.sender;
  try {
    const result = await ai.chat(payload, (delta) => {
      if (!sender.isDestroyed()) sender.send("ai:event", { requestId, type: "delta", text: delta });
    });
    if (!sender.isDestroyed())
      sender.send("ai:event", { requestId, type: "done", ...result });
    return result;
  } catch (error) {
    const message = String(error?.message ?? error);
    if (!sender.isDestroyed()) sender.send("ai:event", { requestId, type: "error", message });
    throw new Error(message);
  }
});
handle("ai:abort", (_event, requestId) => ai.abort(requestId));
handle("ai:test", (_event, payload) => ai.test(payload));

handle("history:add", (_event, visit) => store.addVisit(visit ?? {}));
handle("history:list", (_event, limit) => store.listHistory(limit));
handle("history:clear", () => store.clearHistory());

handle("threads:list", () => store.listThreads());
handle("threads:save", (_event, thread) => store.saveThread(thread));
handle("threads:get", (_event, id) => store.getThread(id));
handle("threads:delete", (_event, id) => store.deleteThread(id));

handle("memory:add", (_event, note) => store.addMemory(note ?? {}));
handle("memory:list", () => store.listMemory());
handle("memory:update", (_event, id, text) => store.updateMemory(id, text));
handle("memory:remove", (_event, id) => store.removeMemory(id));
handle("memory:clear", () => store.clearMemory());

handle("projects:list", () => store.listProjects());
handle("projects:save", (_event, project) => store.saveProject(project ?? {}));
handle("projects:delete", (_event, id) => store.deleteProject(id));

handle("usage:add", (_event, entry) => store.addUsage(entry ?? {}));
handle("usage:list", (_event, limit) => store.listUsage(limit));

handle("passport:get", () => passport.getPassport());
handle("passport:update", (_event, patch) => passport.updatePassport(patch));
handle("passport:export", () => passport.exportPassport());
handle("passport:delete", () => passport.deletePassport());

handle("migration:discover", async (event) => {
  windowFrom(event);
  for (const [key, value] of discoveredBrowserProfiles) {
    if (Date.now() - value.discoveredAt > 10 * 60 * 1000) discoveredBrowserProfiles.delete(key);
  }
  const found = await discoverInstalledBrowserProfiles();
  return found.map((profile) => {
    const id = randomUUID();
    discoveredBrowserProfiles.set(id, { ...profile, discoveredAt: Date.now() });
    return {
      id,
      browser: profile.browser,
      profileName: profile.profileName,
      bookmarksAvailable: profile.files.some((file) => path.basename(file) === "Bookmarks"),
      historyAvailable: profile.files.some((file) => path.basename(file) === "History" || path.basename(file) === "places.sqlite"),
      readingListAvailable: profile.files.some((file) => path.basename(file) === "Bookmarks"),
      preferencesAvailable: profile.files.some((file) => ["Preferences", "prefs.js"].includes(path.basename(file))),
    };
  });
});
handle("migration:select-discovered", async (event, profileIds) => {
  windowFrom(event);
  if (!Array.isArray(profileIds) || profileIds.length < 1 || profileIds.length > IMPORT_LIMITS.maxFiles) {
    throw new Error(`Choose between 1 and ${IMPORT_LIMITS.maxFiles} detected browser profiles.`);
  }
  const profiles = profileIds.map((id) => discoveredBrowserProfiles.get(String(id))).filter((profile) => profile && Date.now() - profile.discoveredAt <= 10 * 60 * 1000);
  if (profiles.length !== profileIds.length) throw new Error("The detected profile list expired. Scan again.");
  const files = [...new Set(profiles.flatMap((profile) => profile.files))];
  if (files.length > IMPORT_LIMITS.maxFiles) throw new Error(`Choose profiles containing no more than ${IMPORT_LIMITS.maxFiles} data files.`);
  let totalBytes = 0;
  for (const file of files) {
    const stat = await fs.promises.stat(file);
    if (!stat.isFile()) throw new Error("A detected browser data file is no longer available.");
    totalBytes += stat.size;
    if (stat.size > IMPORT_LIMITS.maxFileBytes || totalBytes > IMPORT_LIMITS.maxTotalBytes) {
      throw new Error("The detected browser data exceeds the 50 MB combined import limit.");
    }
  }
  const parsed = await parseBrowserImportFiles(files);
  const token = randomUUID();
  pendingBrowserImports.set(token, { parsed, createdAt: Date.now() });
  return {
    token,
    filename: profiles.map((profile) => `${profile.browser} · ${profile.profileName}`).join(", "),
    bookmarks: parsed.bookmarks.length,
    history: parsed.history.length,
    readingList: parsed.readingList?.length ?? 0,
    browserSettings: parsed.browserSettings ?? {},
    sources: profiles.map((profile) => profile.browser),
  };
});
handle("migration:select", async (event) => {
  const win = windowFrom(event);
  const selection = await dialog.showOpenDialog(win, {
    title: "Import browser data",
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "All browser data files", extensions: ["*"] }],
  });
  if (selection.canceled || !selection.filePaths.length) return null;
  if (selection.filePaths.length > IMPORT_LIMITS.maxFiles) {
    throw new Error(`Choose no more than ${IMPORT_LIMITS.maxFiles} files at once.`);
  }
  let totalBytes = 0;
  for (const selectedPath of selection.filePaths) {
    const stat = await fs.promises.stat(selectedPath);
    if (!stat.isFile()) throw new Error("Every selected item must be a regular file.");
    totalBytes += stat.size;
    if (stat.size > IMPORT_LIMITS.maxFileBytes || totalBytes > IMPORT_LIMITS.maxTotalBytes) {
      throw new Error("Each selected file must be no larger than 25 MB and the combined import must not exceed 50 MB.");
    }
  }
  const parsed = await parseBrowserImportFiles(selection.filePaths);
  const token = randomUUID();
  pendingBrowserImports.set(token, { parsed, createdAt: Date.now() });
  for (const [key, value] of pendingBrowserImports) {
    if (Date.now() - value.createdAt > 10 * 60 * 1000) pendingBrowserImports.delete(key);
  }
  return {
    token,
    filename: selection.filePaths.map((file) => path.basename(file)).join(", "),
    bookmarks: parsed.bookmarks.length,
    history: parsed.history.length,
    readingList: parsed.readingList?.length ?? 0,
    browserSettings: parsed.browserSettings ?? {},
    sources: parsed.sources ?? [],
  };
});
handle("migration:commit", (_event, token, approvedSettings = {}) => {
  const key = String(token ?? "");
  const staged = pendingBrowserImports.get(key);
  if (!staged || Date.now() - staged.createdAt > 10 * 60 * 1000) {
    pendingBrowserImports.delete(key);
    throw new Error("This import preview expired. Select the export file again.");
  }
  pendingBrowserImports.delete(key);
  const available = staged.parsed.browserSettings ?? {};
  const patch = {};
  if (approvedSettings.searchEngine === true && ["google", "duckduckgo", "brave", "bing"].includes(available.searchEngine)) patch.searchEngine = available.searchEngine;
  if (approvedSettings.homepage === true && typeof available.homepage === "string") patch.homepage = available.homepage;
  if (approvedSettings.startupUrls === true && Array.isArray(available.startupUrls)) patch.startupUrls = available.startupUrls;
  const appliedSettings = Object.keys(patch).length ? settings.setPreference(patch) : undefined;
  const imported = store.importBrowserData(staged.parsed);
  return {
    ...imported,
    appliedSettings: appliedSettings ? {
      ...(patch.searchEngine ? { searchEngine: appliedSettings.searchEngine } : {}),
      ...(patch.homepage ? { homepage: appliedSettings.homepage } : {}),
      ...(patch.startupUrls ? { startupUrls: appliedSettings.startupUrls } : {}),
    } : {},
  };
});
handle("reading-list:list", (event, limit) => {
  const win = windowFrom(event);
  if (win.__loomPrivate) return [];
  return store.listReadingList(limit);
});
handle("reading-list:remove", (event, id) => {
  const win = windowFrom(event);
  if (win.__loomPrivate) throw new Error("Reading list is unavailable in private windows.");
  return store.removeReadingListItem(id);
});
handle("bookmarks:list", (_event, limit) => store.listBookmarks(limit));
handle("bookmarks:add", (_event, bookmark) => store.addBookmark(bookmark ?? {}));
handle("bookmarks:remove", (_event, id) => store.removeBookmark(id));
handle("bookmarks:find", (_event, url) => store.findBookmark(url));

handle("downloads:list", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || win.__loomPrivate) return [];
  return [...downloadRecords.values()].sort((a, b) => b.startedAt - a.startedAt);
});
handle("downloads:cancel", (event, id) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || win.__loomPrivate) throw new Error("Downloads are unavailable in private windows.");
  const key = String(id ?? "");
  const item = downloadItems.get(key);
  if (!item || item.isDone()) return false;
  item.cancel();
  return true;
});
handle("downloads:reveal", (event, id) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || win.__loomPrivate) throw new Error("Downloads are unavailable in private windows.");
  const record = downloadRecords.get(String(id ?? ""));
  if (!record || record.state !== "completed") throw new Error("This download is not ready to open.");
  shell.showItemInFolder(record.savePath);
  return true;
});

handle("browser:openTab", (event, url) => {
  const safeUrl = safeHttpUrl(url);
  if (!safeUrl) throw new Error("Only valid http(s) links can be opened.");
  windowFrom(event).webContents.send("loom:open-tab", safeUrl);
  return true;
});

handle("shell:openExternal", (_event, url) => {
  const safeUrl = safeHttpUrl(url);
  if (!safeUrl) throw new Error("Only valid http(s) links can be opened.");
  return shell.openExternal(safeUrl);
});

async function runSmoke(win) {
  const outDir = path.join(process.cwd(), "artifacts");
  fs.mkdirSync(outDir, { recursive: true });
  const shot = async (name) => {
    if (process.env.LOOM_SMOKE_NO_SCREENSHOTS === "1") return;
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, name), image.toPNG());
  };
  const js = (code) => win.webContents.executeJavaScript(code);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const waitFor = async (condition, label, timeoutMs = 20_000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const value = await js(condition);
      if (value) return value;
      await sleep(400);
    }
    throw new Error(`Timed out waiting for ${label}`);
  };

  try {
    console.log("SMOKE STORAGE BACKEND " + settingsSnapshot().secureStorageBackend);
    await waitFor(
      `!!document.querySelector('.loom-shell') && !!document.querySelector('.task-view')`,
      "application shell and initial task view",
      30_000,
    );
    const fontProbe = await js(`(async () => {
      await document.fonts.ready;
      const faces = [...document.fonts].filter((face) => face.family.replace(/[\\\"']/g, '') === 'Geist');
      await document.fonts.load('16px Geist');
      return {
        faceFound: faces.length > 0,
        faceLoaded: faces.some((face) => face.status === 'loaded'),
        fontAvailable: document.fonts.check('16px Geist'),
        source: faces[0]?.source ?? null,
      };
    })()`);
    if (!fontProbe.faceFound || !fontProbe.faceLoaded || !fontProbe.fontAvailable) {
      throw new Error("Geist font did not load in the renderer: " + JSON.stringify(fontProbe));
    }
    console.log("SMOKE GEIST FONT " + JSON.stringify(fontProbe));
    const probe = await js(
      `({ root: !!document.querySelector('#root'), shell: !!document.querySelector('.loom-shell'), rail: !!document.querySelector('.rail'), task: !!document.querySelector('.task-view'), title: document.title, text: document.body.innerText.slice(0, 160) })`,
    );
    if (!probe.shell || !probe.task) throw new Error("App shell not rendered: " + JSON.stringify(probe));

    let rejectedInsecureOllama = false;
    try { settings.normalizeOllamaUrl("http://192.0.2.1:11434"); }
    catch { rejectedInsecureOllama = true; }
    if (!rejectedInsecureOllama) throw new Error("Insecure remote HTTP Ollama endpoint was not rejected.");
    const credentialUrlRejected = await js(
      `window.loom.shell.openExternal("https://user:pass@example.com").then(() => false, () => true)`,
    );
    if (!credentialUrlRejected) throw new Error("External URLs containing embedded credentials were not rejected.");

    const storageMarker = "loom-encrypted-storage-smoke-" + Date.now();
    store.addMemory({ text: storageMarker });
    const encryptedProfilePath = path.join(app.getPath("userData"), "loom-data.json");
    const encryptedProfileText = fs.readFileSync(encryptedProfilePath, "utf8");
    const encryptedProfile = JSON.parse(encryptedProfileText);
    if (encryptedProfile.format !== "loom-encrypted-json-v2" || encryptedProfileText.includes(storageMarker)) {
      throw new Error("Browsing history and AI data are not encrypted at rest.");
    }
    const decryptedProfile = readEncryptedJson(encryptedProfilePath, {});
    if (!decryptedProfile.memory?.some((note) => note.text === storageMarker)) {
      throw new Error("Encrypted profile data could not be decrypted after writing.");
    }
    const legacyProfilePath = path.join(app.getPath("userData"), "legacy-migration-smoke.json");
    const legacyMarker = "loom-legacy-migration-smoke-" + Date.now();
    fs.writeFileSync(legacyProfilePath, JSON.stringify({ marker: legacyMarker }), { mode: 0o600 });
    await migrateLegacyJsonFile(legacyProfilePath);
    const migratedProfile = readEncryptedJson(legacyProfilePath, {});
    const migratedText = fs.readFileSync(legacyProfilePath, "utf8");
    if (migratedProfile.marker !== legacyMarker || migratedText.includes(legacyMarker) ||
        JSON.parse(migratedText).format !== "loom-encrypted-json-v2") {
      throw new Error("Legacy plaintext profile data was not migrated to encrypted storage.");
    }
    fs.rmSync(legacyProfilePath, { force: true });
    const smokeNote = store.listMemory().find((note) => note.text === storageMarker);
    if (smokeNote) store.removeMemory(smokeNote.id);

    settings.setPreference({ adBlockingAllowlist: settings.publicSettings().adBlockingAllowlist });
    const encryptedSettingsPath = path.join(app.getPath("userData"), "settings.json");
    const encryptedSettingsText = fs.readFileSync(encryptedSettingsPath, "utf8");
    if (JSON.parse(encryptedSettingsText).format !== "loom-encrypted-json-v2") {
      throw new Error("Browser settings are not encrypted at rest.");
    }

    const passportSmoke = await js(`(async () => {
      const api = window.loom.passport;
      const marker = "ordinal-passport-smoke-" + Date.now();
      const updated = await api.update({
        displayName: marker,
        username: "ordinal_smoke",
        profileVisibility: true,
        customization: { accentColor: "#79648C" },
      });
      const exported = await api.export();
      const valid = updated.displayName === marker &&
        updated.username === "ordinal_smoke" &&
        updated.customization.accentColor === "#79648C" &&
        exported.includes(marker);
      await api.delete();
      const cleared = await api.get();
      return { valid, cleared: cleared.displayName === "" && cleared.username === "" && cleared.profileVisibility === false };
    })()`);
    if (!passportSmoke?.valid || !passportSmoke?.cleared) {
      throw new Error("Ordinal Passport persistence, export, or reset smoke test failed.");
    }
    const passportFilePath = path.join(app.getPath("userData"), "passport.json");
    const passportFileText = fs.readFileSync(passportFilePath, "utf8");
    const passportEnvelope = JSON.parse(passportFileText);
    if (passportEnvelope.format !== "loom-encrypted-json-v2" ||
        passportFileText.includes("ordinal_smoke") ||
        passportFileText.includes("ordinal-passport-smoke")) {
      throw new Error("Ordinal Passport data was not stored in the encrypted profile format.");
    }
    const passportInvalidPatchRejected = await js(
      `window.loom.passport.update({ unexpectedField: true }).then(() => false, () => true)`,
    );
    if (!passportInvalidPatchRejected) throw new Error("Ordinal Passport accepted an unknown profile field.");

    if (process.env.LOOM_SMOKE_REQUIRE_ADBLOCK === "1") {
      const protectionStatus = await js("window.loom && window.loom.settings.get().then((value) => value.adBlockingStatus)");
      if (protectionStatus !== "ready") throw new Error(`Ad/tracker protection failed to initialize: ${protectionStatus ?? "unavailable"}`);
    }
    await shot("smoke-home.png");

    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))");
    await sleep(500);
    await shot("smoke-palette.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    await sleep(300);

    await js(`window.__loomSmoke && window.__loomSmoke.navigate('https://example.com')`);
    await waitFor(`window.__loomSmoke && window.__loomSmoke.state().loading === false && window.__loomSmoke.state().url.includes('example')`, "example.com load", 30_000);
    await sleep(700);
    await shot("smoke-web.png");
    const page = webContents.getAllWebContents().find((wc) => wc !== win.webContents && wc.getURL().includes("example"));
    if (!page) throw new Error("Smoke navigation did not create an example.com web contents.");
    if (process.env.LOOM_SMOKE_NO_SCREENSHOTS !== "1") {
      const image = await page.capturePage();
      fs.writeFileSync(path.join(outDir, "smoke-page.png"), image.toPNG());
    }

    const siteAllowed = await js(`window.loom.protection.setSite("https://example.com", true)`);
    if (!siteAllowed?.allowed || siteAllowed.host !== "example.com") {
      throw new Error("Per-site Shields failed to add an allowlist exception.");
    }
    const siteRestored = await js(`window.loom.protection.setSite("https://example.com", false)`);
    if (siteRestored?.allowed) throw new Error("Per-site Shields failed to restore blocking.");
    if (settings.publicSettings().adBlockingAllowlist.includes("example.com")) {
      throw new Error("Restored site protection still appears in the persistent allowlist.");
    }

    const privateSmokeWindow = await createWindow({ private: true });
    await new Promise((resolve) => {
      if (!privateSmokeWindow.webContents.isLoading()) return resolve();
      privateSmokeWindow.webContents.once("did-finish-load", resolve);
    });
    const privatePassportBlocked = await privateSmokeWindow.webContents.executeJavaScript(
      `window.loom.passport.get().then(() => false, () => true)`,
    );
    if (!privatePassportBlocked) throw new Error("Private window unexpectedly accessed the regular Passport profile.");
    const privateSiteAllowed = await privateSmokeWindow.webContents.executeJavaScript(
      `window.loom.protection.setSite("https://example.com", true)`,
    );
    if (!privateSiteAllowed?.allowed) throw new Error("Private-window Shields could not add a temporary site exception.");
    if (settings.publicSettings().adBlockingAllowlist.includes("example.com")) {
      throw new Error("A private-window Shields exception leaked into regular browsing settings.");
    }
    const privateClosed = new Promise((resolve) => privateSmokeWindow.once("closed", resolve));
    privateSmokeWindow.close();
    await privateClosed;

    await js(`window.__loomSmoke && window.__loomSmoke.newTask()`);
    await sleep(700);
    await shot("smoke-task.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', ctrlKey: true, bubbles: true }))");
    await sleep(450);

    await js(`document.querySelector('.bubble-orb')?.click()`);
    await sleep(450);
    await shot("smoke-bubble.png");
    await js(`document.querySelector('.bubble-orb')?.click()`);
    await sleep(250);

    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: ',', ctrlKey: true, bubbles: true }))");
    await sleep(600);
    await shot("smoke-settings.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    await sleep(250);

    await js(`window.__loomSmoke && window.__loomSmoke.openProfile && window.__loomSmoke.openProfile()`);
    await sleep(700);
    await shot("smoke-profile.png");
    await js(`document.querySelectorAll('.profile-tabs button')[2]?.click()`);
    await sleep(450);
    await shot("smoke-profile-projects.png");
    await js(`document.querySelectorAll('.profile-tabs button')[1]?.click()`);
    await sleep(450);
    await shot("smoke-profile-memory.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    await sleep(250);

    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', ctrlKey: true, bubbles: true }))");
    await sleep(400);
    await js(`document.querySelector('.proj-chip')?.click()`);
    await sleep(450);
    await shot("smoke-project-pop.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    await js(`document.querySelector('.mode-chip')?.click()`);
    await sleep(450);
    await shot("smoke-mode-pop.png");
    await js("document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))");
    await sleep(250);

    if (process.env.LOOM_SMOKE_PROFILE === "1") {
      const setField = `(el, value) => {
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }`;
      await js(`window.__loomSmoke.openProfile && window.__loomSmoke.openProfile()`);
      await sleep(500);
      await js(`document.querySelectorAll('.profile-tabs button')[2]?.click()`);
      await sleep(350);
      await js(`document.querySelector('.prof-proj-head .btn')?.click()`);
      await sleep(300);
      const filled = await js(`(() => {
        const set = ${setField};
        const input = document.querySelector('.prof-input');
        const area = document.querySelector('.prof-proj-form .prof-textarea');
        if (!input || !area) return false;
        set(input, 'Smoke project');
        set(area, 'Answer in two sentences and cite sources.');
        return true;
      })()`);
      console.log("SMOKE PROJECT FORM " + filled);
      await sleep(250);
      await js(`document.querySelector('.prof-form-actions .btn-primary')?.click()`);
      await sleep(650);
      await shot("smoke-profile-projects-filled.png");

      await js(`document.querySelectorAll('.profile-tabs button')[1]?.click()`);
      await sleep(350);
      await js(`(() => {
        const set = ${setField};
        const area = document.querySelector('.prof-memory .prof-textarea');
        if (!area) return false;
        set(area, 'Prefers concise answers with sources.');
        return true;
      })()`);
      await sleep(250);
      await js(`document.querySelector('.prof-mem-add .btn-primary')?.click()`);
      await sleep(650);
      await shot("smoke-profile-memory-filled.png");

      await sleep(250);
      await js(`window.confirm = () => true; true`);
      await js(`document.querySelectorAll('.profile-tabs button')[2]?.click()`);
      await sleep(400);
      const cleaned = await js(`(() => {
        const card = [...document.querySelectorAll('.proj-card')].find((item) => item.innerText.includes('Smoke project'));
        if (!card) return false;
        card.querySelector('button[aria-label="Delete project"]')?.click();
        return true;
      })()`);
      console.log("SMOKE PROJECT CLEANUP " + cleaned);
      await sleep(400);
      await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
      await sleep(250);
    }

    if (process.env.LOOM_SMOKE_ACTION === "1") {
      await js(`window.__loomDebug = true`);
      await js(`window.__loomSmoke && window.__loomSmoke.newTask()`);
      await sleep(800);
      if (process.env.LOOM_SMOKE_AUTO === "1") {
        await js(`document.querySelector('.mode-chip')?.click()`);
        await sleep(350);
        await js(`document.querySelectorAll('.mode-row')[1]?.click()`);
        await sleep(350);
      }
      const before = await js(
        `({ tabs: [...document.querySelectorAll('.tab-pill')].map((t) => t.innerText.replace(/\\s+/g, ' ')), active: document.querySelector('.tab-pill.is-active')?.innerText })`,
      );
      console.log("SMOKE BEFORE ASK " + JSON.stringify(before));
      await js(
        `window.__loomSmoke && window.__loomSmoke.ask('Open example.com in a browser tab and tell me the page title. Use a loom-action block.')`,
      );
      await waitFor(`window.__loomSmoke && window.__loomSmoke.state().chatDone === true`, "action proposal", 300_000);
      await sleep(700);
      const after = await js(
        `({ tabs: [...document.querySelectorAll('.tab-pill')].map((t) => t.innerText.replace(/\\s+/g, ' ')), active: document.querySelector('.tab-pill.is-active')?.innerText, card: document.querySelector('.action-card')?.className, chat: document.querySelector('.msg-list')?.innerText.slice(0, 300) })`,
      );
      console.log("SMOKE AFTER ASK " + JSON.stringify(after));
      await shot("smoke-action.png");
      const clicked = await js(`(() => { const b = document.querySelector('.action-run'); if (!b) return false; b.click(); return true; })()`);
      console.log("SMOKE ACTION CARD " + clicked);
      if (!clicked) throw new Error("Expected the AI action proposal to include a Run button.");
      if (process.env.LOOM_SMOKE_AUTO === "1") {
        await sleep(2500);
        await waitFor(`window.__loomSmoke && window.__loomSmoke.state().chatDone === true`, "auto action follow-up", 300_000);
        await sleep(700);
        await shot("smoke-action-done.png");
        console.log("SMOKE AUTO CARD " + (await js(`document.querySelector('.action-card')?.className`)));
      } else if (clicked) {
        await sleep(2000);
        await shot("smoke-action-running.png");
        await waitFor(`window.__loomSmoke && window.__loomSmoke.state().chatDone === true`, "action follow-up", 300_000);
        await sleep(700);
        await shot("smoke-action-done.png");
      }
    }

    if (process.env.LOOM_SMOKE_AI === "1") {
      await js(`window.__loomSmoke && window.__loomSmoke.ask('In one sentence, what is this page about?')`);
      await waitFor(
        `window.__loomSmoke && window.__loomSmoke.state().chatDone === true`,
        "AI response",
        300_000,
      );
      await sleep(700);
      await shot("smoke-ai.png");
    }

    await js(`window.__loomSmoke && window.__loomSmoke.setTheme('dark')`);
    await sleep(900);
    await shot("smoke-dark.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', ctrlKey: true, bubbles: true }))");
    await sleep(600);
    await shot("smoke-dark-home.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', ctrlKey: true, bubbles: true }))");
    await js(`window.__loomSmoke && window.__loomSmoke.setTheme('light')`);

    console.log("SMOKE OK " + JSON.stringify(probe));
    setTimeout(() => app.exit(0), 200);
  } catch (error) {
    console.error("SMOKE FAIL: " + (error?.stack ?? error?.message ?? error));
    await shot("smoke-fail.png").catch(() => {});
    app.exit(1);
  }
}

app.whenReady().then(async () => {
  try {
    await initializeSecureStorage(app.getPath("userData"));
  } catch (error) {
    dialog.showErrorBox("Ordinal secure storage unavailable", String(error?.message ?? error));
    app.quit();
    return;
  }

  nativeTheme.on("updated", () => {
    for (const win of windows) {
      if (!win.isDestroyed()) win.setBackgroundColor(backgroundForTheme());
    }
  });

  const win = await createWindow();
  if (!isSmoke) {
    setTimeout(() => { void checkForUpdates(); }, 12_000);
    startAutomaticUpdateChecks();
  }
  if (isSmoke) {
    win.webContents.on("console-message", (event) => {
      if (event.level === "error") console.error("RENDERER:", event.message);
      else if (process.env.LOOM_SMOKE_DEBUG === "1") console.log("RENDERER:", event.message);
    });
    win.showInactive();
    win.webContents.on("did-finish-load", () => {
      runSmoke(win);
    });
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

process.on("uncaughtException", (error) => {
  console.error("MAIN ERROR:", error);
  if (!isSmoke) dialog.showErrorBox("Ordinal", String(error?.message ?? error));
});

process.on("unhandledRejection", (error) => {
  console.error("MAIN REJECTION:", error);
});
