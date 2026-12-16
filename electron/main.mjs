import { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, webContents, session } from "electron";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { mayUseBridge, isAllowedGuest, privatePreferences, WEB_PARTITION } from "./services/window-policy.mjs";
import { verifyPrivateWindow } from "./services/private-smoke.mjs";
import * as ai from "./services/ai.mjs";
import * as settings from "./services/settings.mjs";
import * as store from "./services/store.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isSmoke = process.env.LOOM_SMOKE === "1";
const devServerUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;
const appPage = path.join(__dirname, "../dist/index.html");
const trustedPage = devServerUrl ? new URL(devServerUrl).href : pathToFileURL(appPage).href;

const windows = new Set();
const restrictedSessions = new WeakSet();

// Until Loom has a site permission UI, browsing never grants privileged site capabilities.
function restrictSitePermissions(browserSession) {
  if (restrictedSessions.has(browserSession)) return;
  browserSession.setPermissionCheckHandler(() => false);
  browserSession.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
  browserSession.setDevicePermissionHandler(() => false);
  restrictedSessions.add(browserSession);
}

app.setAppUserModelId("com.loom.browser");
app.userAgentFallback = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

if (process.env.LOOM_USER_DATA) app.setPath("userData", path.resolve(process.env.LOOM_USER_DATA));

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

function createWindow({ private: isPrivate = false } = {}) {
  const partition = isPrivate ? `loom-private-${randomUUID()}` : WEB_PARTITION;
  restrictSitePermissions(session.fromPartition(partition));
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 940,
    minHeight: 600,
    show: false,
    frame: false,
    backgroundColor: backgroundForTheme(),
    title: "Loom",
    icon: path.join(__dirname, "../build/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      backgroundThrottling: false,
      webviewTag: true,
      ...(isPrivate ? { partition, additionalArguments: [`--loom-private-partition=${partition}`] } : {}),
    },
  });

  win.__loomPrivate = isPrivate;
  windows.add(win);
  win.on("closed", () => {
    windows.delete(win);
    if (isPrivate) {
      const isolated = session.fromPartition(partition);
      void Promise.allSettled([isolated.clearStorageData(), isolated.clearCache()]);
    }
  });

  win.on("maximize", () => win.webContents.send("window:maximized", true));
  win.on("unmaximize", () => win.webContents.send("window:maximized", false));

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });
  win.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.sandbox = true;
    webPreferences.nodeIntegrationInSubFrames = false;
    webPreferences.nodeIntegrationInWorker = false;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.webSecurity = true;
    webPreferences.allowRunningInsecureContent = false;
    if (!isAllowedGuest(partition, params)) event.preventDefault();
  });

  if (devServerUrl) win.loadURL(trustedPage);
  else win.loadFile(appPage);

  win.once("ready-to-show", () => {
    if (!isSmoke) win.show();
  });

  return win;
}

app.on("web-contents-created", (_event, contents) => {
  if (contents.getType() !== "webview") return;
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) {
      const host = contents.hostWebContents;
      if (host && !host.isDestroyed()) host.send("loom:open-tab", url);
    }
    return { action: "deny" };
  });
});

function windowFrom(event) {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || !windows.has(win)) throw new Error("No window for this request.");
  return win;
}

