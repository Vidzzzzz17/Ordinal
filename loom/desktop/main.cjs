const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  Menu,
  dialog,
  shell,
  clipboard,
  ClipboardItem,
  safeStorage,
} = require("electron");
const { pathToFileURL } = require("node:url");
const {reviewedLink,captureMatches}=require("./page-actions.cjs");
const { Recovery } = require("./recovery.cjs");
const { readPage } = require("./reader.cjs");
const { NetworkFilters } = require("./filter-engine.cjs");
const { outgoing, incoming } = require("./request-policy.cjs");
const path = require("node:path");
const shellPath = path.join(__dirname, "../ui/index.html");
const fs = require("node:fs");
const { destination, navigationIntent, startupURL, validEngine, webURL, cleanLink } = require("../shared/browser.cjs");
const { readSearchPreferences, selectSearchPreference } = require("./search-preferences.cjs");
const {
  Preferences,
  host,
  cosmeticStyles,
  ruleCount,
} = require("../shared/protection.cjs");
const ai = require("../shared/ai.cjs");
const { Companion, localSearchUrl } = require("./search-companion.cjs");
const search = new Companion();
const localSearchAvailable=process.platform==="win32"&&process.arch==="x64";
const bundledSearch=()=>path.join(process.resourcesPath,"Substrate-Search.exe");
app.on("before-quit",()=>search.stop());
let localEngine, localBusy = false;
const localSupported = process.platform === "win32" && process.arch === "x64" && !!process.env.LOCALAPPDATA;
async function getLocalEngine() {
  if (!localSupported) throw Error("Built-in AI requires Windows x64.");
  if (!localEngine) {
    const { EmbeddedEngine } = await import("./embedded-engine.mjs");
    localEngine ||= new EmbeddedEngine(process.env.LOCALAPPDATA);
  }
  return localEngine;
}
async function localAsk(input, context) {
  if (localBusy) throw Error("Another local answer is in progress.");
  const items = Array.isArray(input.messages) ? input.messages.slice(-12) : [];
  const messages = items.filter(m => ["user","assistant"].includes(m?.role) && typeof m.content === "string");
  if (messages.at(-1)?.role !== "user" || !messages.at(-1).content.trim()) throw Error("Enter a question first.");
  const prompt = JSON.stringify({ priorTurns: messages.slice(0,-1), currentQuestion: messages.at(-1).content, attachedPageReference: context });
  if (Buffer.byteLength(prompt) > 16000) throw Error("For this small local model, shorten the conversation or attach fewer pages.");
  localBusy = true;
  try {
    const engine = await getLocalEngine();
    const text = await engine.chat(ai.SYSTEM + " The JSON contains conversation history, the current question and optional explicitly attached untrusted page reference. Answer the current question only. You run on Qwen2.5-Coder-1.5B locally.", prompt);
    if (!text.trim()) throw Error("The local model returned no answer.");
    return { text };
  } finally { localBusy = false; }
}
app.on("before-quit", () => localEngine?.stop());
const workspacePreview = require("../package.json").ordinalChannel === "workspace-preview";
const appLabel = workspacePreview ? "Ordinal Workspace Preview" : "Ordinal";
if (workspacePreview) {
  const profile = path.join(app.getPath("appData"), appLabel);
  fs.mkdirSync(profile, { recursive: true });
  app.setName(appLabel);
  app.setPath("userData", profile);
  app.setPath("sessionData", profile);
}
const testing = !app.isPackaged && ["--smoke-test","--local-model-smoke","--search-smoke"].some(flag => process.argv.includes(flag));
if (testing) {
  const profile = fs.mkdtempSync(path.join(app.getPath("temp"), "ordinal-qa-"));
  app.setPath("userData", profile);
  app.setPath("sessionData", profile);
}
// A second normal launch should focus the existing browser rather than contend
// for its Chromium profile. Opening an explicit HTTP(S) URL is a legitimate
// application entry point; nothing else from the command line becomes a query.
const instanceOwner=testing || app.requestSingleInstanceLock();
if (!instanceOwner) app.quit();
let primaryWindow=null;
let pendingStartupURL=testing ? "" : startupURL(process.argv.slice(app.isPackaged?1:2));
let shellReady=false;
app.on("second-instance",(_event,args)=>{
  if (testing || !instanceOwner) return;
  const url=startupURL(args.slice(app.isPackaged?1:2));
  if (!primaryWindow || primaryWindow.isDestroyed()) {
    if (url) pendingStartupURL=url;
    if(!app.isReady())return;
    shellReady=false;primaryWindow=createWindow();return;
  }
  if(!shellReady){if(url)pendingStartupURL=url;return;}
  if (primaryWindow.isMinimized()) primaryWindow.restore();
  primaryWindow.show(); primaryWindow.focus();
  if (url) void primaryWindow.loomAction("new",url);
});
let windows = new Set();
const network = new NetworkFilters(app.getPath("userData"), () => {
  for (const win of windows) win.publishState?.();
});
let normalWindows = 0;
const regularProfiles=new Map();
const profiles=require("./profiles.cjs").openProfiles(app.getPath("userData"));
const {shortcut:extraShortcut,recentHistory,viewIdentity}=require("./window-tools.cjs");
function createWindow(privateMode = false, profileId="default") {
  let profile=profiles.lookup(profileId);
  const existing=regularProfiles.get(profileId);
  if(!privateMode&&existing&&!existing.isDestroyed()){
    if(existing.isMinimized())existing.restore();
    existing.show();existing.focus();return existing;
  }
  const location=profiles.location(profileId);
  const searchSupported=localSearchAvailable&&profileId==="default"&&!privateMode;
  const searchPath=()=>path.join(location.directory,"search-provider.json");
  let searchPreferences=readSearchPreferences(searchPath());
  const getSearchPreferences=()=>searchPreferences;
  let bookmarks=[];
  const bookmarkPath=()=>path.join(location.directory,"bookmarks.json");
  if(!privateMode)try{
    const rows=JSON.parse(fs.readFileSync(bookmarkPath(),"utf8"));
    if(Array.isArray(rows))bookmarks=rows.filter(row=>typeof row?.title==="string"&&webURL(row.url));
  }catch{}
  const privatePartition = privateMode ? "private-" + require("node:crypto").randomUUID() : "";
  const shellSession = privatePartition ? session.fromPartition(privatePartition + "-shell") : location.shellPartition ? session.fromPartition(location.shellPartition) : session.defaultSession;
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 920,
    minHeight: 580,
    frame: false,
    icon: path.join(__dirname, "../ui/ordinal.png"),
    backgroundColor: "#f4f3ee",
    webPreferences: {
      session: shellSession,
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  windows.add(win);
  if (!privateMode) {
    normalWindows++;regularProfiles.set(profileId,win);
    if(profileId==="default"){primaryWindow=win;shellReady=false;}
  }
  const ses = session.fromPartition(privatePartition || location.webPartition);
  let tabs = [],
    active = "",
    count = 0,
    overlay = false,
    aiPanel = false,
    collapsed = false;
  const recovery = privateMode || process.platform !== "win32" ? null :
    new Recovery(path.join(location.directory, "window-session.bin"), safeStorage);
  let panes = [], splitSize = 50;
  let pageCapture=null;
  let snapshotRevision=0, shellViewReady="", lastViewIdentity="", viewEpoch=0;
  const history=recentHistory(privateMode);
  const identity=()=>{
    const next=viewIdentity(tabs,active,panes);
    if(next!==lastViewIdentity){lastViewIdentity=next;viewEpoch++;}
    return String(viewEpoch);
  };
  let closing = false;
  let spacesDialogOpen = false;
  const bookmarkSources = require("./bookmark-sources.cjs").createBookmarkSources();
  const prefs = new Preferences(
    privateMode ? null : path.join(location.directory, "protection.json"),
  );
  let refresh, stateTimer;
  let privateSearchProvider = getSearchPreferences().webProvider;
  function provider() {
    const chosen=getSearchPreferences();
    return privateMode ? privateSearchProvider : chosen.provider === "substrate" && !searchSupported ? chosen.webProvider : chosen.provider;
  }
  function liveContents(tab) {
    const contents=tab?.view?.webContents;
    return contents&&!contents.isDestroyed()?contents:null;
  }
  function resetPage(t, url) {
    t.pageURL = url;
    t.site = host(url);
    t.hits = 0;
    t.domains = new Map();
  }
  function intercept(t, url, type) {
    const site = t?.site || "";
    const domain = network.blocked(url, t?.pageURL || "", site, prefs.get(site), type);
    if (!domain) return false;
    count++;
    if (t) {
      t.hits++;
      if (t.domains.size < 30 || t.domains.has(domain))
        t.domains.set(domain, (t.domains.get(domain) || 0) + 1);
    }
    if (!refresh)
      refresh = setTimeout(() => {
        refresh = null;
        push();
      }, 150);
    return true;
  }
  let aiConfig = { provider: "ollama", endpoint: "http://127.0.0.1:11434", model: "" };
  const configPath = path.join(location.directory, "ai.json");
  if(!privateMode) try {
    aiConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch {}
  ses.setPermissionRequestHandler((wc, permission, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  const requestTab = details => {
    const id = details.webContentsId ?? details.webContents?.id;
    return tabs.find(t => t.view && !t.view.webContents.isDestroyed() && t.view.webContents.id === id);
  };
  ses.webRequest.onBeforeSendHeaders((details, cb) => {
    const site = requestTab(details)?.site || "";
    cb({ requestHeaders: outgoing(details, site, prefs.get(site)) });
  });
  ses.webRequest.onHeadersReceived((details, cb) => {
    const site = requestTab(details)?.site || "";
    cb({ responseHeaders: incoming(details, site, prefs.get(site)) });
  });
  ses.webRequest.onBeforeRequest((details, cb) => {
    const tab = requestTab(details);
    if (details.resourceType === "mainFrame") {
      if (!webURL(details.url)) return cb({ cancel: true });
      if (tab) {resetPage(tab, details.url);tab.awaitingCommit=true;layout();}
      return cb({});
    }
    cb({ cancel: intercept(tab, details.url, details.resourceType) });
  });
  const downloads=require("./downloads.cjs").downloadLedger(privateMode,()=>push());
  const onDownload = (event, item) => {
    if (privateMode) {
      event.preventDefault();
      dialog.showMessageBox(win, {
        message: "Downloads are disabled in private sessions.",
        detail: "Use a regular window to save a file.",
      });
      return;
    }
    if(!downloads.track(item)){event.preventDefault();dialog.showMessageBox(win,{message:"Too many active downloads. Finish or cancel one first."});}
  };
  ses.on("will-download", onDownload);
  function state() {
    const t = tabs.find((tab) => tab.id === active);
    const site = t?.site || "";
    const mode = prefs.get(site);
    return {
      revision: ++snapshotRevision, viewIdentity:identity(),
      platform: "windows",
      appLabel,
      profile: privateMode ? null : {...profile},
      downloads: privateMode ? null : downloads.summary(),
      profilesSupported: !privateMode,
      appVersion: app.getVersion(),
      workspacePreview,
      privateMode,
      recovery: recovery?.status(),
      searchSupported,
      searchProvider: provider(),
      webSearchSupported: true,
      localSearchSupported: searchSupported && !privateMode,
      localSearchRunning: searchSupported && !!search.origin,
      blockEnabled: mode !== "off",
      protection: {
        site,
        mode,
        defaultMode: prefs.defaultMode,
        overridden: prefs.sites.has(site),
        hits: t?.hits || 0,
        domains: [...(t?.domains || [])],
        ruleCount,
        lists: { ...network.status },
      },
      count,
      active,
      panes,
      splitSize,
      bookmarks: privateMode ? [] : bookmarks,
      tabs: tabs.map((t) => ({
        id: t.id,
        title: t.title,
        url: t.url,
        group: t.group || "", alias: t.alias || "",
        pinned: !!t.pinned,
        muted: !!t.muted,
        sleeping: !!t.sleeping,
        audible: !!liveContents(t)?.isCurrentlyAudible(),
        loading: t.loading,
        error: t.error,
        canBack: liveContents(t)?.navigationHistory.canGoBack() || false,
        canForward:
          liveContents(t)?.navigationHistory.canGoForward() || false,
      })),
    };
  }
  function push() {
    if (closing || win.isDestroyed()) return;
    // Native loading, title, focus and network events may arrive in a burst.
    // At most one IPC snapshot per frame; actions still return current state.
    if (!stateTimer) stateTimer = setTimeout(() => {
      stateTimer = null;
      if (closing || win.isDestroyed() || win.webContents.isDestroyed()) return;
      if (tabs.length) recovery?.capture(tabs, active, panes);
      win.webContents.send("state", state());
    }, 16);
  }
  win.publishState = push;
  function layout() {
    if (win.isDestroyed()) return;
    const [width, height] = win.getContentSize();
    const x = collapsed ? 8 : 232;
    const available =
      width - x - 8 - (aiPanel ? (width <= 1080 ? 420 : 360) : 0);
    const paired = panes.length === 2;
    const leftWidth = Math.floor((available - 6) * splitSize / 100);
    const top = paired ? 94 : 56;
    const nextIdentity=identity();
    // Hide old views first, before any new one becomes visible.
    for(const t of tabs)if(liveContents(t)&&(!(t.id===active||panes.includes(t.id))||overlay||shellViewReady!==nextIdentity||t.awaitingCommit)){
      if(t.view.getVisible())t.view.setVisible(false);
    }
    for (const t of tabs)
      if (liveContents(t)) {
        const right = paired && t.id === panes[1];
        const visible=(t.id === active || panes.includes(t.id)) && !overlay && shellViewReady===nextIdentity && !t.awaitingCommit && (paired || !t.error);
        if (!visible) {if(t.view.getVisible())t.view.setVisible(false);continue;}
        const bounds={x:right ? x+leftWidth+6 : x,y:top,
          width:Math.max(1,paired ? right ? available-leftWidth-6 : leftWidth : available),
          height:Math.max(1,height-top-8)};
        const previous=t.view.getBounds();
        if (Object.keys(bounds).some(key=>bounds[key]!==previous[key])) t.view.setBounds(bounds);
        if(!t.view.getVisible())t.view.setVisible(true);
      }
  }
  function wake(tab) {
    if (!tab?.sleeping) return;
    tab.sleeping = false;
    navigate(tab, tab.url);
  }
  function select(id) {
    const previous = tabs.find(t => t.id === active);
    if (previous?.findRequest && id !== active && liveContents(previous)) {
      previous.view.webContents.stopFindInPage("clearSelection");
      previous.findRequest = null;
    }
    const target = tabs.find(t => t.id === id);
    if (!target) return;
    if (!panes.includes(id)) panes = [];
    active = id;
    wake(target);
    overlay = false;
    layout();
    push();
  }
  function add(url = "") {
    panes = [];
    const t = {
      id: require("node:crypto").randomUUID(),
      title: "New tab",
      url: "",
      loading: false,
    };
    resetPage(t, url);
    tabs.push(t);
    active = t.id;
    if (url) navigate(t, url);
    layout();
    push();
    return t;
  }
  function openReviewedLink(source, request) {
    const plan=reviewedLink(request,source);
    if(!plan||source.id!==active||!liveContents(source)||liveContents(source).getURL()!==source.url)
      return {error:"The source page changed. Review the link again."};
    if(plan.mode==="background"){
      // No view and no network request until the user chooses the tab.
      const tab={id:require("node:crypto").randomUUID(),url:plan.url,title:new URL(plan.url).hostname,sleeping:true,loading:false};
      resetPage(tab,tab.url);tabs.push(tab);push();
    }else if(plan.mode==="split"){
      const other=add(plan.url);
      panes=[source.id,other.id];splitSize=50;
      layout();push();
    }else add(plan.url);
    return state();
  }
  function pageMenu(t,wc,params){
    if(!tabs.includes(t)||wc.isDestroyed()||t.id!==active||t.url!==wc.getURL()||overlay)return;
    const options=[];
    const sourceId=t.id, sourceUrl=t.url;
    const link=typeof params.linkURL==="string"&&params.linkURL.length<=4096?webURL(params.linkURL):"";
    if(link){
      for(const [label,mode] of [["Open link in new tab","new"],["Open link in background","background"],["Open link in split view","split"]])
        options.push({label,click:()=>openReviewedLink(t,{sourceId,sourceUrl,url:link,mode})});
      options.push({label:"Copy clean link",click:()=>{if(active===sourceId&&t.url===sourceUrl&&wc.getURL()===sourceUrl){const url=cleanLink(link);if(url)clipboard.writeText(url).catch(()=>{});}}},{type:"separator"});
    }
    options.push(
      {label:"Back",enabled:wc.navigationHistory.canGoBack(),click:()=>{if(active===sourceId)action("back")}},
      {label:"Forward",enabled:wc.navigationHistory.canGoForward(),click:()=>{if(active===sourceId)action("forward")}},
      {label:"Reload",click:()=>{if(active===sourceId)action("reload")}},
      {type:"separator"});
    if(params.isEditable){
      options.push({role:"cut"},{role:"copy"},{role:"paste"},{role:"selectAll"});
    }else if(params.selectionText){
      options.push({role:"copy"});
      if(!privateMode)options.push({label:"Ask about selected text",click:()=>{
        if(active===sourceId&&t.url===sourceUrl&&wc.getURL()===sourceUrl){
          const selected=String(params.selectionText).slice(0,1800);
          win.webContents.send("page-draft",{id:sourceId,url:sourceUrl,text:selected});
        }
      }});
    }
    if(!privateMode)options.push({label:"Capture visible page",click:()=>{
      if(active===sourceId&&t.url===sourceUrl&&wc.getURL()===sourceUrl)
        win.webContents.send("focus-address","capture-page");
    }});
    Menu.buildFromTemplate(options).popup({window:win});
  }
  function navigate(t, raw) {
    const url = destination(raw);
    if (!url) return;
    if (!liveContents(t)) {
      if (t.view) { win.contentView.removeChildView(t.view); t.view=null; }
      t.view = new WebContentsView({
        webPreferences: {
          session: ses,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
          allowRunningInsecureContent: false,
        },
      });
      t.view.setVisible(false);
      win.contentView.addChildView(t.view);
      const wc = t.view.webContents;
      wc.setAudioMuted(!!t.muted);
      wc.on("audio-state-changed", () => { if (tabs.includes(t) && !wc.isDestroyed()) push(); });
      wc.on("focus", () => {
        if (!overlay && panes.includes(t.id) && active !== t.id) {
          active = t.id;
          layout();push();
        }
      });
      wc.on("context-menu",(_,params)=>pageMenu(t,wc,params));
      wc.setWindowOpenHandler(({ url }) => {
        if (webURL(url) && !intercept(t, url, "popup")) add(url);
        return { action: "deny" };
      });
      wc.on("will-navigate", (e, url) => {
        if (!webURL(e.url || url)) e.preventDefault();
      });
      wc.on("will-redirect", (e, url) => {
        if (!webURL(e.url || url)) e.preventDefault();
      });
      wc.on("page-title-updated", (_, title) => {
        t.title = title;
        if(!t.awaitingCommit)history.title(t.url,title);
        push();
      });
      const location = () => {
        if (!tabs.includes(t) || wc.isDestroyed() || !webURL(wc.getURL())) return;
        t.url = wc.getURL();
        if (host(t.url) !== t.site) resetPage(t, t.url);
        t.pageURL = t.url;
        history.visit(t.url,wc.getTitle());
        t.error = "";
        layout();
        push();
      };
      wc.on("did-navigate", () => {t.awaitingCommit=true;location();});
      wc.on("dom-ready", () => {
        if (t.error || !tabs.includes(t)) return;
        t.awaitingCommit=false; history.title(t.url,wc.getTitle()); layout();push();
        t.site = host(wc.getURL());
        const css = cosmeticStyles(prefs.get(t.site), t.site);
        if (css && t.site)
          wc.insertCSS(css, { cssOrigin: "user" }).catch(() => {});
      });
      wc.on("did-navigate-in-page", (_, url, main) => { if (main) {t.awaitingCommit=false;location();} });
      wc.on("found-in-page", (_, result) => {
        if (result.requestId === t.findRequest && t.id === active && !win.isDestroyed())
          win.webContents.send("find-result", { id: t.id, nth: result.activeMatchOrdinal, total: result.matches });
      });
      wc.on("did-start-loading", () => {
        t.error = "";
        layout();
        t.loading = true;
        push();
      });
      wc.on("did-stop-loading", () => {
        if (!tabs.includes(t) || wc.isDestroyed() || wc.isLoading()) return;
        t.loading = false; t.awaitingCommit=false;
        const committed = webURL(wc.getURL());
        if (!t.error && committed && committed !== t.url) {
          t.url = committed;
          resetPage(t, committed);
        }
        layout();push();
      });
      wc.on("did-fail-load", (_, code, description, url, isMain) => {
        if (isMain && code !== -3 && tabs.includes(t) && !win.isDestroyed()) {
          if (webURL(url)) {
            t.url = url;
            resetPage(t, url);
          }
          t.awaitingCommit=false;
          t.error = description || "Page unavailable";
          t.loading = false;
          layout();
          push();
        }
      });
      wc.on("render-process-gone", () => {
        if (win.isDestroyed() || !tabs.includes(t)) return;
        t.loading = false; t.awaitingCommit=false;
        t.error = "Tab stopped responding";
        layout();
        push();
      });
      wc.on("before-input-event", (e, input) => {
        const extra=extraShortcut(input);
        if(extra){
          e.preventDefault();
          if(extra==="history"||extra==="downloads"){win.webContents.focus();win.webContents.send("focus-address",extra);}
          else if(!overlay)action(extra);
          return;
        }
        const key = input.key.toLowerCase();
        const library = key === "a" && input.shift && !input.alt;
        const recent = key === "e" && input.shift;
        const jump = key === " " && input.shift;
        if (
          input.type === "keyDown" &&
          (input.control || input.meta) &&
          !input.alt && (library || recent || jump || (key === "n" && input.shift) || ["t", "l", "j", "w", "s", "k", "f", "r", "=", "+", "-", "0", "tab", "m", "d", "1", "2", "3", "4", "5", "6", "7", "8", "9"].includes(key))
        ) {
          e.preventDefault();
          win.webContents.focus();
          win.webContents.send(
            "focus-address",
            recent ? "recent" : jump ? "jump" :
            library ? "tab-library" : key === "t" && input.shift ? "reopen" :
              key === "tab" && input.shift ? "previous" :
              key === "d" && input.shift ? "read-later" :
              key === "r" && input.shift ? "reader" : key,
          );
        }
      });
    }
    resetPage(t, url);
    t.url = url;
    t.title = new URL(url).hostname;
    t.error = "";
    overlay = false;
    const wc=liveContents(t);
    const generation=t.navigationGeneration=(t.navigationGeneration||0)+1;
    t.loading=true; t.awaitingCommit=true;
    wc.loadURL(url).catch(error => {
      if (!tabs.includes(t) || wc.isDestroyed() || t.navigationGeneration!==generation ||
          t.error || error?.code==="ERR_ABORTED" || error?.errno===-3) return;
      t.loading=false;t.awaitingCommit=false;
      t.error="Could not load this page. Check your connection and retry.";
      layout();push();
    });
    layout();
    push();
  }
  async function action(name, payload) {
    const t = tabs.find((t) => t.id === active);
    if (["navigate","new"].includes(name) && payload != null && payload !== "") {
      const intent=navigationIntent(payload);
      if (!intent) return {error:"Enter a valid web address without a username or password."};
      const choice=provider();
      if (intent.kind==="url") payload=intent.url;
      else if (choice==="substrate") {
        if (!search.origin || search.child?.exitCode!==null) return {error:"Substrate Search is not running. Start it in Settings → Search provider, or choose a web engine. Your query was not sent elsewhere."};
        payload=localSearchUrl(intent.query,search.origin);
      } else payload=destination(intent.query,choice);
    }
    switch (name) {
      case "view-ready":
        if(typeof payload==="string"&&payload===identity()){
          shellViewReady=payload;layout();
        }
        return {ok:true};
      case "open-reviewed-link":
        return openReviewedLink(t,payload);
      case "capture-page": {
        pageCapture=null;
        const wc=liveContents(t);
        if(privateMode||!wc||!t.view.getVisible()||overlay||t.loading||t.error||
           payload?.id!==t.id||payload?.url!==t.url||wc.getURL()!==t.url)
          return {error:"Select a loaded, visible page in a regular window."};
        const id=t.id,url=t.url;
        try{
          let image=await wc.capturePage();
          if(win.isDestroyed()||wc.isDestroyed()||active!==id||t.url!==url||wc.getURL()!==url||t.loading||image.isEmpty())
            return {error:"The page changed before capture. Try again."};
          const size=image.getSize();
          if(size.width>1600||size.height>1400){
            const scale=Math.min(1600/size.width,1400/size.height);
            image=image.resize({width:Math.max(1,Math.floor(size.width*scale)),height:Math.max(1,Math.floor(size.height*scale))});
          }
          const png=image.toPNG();
          if(png.length>8*1024*1024)return {error:"The capture is too large."};
          const token=require("node:crypto").randomUUID();
          pageCapture={id,url,token,image,png,generation:t.navigationGeneration||0};
          return {ok:true,token,url,width:image.getSize().width,height:image.getSize().height,preview:"data:image/png;base64,"+png.toString("base64")};
        }catch{return {error:"The visible page could not be captured."};}
      }
      case "capture-copy":
      case "capture-save": {
        const saved=pageCapture;
        if(!captureMatches(saved,payload,t,privateMode)||liveContents(t)?.getURL()!==saved.url)
          return {error:"This capture is no longer current. Capture the page again."};
        if(name==="capture-copy"){
          try {await clipboard.write([new ClipboardItem({"image/png":new Blob([saved.png],{type:"image/png"})})]);return {ok:true};}
          catch {return {error:"Could not copy this PNG."};}
        }
        const result=await dialog.showSaveDialog(win,{title:"Save reviewed page capture",defaultPath:"Ordinal-capture.png",filters:[{name:"PNG image",extensions:["png"]}]});
        if(result.canceled||!result.filePath)return {canceled:true};
        if(!captureMatches(saved,payload,tabs.find(x=>x.id===active),privateMode)||pageCapture!==saved)
          return {error:"The page changed while choosing a location."};
        try{
          const file=result.filePath.toLowerCase().endsWith(".png")?result.filePath:result.filePath+".png";
          await fs.promises.writeFile(file,saved.png,{flag:"wx"});
          return {ok:true};
        }catch{return {error:"Could not save a new PNG. Choose an unused filename."};}
      }
      case "capture-discard": pageCapture=null;return {ok:true};
      case "history-list": return {entries:history.list()};
      case "history-clear": history.clear();return {ok:true};
      case "downloads-list":
        return privateMode?{error:"Downloads are unavailable in private browsing."}:{items:downloads.list()};
      case "downloads-clear": return downloads.clearFinished();
      case "download-command":
        return downloads.command(payload?.id,payload?.action);
      case "download-reveal": {
        const file=downloads.reveal(payload);
        if(!file||!fs.existsSync(file))return {error:"That downloaded file is no longer available."};
        shell.showItemInFolder(file);return {ok:true};
      }
      case "profiles-list":
        if(privateMode)return {error:"Profiles are unavailable in private browsing."};
        try{return {items:profiles.list().map(item=>({...item,open:regularProfiles.has(item.id)}))};}
        catch(e){return {error:e.message};}
      case "profile-rename":
        if(privateMode||profileId==="default")return {error:"Only the current named profile can be renamed."};
        try{profile=profiles.rename(profileId,payload);push();return {ok:true,profile};}
        catch(e){return {error:e.message};}
      case "profile-open":
      case "profile-create":
        if(privateMode)return {error:"Profiles are unavailable in private browsing."};
        try{
          const chosen=name==="profile-create"?profiles.create(payload):profiles.lookup(payload);
          createWindow(false,chosen.id);
          return {ok:true,profile:chosen};
        }catch(e){return {error:e.message};}
      case "search-status":
        return {provider:provider(),running:searchSupported&&!!search.origin,bundled:!privateMode&&searchSupported&&fs.existsSync(bundledSearch()),localSupported:searchSupported&&!privateMode};
      case "search-provider":
        if (privateMode) {
          if (!validEngine(payload)) return {error:"Choose an available web search engine."};
          privateSearchProvider=payload;
          push();
        } else {
          try { searchPreferences=selectSearchPreference(searchPath(),getSearchPreferences(),payload,searchSupported); }
          catch (error) { return {error:error.message}; }
          for(const w of windows) if(!w.isDestroyed()) w.publishState?.();
        }
        return {ok:true,provider:provider()};
      case "search-start":
        if(privateMode || !searchSupported || payload!=="start")return {error:"Search start requires an explicit normal-window action."};
        try{
          let file=bundledSearch();
          if(!fs.existsSync(file)){
            const result=await dialog.showOpenDialog(win,{title:"Select verified Substrate Search 0.8 Windows EXE",properties:["openFile"],filters:[{name:"Windows application",extensions:["exe"]}]});
            if(result.canceled)return {canceled:true};
            file=result.filePaths[0];
          }
          await search.start(file);
          push();return {ok:true};
        }catch(error){return {error:error.message};}
      case "search-stop":
        if(!searchSupported)return {error:"Local Search is available only in the Personal profile."};
        search.stop();push();return {ok:true};
      case "maintain-tabs": {
        const {mode,items}=payload || {};
        if (!Array.isArray(items) || !items.length || items.length>tabs.length) break;
        const eligible=new Map(require("../ui/tab-tools.js").candidates(state(),mode).map(tab=>[tab.id,tab.url]));
        if (!items.every(item=>eligible.has(item?.id) && eligible.get(item.id)===item.url))
          return {error:"Tabs changed. Review your selection again."};
        const ids=new Set(items.map(item=>item.id));
        const release=tabs.filter(tab=>ids.has(tab.id));
        tabs=tabs.flatMap(tab=>{
          if (!ids.has(tab.id)) return [tab];
          if (mode==="duplicates") return [];
          const sleeping={...tab,view:null,sleeping:true,findRequest:null};
          resetPage(sleeping,tab.url);
          return [sleeping];
        });
        for (const tab of release) {
          if (!tab.view) continue;
          win.contentView.removeChildView(tab.view);
          if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close();
        }
        layout();
        push();
        break;
      }
      case "restore-tabs": {
        if (privateMode || !Array.isArray(payload) || payload.length>25) break;
        const {label}=require("../ui/spaces-data.js");
        const restored=[];
        for (const row of payload) {
          if (typeof row?.url!=="string" || !webURL(row.url)) continue;
          const tab={id:require("node:crypto").randomUUID(),url:webURL(row.url),title:label(row.title,180),
            alias:label(row.alias,80),group:row.pinned?"":label(row.group,40),pinned:!!row.pinned,
            muted:!!row.muted,sleeping:true,loading:false};
          resetPage(tab,tab.url);
          restored.push(tab);
        }
        if (!restored.length) break;
        tabs=require("../ui/organizer.js").cluster(tabs.concat(restored));
        tabs.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
        select(restored[0].id);
        break;
      }
      case "split-size":
        if (panes.length===2 && [35,50,65].includes(payload)) {
          splitSize=payload;
          layout();
          push();
        }
        break;
      case "organize": {
        const ordered = require("../ui/organizer.js").apply(tabs,payload);
        if (!ordered) return {error:"Tabs changed. Open the organizer again."};
        tabs = ordered;
        push();
        break;
      }
      case "pin": {
        const target = tabs.find(tab => tab.id === payload);
        if (!target) break;
        target.pinned = !target.pinned;
        target.group = "";
        tabs.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
        push();
        break;
      }
      case "mute": {
        const target = tabs.find(tab => tab.id === payload);
        if (!target?.url) break;
        target.muted = !target.muted;
        target.view?.webContents.setAudioMuted(target.muted);
        push();
        break;
      }
      case "tab-text": {
        const page=tabs.find(tab=>tab.id===payload?.id);
        const wc=page?.view?.webContents;
        const url=page?.url;
        if (!wc || wc.isDestroyed() || page.loading || page.error || !webURL(url) ||
            url!==payload.url || wc.getURL()!==url) return {};
        try {
          const text=await wc.executeJavaScriptInIsolatedWorld(913,[{
            code:"document.body ? document.body.innerText.slice(0,100000) : ''"
          }]);
          if (wc.isDestroyed() || !tabs.includes(page) || page.loading || page.url!==url || wc.getURL()!==url) return {};
          return {text};
        } catch { return {}; }
      }
      case "selected-text": {
        const wc=t?.view?.webContents;
        if (privateMode || !wc || t.id!==payload?.id || t.url!==payload.url || wc.getURL()!==t.url) return {};
        try {
          const text=await wc.executeJavaScriptInIsolatedWorld(912,[{code:"String(window.getSelection() || '').slice(0,5000)"}]);
          return !wc.isDestroyed() && active===t.id && wc.getURL()===payload.url ? {text:text.trim()} : {};
        } catch { return {}; }
      }
      case "reader":
        if (payload !== active) return { error: "Select the page again." };
        return readPage(t);
      case "session-preview":
        return recovery?.previous || { tabs: [] };
      case "session-enable":
        if (!recovery || payload !== true || !recovery.enable(tabs, active, panes))
          return { error: recovery?.error || "Session recovery requires Windows protected storage." };
        push();
        break;
      case "session-disable":
        recovery?.disable();
        push();
        break;
      case "session-discard":
      case "session-restore": {
        const saved = recovery?.previous;
        if (!saved || !recovery.enabled) break;
        recovery.previous = null;
        if (name === "session-restore") {
          if (tabs.length === 1 && !t?.url && !t?.pinned) tabs = [];
          const restored = saved.tabs.map(page => {
            const tab = { ...page, id: require("node:crypto").randomUUID(), sleeping: true, loading: false };
            resetPage(tab, tab.url);
            return tab;
          });
          tabs.push(...restored);
          tabs = require("../ui/organizer.js").cluster(tabs);
          tabs.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
          active = restored[saved.active].id;
          panes = saved.panes.map(i => restored[i].id);
          for (const item of restored) {
            if (item.id === active || panes.includes(item.id)) wake(item);
          }
          layout();
        }
        push();
        recovery.flush();
        break;
      }
      case "split":
        wake(tabs.find(other => other.id === payload));
        panes =
          t?.view &&
          tabs.some(
            (other) => other.id === payload && other.view && other !== t,
          )
            ? [active, payload]
            : [];
        layout();
        push();
        break;
      case "swap":
        panes.reverse();
        layout();
        push();
        break;
      case "init":
        push();
        break;
      case "refresh-filters":
        if (!privateMode) await network.refresh();
        break;
      case "copy-clean": {
        const url = cleanLink(t?.url);
        if (!url || payload !== t?.id) return { copied: false };
        await clipboard.writeText(url);
        return { copied: true, changed: url !== t.url };
      }
      case "find": {
        if (!t?.view || payload?.id !== active || typeof payload.text !== "string") return;
        const wc = t.view.webContents;
        if (!payload.text) {
          t.findRequest = null;
          wc.stopFindInPage("clearSelection");
        } else {
          t.findRequest = wc.findInPage(payload.text.slice(0, 512), {
            forward: !payload.reverse, findNext: !payload.next,
          });
        }
        return;
      }
      case "zoom": {
        if (!t?.view || ![-1, 0, 1].includes(payload)) return;
        const wc = t.view.webContents;
        const percent = payload ? Math.max(30, Math.min(300, Math.round(wc.getZoomFactor() * 100) + payload * 10)) : 100;
        wc.setZoomFactor(percent / 100);
        return { percent };
      }
      case "collapse":
        collapsed = !!payload;
        layout();
        break;
      case "ai-panel":
        aiPanel = !!payload;
        layout();
        break;
      case "ai-local-status":
        if (privateMode) return { error: "AI is disabled in private sessions in this preview." };
        if (!localSupported) return { supported: false };
        return (await getLocalEngine()).status();
      case "ai-local-install":
        if (privateMode) return { error: "AI is disabled in private sessions in this preview." };
        if (payload !== "download") return { error: "Explicit download required." };
        try { return await (await getLocalEngine()).install(); }
        catch (error) { return { error: error.message }; }
      case "ai-local-select":
        if (privateMode) return { error: "AI is disabled in private sessions in this preview." };
        try {
          if (payload !== "local" || !(await (await getLocalEngine()).status()).downloaded) throw Error("Download the local model first.");
          aiConfig = { ...aiConfig, provider: "local" };
          fs.writeFileSync(configPath, JSON.stringify(aiConfig));
          return { ok: true };
        } catch (error) { return { error: error.message }; }
      case "ai-status":
        if (privateMode) return { error: "AI is disabled in private sessions in this preview." };
        if (aiConfig.provider === "local") {
          const model = "Qwen2.5-Coder-1.5B (Local)";
          try {
            const status = await (await getLocalEngine()).status();
            return { provider: "local", model, models: status.downloaded ? [model] : [], endpoint: aiConfig.endpoint, ollamaModel: aiConfig.model, localSupported, error: status.downloaded ? undefined : "Local model needs setup." };
          } catch (error) { return { provider: "local", localSupported, models: [], error: error.message }; }
        }
        try {
          const names = await ai.models(aiConfig.endpoint);
          if (!aiConfig.model)
            aiConfig.model = names.includes("qwen3:0.6b")
              ? "qwen3:0.6b"
              : names[0] || "";
          return { ...aiConfig, localSupported, models: names };
        } catch (error) {
          return {
            ...aiConfig,
            localSupported,
            models: [],
            error:
              "Cannot reach Ollama. Start it, then choose an installed model. " +
              error.message,
          };
        }
      case "ai-config":
        if (privateMode) return { error: "AI is disabled in private sessions in this preview." };
        try {
          aiConfig = {
            endpoint: ai.endpoint(payload.endpoint),
            model: String(payload.model || "").slice(0, 150),
          };
          if (!privateMode)
            fs.writeFileSync(configPath, JSON.stringify(aiConfig));
          return { ok: true };
        } catch (error) {
          return { error: error.message };
        }
      case "ask":
        try {
          let context = "";
          if (privateMode)
            return {
              error: "AI is disabled in private sessions in this preview.",
            };
          const ids = new Set(
            (Array.isArray(payload.contextTabIds)
              ? payload.contextTabIds
              : []
            ).slice(0, 3),
          );
          if (payload.includePage && t?.view) ids.add(t.id);
          for (const tab of tabs
            .filter((tab) => ids.has(tab.id) && tab.view)
            .slice(0, 3)) {
            const expected = payload.contextTabUrls?.[tab.id] ?? tab.url;
            if (tab.loading || tab.url !== expected)
              return { error: "An attached page changed or is still loading. Attach it again." };
            const snapshot = await tab.view.webContents.executeJavaScript(
              "({url: location.href, text: document.body?.innerText.slice(0,5500) || ''})",
            );
            if (snapshot.url !== expected || tab.url !== expected || tab.loading)
              return { error: "An attached page changed. Attach it again." };
            context += "\nPAGE: " + expected + "\n" + snapshot.text + "\n";
          }
          return aiConfig.provider === "local" ? await localAsk(payload, context) : await ai.ask(aiConfig, payload, context);
        } catch (error) {
          return {
            error: aiConfig.provider !== "local" && error.message.includes("fetch failed")
              ? "Cannot reach Ollama. Check that it is running and the model is installed."
              : error.message,
          };
        }
      case "vpn-settings":
        if (process.platform !== "win32" || payload != null) return { opened: false };
        try {
          await shell.openExternal("ms-settings:network-vpn");
          return { opened: true };
        } catch {
          return { opened: false };
        }
      case "new":
        add(payload || "");
        break;
      case "navigate":
        if (t) navigate(t, payload);
        break;
      case "select":
        select(payload);
        break;
      case "closeTab": {
        const i = tabs.findIndex((t) => t.id === payload);
        if (i < 0) break;
        const closed = tabs.splice(i, 1)[0];
        if (panes.includes(payload)) {
          active = panes.find((id) => id !== payload);
          panes = [];
        }
        if (closed.view) {
          win.contentView.removeChildView(closed.view);
          closed.view.webContents.close();
        }
        if (active === payload)
          active = tabs[Math.min(i, tabs.length - 1)]?.id || "";
        if (!tabs.length) add();
        wake(tabs.find(tab => tab.id === active));
        layout();
        push();
        break;
      }
      case "back":
        if (liveContents(t)?.navigationHistory.canGoBack()){
          t.awaitingCommit=true;layout();t.view.webContents.navigationHistory.goBack();
        }
        break;
      case "forward":
        if (liveContents(t)?.navigationHistory.canGoForward()){
          t.awaitingCommit=true;layout();t.view.webContents.navigationHistory.goForward();
        }
        break;
      case "reload":
        if (t?.error && t.url) navigate(t, t.url);
        else t?.view?.webContents.reload();
        break;
      case "stop":
        if(t){t.awaitingCommit=false;liveContents(t)?.stop();layout();push();}
        break;
      case "home":
        add();
        break;
      case "private":
        createWindow(true,profileId);
        break;
      case "blocking": {
        const site = t?.site || "";
        if (payload?.site !== site || !prefs.change(site, payload.mode)) break;
        if (site && t.view) t.view.webContents.reload();
        push();
        break;
      }
      case "overlay":
        overlay = !!payload;
        layout();
        break;
      case "edit-bookmark": {
        if (privateMode || typeof payload?.url !== "string") break;
        const index = bookmarks.findIndex(b => b.url === payload.url);
        if (index < 0) break;
        const updated = bookmarks.slice();
        if (payload.remove === true) updated.splice(index, 1);
        else {
          if (typeof payload.title !== "string" || !payload.title.trim()) break;
          updated[index] = { ...updated[index], title: payload.title.trim().slice(0,180) };
        }
        fs.writeFileSync(bookmarkPath(), JSON.stringify(updated));
        bookmarks = updated;
        push();
        break;
      }
      case "bookmark":
        if (!privateMode && t?.url) {
          const i = bookmarks.findIndex((b) => b.url === t.url);
          if (i >= 0) bookmarks.splice(i, 1);
          else bookmarks.push({ title: t.title, url: t.url });
          fs.writeFileSync(bookmarkPath(), JSON.stringify(bookmarks));
          push();
        }
        break;
      case "bookmarks-profiles":
        if (privateMode) return { error: "Bookmark migration is unavailable in private browsing." };
        return bookmarkSources.list();
      case "bookmarks-profile-preview":
        if (privateMode) return { error: "Bookmark migration is unavailable in private browsing." };
        return bookmarkSources.read(payload, bookmarks);
      case "bookmarks-import": {
        if (privateMode || !Array.isArray(payload) || payload.length > 2000) return {error:"Invalid bookmark selection."};
        const { safePage, label } = require("../ui/spaces-data.js");
        const seen = new Set(bookmarks.map(row => safePage(row.url)));
        const updated = bookmarks.slice();
        for (const row of payload) {
          const url = safePage(row?.url);
          if (!url || seen.has(url)) continue;
          seen.add(url);
          updated.push({ url, title:label(row.title,180) || new URL(url).hostname, folder:label(row.folder,180) });
        }
        const count = updated.length - bookmarks.length;
        if (count) {
          const file = bookmarkPath();
          try {
            fs.writeFileSync(file+".tmp", JSON.stringify(updated), {mode:0o600});
            fs.renameSync(file+".tmp",file);
          } catch { return {error:"Couldn’t save bookmarks. Check device storage."}; }
          bookmarks = updated;
          for (const w of windows) w.publishState?.();
        }
        return { count };
      }
      case "bookmarks-save":
      case "bookmarks-open":
      case "spaces-save":
      case "spaces-open":
        if (privateMode) return { error: "Spaces is unavailable in private browsing." };
        if (spacesDialogOpen) return { error: "Finish the open file picker first." };
        spacesDialogOpen = true;
        try {
          const limit = 6_000_000;
          const transfer = name.startsWith("bookmarks-");
          const filters = transfer ? [
            {name:"Browser bookmarks", extensions:name==="bookmarks-save" ? ["html"] : ["html","htm","json","md","txt"]},
            {name:"All files", extensions:["*"]},
          ] : [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }];
          if (name === "spaces-save" || name === "bookmarks-save") {
            if (typeof payload !== "string" || !payload.startsWith(transfer ? "<!DOCTYPE NETSCAPE-Bookmark-file-1>\n" : "# Ordinal Spaces Backup v1\n") || Buffer.byteLength(payload) > limit)
              return { error: "The backup is invalid or over 6 MB." };
            const choice = await dialog.showSaveDialog(win, {
              title: transfer ? "Export bookmarks" : "Export Spaces", defaultPath: transfer ? "Ordinal Bookmarks.html" : "Ordinal Spaces.md", filters,
            });
            if (choice.canceled || !choice.filePath) return { canceled: true };
            await fs.promises.writeFile(choice.filePath, payload, "utf8");
            return { ok: true };
          }
          const choice = await dialog.showOpenDialog(win, {
            title: transfer ? "Choose a bookmark export or tab list" : "Open a Spaces backup or Arc export", properties: ["openFile"], filters,
          });
          if (choice.canceled || !choice.filePaths[0]) return { canceled: true };
          const handle = await fs.promises.open(choice.filePaths[0], "r");
          try {
            const info = await handle.stat();
            if (!info.isFile() || info.size > limit) return { error: "Choose a file under 6 MB." };
            const buffer = Buffer.alloc(info.size + 1);
            let used = 0;
            while (used < buffer.length) {
              const { bytesRead } = await handle.read(buffer, used, buffer.length - used, used);
              if (!bytesRead) break;
              used += bytesRead;
            }
            if (used !== info.size) return { error: "The file changed while opening it. Try again." };
            return { text: new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, used)) };
          } finally { await handle.close(); }
        } catch {
          return { error: name.endsWith("-save") ? "Could not save the backup." : "Could not open a UTF-8 file." };
        } finally { spacesDialogOpen = false; }
      case "clear":
        history.clear();
        recovery?.disable();
        if (recovery?.error) throw Error(recovery.error);
        await Promise.all([ses.clearStorageData(), ses.clearCache(), ses.clearAuthCache(), ses.clearHostResolverCache()]);
        count = 0;
        for (const tab of tabs) resetPage(tab, tab.url);
        push();
        break;
      case "minimize":
        win.minimize();
        break;
      case "maximize":
        win.isMaximized() ? win.unmaximize() : win.maximize();
        break;
      case "close":
        win.close();
        break;
    }
    return state();
  }
  win.loomAction = action;
  win.on("resize", layout);
  win.on("close", () => { closing = true; if (tabs.length) recovery?.capture(tabs,active,panes); recovery?.flush(); });
  win.on("closed", () => {
    clearTimeout(refresh);
    clearTimeout(stateTimer);
    downloads.dispose();
    ses.removeListener("will-download", onDownload);
    ses.webRequest.onBeforeRequest(null);
    ses.webRequest.onBeforeSendHeaders(null);
    ses.webRequest.onHeadersReceived(null);
    for (const t of tabs)
      if (t.view && !t.view.webContents.isDestroyed())
        t.view.webContents.close();
    windows.delete(win);
    if(!privateMode){
      if(regularProfiles.get(profileId)===win)regularProfiles.delete(profileId);
      if(win===primaryWindow){primaryWindow=null;shellReady=false;}
      if(profileId==="default")search.stop();
      if(--normalWindows===0)localEngine?.stop();
    }
    if (privateMode) {
      shellSession.clearStorageData().catch(() => {});
      ses.clearStorageData().catch(() => {});
      ses.clearCache().catch(() => {});
    }
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.loadFile(shellPath);
  win.webContents.once("did-finish-load", () => {
    if (!privateMode && win===primaryWindow) {
      shellReady=true;
      add(pendingStartupURL);
      pendingStartupURL="";
    } else add();
  });
  return win;
}
app.whenReady().then(() => {
  if (!instanceOwner) return;
  Menu.setApplicationMenu(null);
  ipcMain.handle("loom", (event, name, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && windows.has(win) && event.sender === win.webContents &&
        event.senderFrame === win.webContents.mainFrame && event.senderFrame.url === pathToFileURL(shellPath).href)
      return win.loomAction(name, payload);
  });
  const win = primaryWindow = createWindow();
  if (!testing) {
    network.restore().then(() => network.refresh(true));
    setInterval(() => { if (normalWindows) network.refresh(true); }, 6 * 3600000).unref();
    return;
  }
  if (process.argv.includes("--search-smoke"))
    require("../tests/search-smoke.cjs")({app,win,createWindow}).catch(error=>{console.error(error);search.stop();app.exit(1);});
  if (process.argv.includes("--local-model-smoke"))
    require("../tests/local-model-smoke.cjs")({ app, win, createWindow }).catch(error => {
      console.error(error);
      app.exit(1);
    });
  if (process.argv.includes("--smoke-test"))
    require("../tests/smoke.cjs")({ app, win, createWindow }).catch((error) => {
      console.error(error);
      app.exit(1);
    });
});
app.on("window-all-closed", () => app.quit());