const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => {
  const win = windowFrom(event);
  const frame = event.senderFrame;
  if (!mayUseBridge(channel, {
    privateMode: win.__loomPrivate,
    topFrame: Boolean(frame && frame === win.webContents.mainFrame),
    trustedPage: frame?.url === trustedPage,
  })) throw new Error("This action is unavailable in this Loom window.");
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
handle("window:newPrivate", () => {
  const win = createWindow({ private: true });
  if (!isSmoke) win.show();
  return true;
});

handle("app:info", (event) => ({
  version: app.getVersion(),
  platform: process.platform,
  private: Boolean(windowFrom(event).__loomPrivate),
}));

handle("settings:get", (event) => {
  const prefs = settings.publicSettings();
  return windowFrom(event).__loomPrivate ? privatePreferences(prefs) : prefs;
});
handle("settings:setPreference", (_event, patch) => {
  const next = settings.setPreference(patch);
  for (const win of windows) {
    if (!win.isDestroyed()) win.setBackgroundColor(backgroundForTheme());
  }
  return next;
});
handle("settings:setKey", (_event, provider, key) => settings.setKey(provider, key));
handle("settings:clearKey", (_event, provider) => settings.clearKey(provider));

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

handle("shell:openExternal", (_event, url) => {
  if (!/^https?:\/\//.test(String(url))) throw new Error("Only http(s) links can be opened.");
  return shell.openExternal(url);
});

async function runSmoke(win) {
  const outDir = path.join(process.cwd(), "artifacts");
  fs.mkdirSync(outDir, { recursive: true });
  const shot = async (name) => {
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
    await sleep(1800);
    const probe = await js(
      `({ root: !!document.querySelector('#root'), shell: !!document.querySelector('.loom-shell'), rail: !!document.querySelector('.rail'), task: !!document.querySelector('.task-view'), title: document.title, text: document.body.innerText.slice(0, 160) })`,
    );
    if (!probe.shell || !probe.task) throw new Error("App shell not rendered: " + JSON.stringify(probe));
    await shot("smoke-home.png");

    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))");
    await sleep(500);
    await shot("smoke-palette.png");
    await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    await sleep(300);

    await js(`window.__loomSmoke && window.__loomSmoke.navigate('https://example.com')`);
    await waitFor(`window.__loomSmoke && window.__loomSmoke.state().loading === false && window.__loomSmoke.state().url.includes('example')`, "example.com load", 30_000).catch((error) => {
      console.error("SMOKE NOTE:", error.message);
    });
    await sleep(700);
    await shot("smoke-web.png");
    const page = webContents.getAllWebContents().find((wc) => wc !== win.webContents && wc.getURL().includes("example"));
    if (page) {
      const image = await page.capturePage();
      fs.writeFileSync(path.join(outDir, "smoke-page.png"), image.toPNG());
    }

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
      await waitFor(`window.__loomSmoke && window.__loomSmoke.state().chatDone === true`, "action proposal", 300_000).catch(
        (error) => console.error("SMOKE NOTE:", error.message),
      );
      await sleep(700);
      const after = await js(
        `({ tabs: [...document.querySelectorAll('.tab-pill')].map((t) => t.innerText.replace(/\\s+/g, ' ')), active: document.querySelector('.tab-pill.is-active')?.innerText, card: document.querySelector('.action-card')?.className, chat: document.querySelector('.msg-list')?.innerText.slice(0, 300) })`,
      );
      console.log("SMOKE AFTER ASK " + JSON.stringify(after));
      await shot("smoke-action.png");
      const clicked = await js(`(() => { const b = document.querySelector('.action-run'); if (!b) return false; b.click(); return true; })()`);
      console.log("SMOKE ACTION CARD " + clicked);
      if (process.env.LOOM_SMOKE_AUTO === "1") {
        await sleep(2500);
        await waitFor(`window.__loomSmoke && window.__loomSmoke.state().chatDone === true`, "auto action follow-up", 300_000).catch(
          (error) => console.error("SMOKE NOTE:", error.message),
        );
        await sleep(700);
        await shot("smoke-action-done.png");
        console.log("SMOKE AUTO CARD " + (await js(`document.querySelector('.action-card')?.className`)));
      } else if (clicked) {
        await sleep(2000);
        await shot("smoke-action-running.png");
        await waitFor(`window.__loomSmoke && window.__loomSmoke.state().chatDone === true`, "action follow-up", 300_000).catch(
          (error) => console.error("SMOKE NOTE:", error.message),
        );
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
      ).catch((error) => console.error("SMOKE NOTE:", error.message));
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
    console.error("SMOKE FAIL: " + (error?.message ?? error));
    await shot("smoke-fail.png").catch(() => {});
    app.exit(1);
  }
}

app.whenReady().then(() => {
  nativeTheme.on("updated", () => {
    for (const win of windows) {
      if (!win.isDestroyed()) win.setBackgroundColor(backgroundForTheme());
    }
  });

  const win = createWindow();
  if (isSmoke) {
    win.webContents.on("console-message", (event) => {
      if (event.level === "error") console.error("RENDERER:", event.message);
      else if (process.env.LOOM_SMOKE_DEBUG === "1") console.log("RENDERER:", event.message);
    });
    win.showInactive();
    win.webContents.on("did-finish-load", () => {
      if (process.env.LOOM_SMOKE_PRIVATE === "1") {
        verifyPrivateWindow(win, createWindow).then(
          () => { console.log("Loom private-window checks passed."); app.exit(0); },
          (error) => { console.error(error); app.exit(1); },
        );
      } else runSmoke(win);
    });
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

process.on("uncaughtException", (error) => {
  console.error("MAIN ERROR:", error);
  if (!isSmoke) dialog.showErrorBox("Loom", String(error?.message ?? error));
});

process.on("unhandledRejection", (error) => {
  console.error("MAIN REJECTION:", error);
});
