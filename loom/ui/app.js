const $ = (id) => document.getElementById(id);
let state = {
  tabs: [],
  bookmarks: [],
  active: "",
  blockEnabled: true,
  count: 0,
  privateMode: false,
};
let lastActive = "",
  toastTimer,
  returnTo;
const phone = matchMedia("(max-width:900px)");
const activeTab = () => state.tabs.find((t) => t.id === state.active);
const isAndroid = !!window.LoomAndroid;
const searchEngines = Object.freeze({
  duckduckgo:"DuckDuckGo", google:"Google", bing:"Bing", brave:"Brave Search",
  ecosia:"Ecosia", startpage:"Startpage", yahoo:"Yahoo", substrate:"Substrate Search",
});
function searchEngineName(provider=state.searchProvider) {
  return Object.hasOwn(searchEngines,provider) ? searchEngines[provider] : searchEngines.duckduckgo;
}
function searchPlaceholder(provider=state.searchProvider) { return "Search "+searchEngineName(provider)+" or enter an address"; }
function toast(text) {
  clearTimeout(toastTimer);
  $("toast").textContent = text;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), 3000);
}
async function call(action, payload) {
  if ((action === "new" || action === "navigate") && typeof payload === "string" && searchLocal(payload)) return;
  if (action === "clear") closedTabs.length = 0;
  if (window.loom) {
    let result;
    try { result = await window.loom.call(action, payload); }
    catch (err) {
      if (!["navigate","new"].includes(action)) throw err;
      result={error:"The browser couldn't open this address. Retry or create a new tab."};
    }
    // Session previews contain a list of pages, not the current window state.
    if (result?.tabs && typeof result.active === "string" && Array.isArray(result.bookmarks)) render(result);
    if (result?.error && action === "maintain-tabs") toast(result.error);
    if (result?.error && ["navigate","new"].includes(action)) {
      const body = modal("Couldn’t open this address");
      body.append(element("p", result.error));
    }
    return result;
  }
  if (isAndroid) {
    window.LoomAndroid.call(action, JSON.stringify(payload ?? null));
    return;
  }
  if (["navigate", "new"].includes(action) && payload) {
    const raw = payload.trim();
    const url = /^https?:\/\//i.test(raw)
      ? raw
      : /^[\w-]+(\.[\w-]+)+(?:[/:].*)?$/.test(raw)
        ? "https://" + raw
        : "https://duckduckgo.com/?q=" + encodeURIComponent(raw);
    window.open(url, "_blank", "noopener");
    return;
  }
  if (action === "new") {
    state.tabs.push({ id: Date.now().toString(), title: "New tab", url: "" });
    state.active = state.tabs.at(-1).id;
  }
  if (action === "select") state.active = payload;
  if (action === "organize") state.tabs = TabPlan.apply(state.tabs,payload) || state.tabs;
  if (action === "pin") {
    const target = state.tabs.find(tab => tab.id === payload);
    if (target) { target.pinned = !target.pinned; target.group=""; }
    state.tabs.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  }
  if (action === "closeTab") {
    state.tabs = state.tabs.filter((t) => t.id !== payload);
    if (state.active === payload) state.active = state.tabs.at(-1)?.id;
    if (!state.tabs.length) return call("new");
  }
  if (action === "blocking")
    return toast("Blocking requires the installed browser.");
  if (action === "private")
    return toast("Private windows require the installed browser.");
  if (action === "clear")
    return toast("No website data is stored in this preview.");
  render(state);
}
function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function button(label, handler, cls = "side-link", name) {
  const b = element("button", label, cls);
  if (name) b.prepend(icon(name));
  b.onclick = handler;
  return b;
}
function updateIcon(el, name) {
  if (el.dataset.icon === name) return;
  el.dataset.icon = name;
  el.replaceChildren(icon(name));
}
function renderSidebar(s,t,changed) {
  const seenGroups = new Set();
  const term=$("tab-filter-input").value.trim();
  const displayed=term?TabTools.filter(s.tabs,term):s.tabs;
  $("tab-filter-status").hidden=!term;
  $("tab-filter-status").textContent=displayed.length+" of "+s.tabs.length+" tabs";
  const counts=new Map();
  for (const tab of s.tabs) if (tab.group) counts.set(tab.group,(counts.get(tab.group)||0)+1);
  const focusedId = document.activeElement?.closest(".tab")?.dataset.tabId;
  $("tabs").replaceChildren();
  for (const tab of displayed) {
    if (!term && !renderSection(s,tab,seenGroups,counts,t?.group)) continue;
    const row = element(
      "div",
      null,
      "tab" + (tab.id === s.active ? " active" : ""),
    );
    if(!term)tabDrag(row,tab);
    row.setAttribute("role", "button");
    row.tabIndex = 0;
    row.title = [tab.alias,tab.title, tab.audible && "Playing audio", tab.pinned && "Pinned", tab.muted && "Muted", tab.sleeping && "Loads when selected"].filter(Boolean).join(" · ");
    row.classList.toggle("sleeping", !!tab.sleeping);
    row.setAttribute("aria-label", row.title || "New tab");
    row.oncontextmenu = e => { e.preventDefault(); tabActions(tab.id); };
    row.onauxclick = e => { if (e.button === 1 && e.target.closest("button") === null) call("closeTab", tab.id); };
    if (s.panes?.includes(tab.id)) row.classList.add("paired");
    row.setAttribute("aria-current", String(tab.id === s.active));
    const glyph = tab.loading
      ? icon("loader-circle")
      : tab.url || tab.pinned
        ? icon(tab.pinned ? "pin" : tab.sleeping ? "moon" : "globe")
        : element("img");
    if (tab.loading) glyph.classList.add("spin");
    else if (!tab.url && !tab.pinned) {
      glyph.src = "mark.svg";
      glyph.alt = "";
    }
    const close = button(
      "",
      (e) => {
        e.stopPropagation();
        call("closeTab", tab.id);
      },
      "",
      "x",
    );
    close.setAttribute("aria-label", "Close " + tab.title);
    const options = button("", (e) => {
      e.stopPropagation();
      tabActions(tab.id);
    }, "tab-options", "ellipsis");
    options.setAttribute("aria-haspopup", "dialog");
    options.setAttribute("aria-label", "Options for " + tab.title);
    row.append(
      glyph,
      element("span", tab.alias || tab.title || tab.url, "tab-title"),
      ...(tab.muted ? [icon("muted")] : tab.audible ? [icon("volume")] : []),
      close,
      options,
    );
    row.onclick = (event) => {
      if (event.altKey && !state.privateMode && Desk.ready(tab)) return peekTab(tab);
      drawer(false);
      call("select", tab.id);
    };
    row.onkeydown = (e) => {
      if (e.target === row && ["Enter", " "].includes(e.key)) {
        e.preventDefault();
        if (e.altKey && !state.privateMode && Desk.ready(tab)) peekTab(tab);
        else row.click();
      }
    };
    $("tabs").append(row);
  }
  if(term&&!displayed.length)$("tabs").append(element("p","No matching tabs.","tab-empty"));
  if (focusedId && !changed && $("modal-backdrop").hidden) Array.from($("tabs").querySelectorAll(".tab")).find(row=>row.dataset.tabId===focusedId)?.focus({preventScroll:true});
  if (changed)
    $("tabs").querySelector(".active")?.scrollIntoView({ block: "nearest" });
}
let lastSidebarKey="";
let lastRevision=0, pendingViewReady="";
function render(s) {
  // IPC replies and coalesced snapshots can arrive out of order.
  if(window.loom && typeof s.revision==="number"){
    if(s.revision<lastRevision)return;
    lastRevision=s.revision;
  }
  tabTrail.update(state,s);
  state = s;
  updateDesk(s);
  paintShortcuts(!!s.privateMode);
  if (typeof bookmarkRefresh === "function") bookmarkRefresh();
  document.title = (s.appLabel || "Ordinal")+(s.profile?.id&&s.profile.id!=="default"?" · "+s.profile.name:"");
  $("profile-switch").hidden=!s.profilesSupported||s.privateMode;
  $("profile-name-chip").textContent=s.profile?.name||"";
  $("profile-switch").title=s.profile?.name?"Switch browser profile: "+s.profile.name:"Browser profiles";
  $("downloads-toolbar").hidden=!window.loom||s.privateMode;
  $("download-count").hidden=!s.downloads?.active;
  $("download-count").textContent=s.downloads?.active||"";
  downloadRefresh?.();
  if (s.privateMode) document.body.dataset.art = "meadow";
  document.body.dataset.platform = s.platform || "preview";
  document.body.classList.toggle("private", s.privateMode);
  if (window.loom || isAndroid) {
    $("address").placeholder = searchPlaceholder(s.searchProvider);
    $("search").placeholder = searchMode === "ask" ? "Ask Ordinal" : searchPlaceholder(s.searchProvider);
  }
  const choice=$("search-provider-choice");
  if (choice && [...choice.options].some(o=>o.value===s.searchProvider)) {
    choice.value=s.searchProvider;
    const selected=$("search-provider-status");
    if (selected) selected.textContent=searchEngineName(s.searchProvider)+" selected.";
  }
  $("spaces").hidden = s.privateMode;
  $("restore-window").hidden = s.privateMode || !s.recovery?.count;
  $("tab-count").textContent = s.tabs.length;
  $("home-engine-name").textContent=searchEngineName(s.searchProvider);
  $("home-spaces").hidden=s.privateMode;
  $("home-history").hidden=!window.loom||s.privateMode;
  $("mobile-tabs").textContent = s.tabs.length;
  $("shield").classList.toggle("paused", !s.blockEnabled);
  const hits = s.protection?.hits || 0;
  const shield = $("shield");
  shield.title = s.blockEnabled
    ? "Ad and tracker blocking · " + hits + " blocked on this page"
    : "Ad and tracker blocking off";
  shield.setAttribute("aria-label", shield.title);
  shield.dataset.count =
    s.blockEnabled && hits ? (hits > 99 ? "99+" : String(hits)) : "";
  updateProtectionStats();
  updateIcon($("shield"), s.blockEnabled ? "shield-check" : "shield-off");
  renderPanes(s);
  const t = activeTab(),
    changed = lastActive !== s.active;
  if (changed) {
    closeFind();
    $("ai-context").checked = false;
    $("search").value = "";
    $("search-form").classList.remove("has-text");
  }
  if (changed) folded.delete(t?.group);
  // Filter counters and native layout events must not reset focus, drag or scroll.
  const key=TabTools.sidebarKey(s,folded)+"\n"+$("tab-filter-input").value.trim();
  if (lastSidebarKey!==key) {
    renderSidebar(s,t,changed);
    lastSidebarKey=key;
  }
  if (changed || document.activeElement !== $("address"))
    $("address").value = t?.url || "";
  updateIcon(
    $("address-icon"),
    !t?.error && !t?.loading && t?.url?.startsWith("https://")
      ? "lock-keyhole"
      : t?.url
        ? "globe"
        : "search",
  );
  $("home").hidden = !!t?.url;
  $("website").hidden = !t?.url;
  $("loading-line").hidden = !t?.loading;
  $("page-error").hidden = !t?.error || s.panes?.length === 2;
  $("page-error-reason").textContent = t?.error || "";
  if (findTab && (t?.loading || t?.error)) closeFind();
  $("mobile-back").disabled = $("back").disabled = !t?.canBack;
  $("mobile-forward").disabled = $("forward").disabled = !t?.canForward;
  updateIcon($("reload"), t?.loading ? "x" : "rotate-cw");
  $("reload").disabled = !t?.url;
  $("reload").title = t?.loading ? "Stop" : "Reload";
  $("star").disabled = s.privateMode || !t?.url;
  $("star").classList.toggle(
    "saved",
    s.bookmarks.some((b) => b.url === t?.url),
  );
  $("star").setAttribute(
    "aria-pressed",
    String($("star").classList.contains("saved")),
  );
  $("quick-summary").hidden = $("ai-context").parentElement.hidden = !!window.LoomAndroid || !t?.url;
  if(window.LoomAndroid) { $("attach-tabs").parentElement.hidden = true; $("ai-messages").querySelector(".ai-empty p")?.replaceChildren("Type a question; review and run it in the offline local model app."); }
  if (typeof updateAIContext === "function") updateAIContext();
  if (
    changed &&
    !t?.url &&
    !phone.matches &&
    $("modal-backdrop").hidden &&
    !document.body.classList.contains("with-ai")
  )
    $("search").focus();
  lastActive = s.active;
  if(window.loom && typeof s.viewIdentity==="string" && pendingViewReady!==s.viewIdentity){
    const token=pendingViewReady=s.viewIdentity;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(state.viewIdentity===token)window.loom.call("view-ready",token).catch(()=>{pendingViewReady="";});
    }));
  }
}
window.loomReceive = render;
function drawer(open) {
  document.body.classList.toggle("drawer", open);
  $("shade").hidden = !open;
  $("sidebar").inert = !$("modal-backdrop").hidden || (phone.matches && !open);
  $("mobile-tabs").setAttribute("aria-expanded", String(open));
  if (open || $("modal-backdrop").hidden) call("overlay", open);
}
function rail(hide) {
  if (phone.matches) return drawer(!hide);
  document.body.classList.toggle("collapsed", hide);
  call("collapse", hide);
}
$("collapse").onclick = () => rail(true);
$("expand").onclick = () => rail(false);
$("shade").onclick = () => drawer(false);
$("mobile-tabs").onclick = () => drawer(true);
phone.onchange = () => {
  drawer(false);
  document.body.classList.remove("collapsed");
  call("collapse", false);
};
$("sidebar").inert = phone.matches;
function toggleTabFilter(open){
  $("tab-filter").hidden=!open;
  $("tab-filter-toggle").setAttribute("aria-expanded",String(open));
  if(open)$("tab-filter-input").focus();
  else{
    $("tab-filter-input").value="";
    render(state);
    $("tab-filter-toggle").focus();
  }
}
$("tab-filter-toggle").onclick=()=>toggleTabFilter($("tab-filter").hidden);
$("tab-filter-close").onclick=()=>toggleTabFilter(false);
$("tab-filter-input").oninput=()=>render(state);
$("tab-filter-input").onkeydown=e=>{
  if(e.key==="Escape"){e.preventDefault();e.stopPropagation();toggleTabFilter(false);}
  if(e.key==="Enter"&&!e.isComposing){
    const first=TabTools.filter(state.tabs,$("tab-filter-input").value)[0];
    if(first){e.preventDefault();toggleTabFilter(false);drawer(false);call("select",first.id);}
  }
};
function closeModal() {
  if ($("modal-backdrop").hidden) {
    if (!$("shade").hidden) drawer(false);
    return;
  }
  discardCaptureReview();
  downloadRefresh=null;
  bookmarkRefresh = null;
  if (isAndroid) window.ordinalLinkReady = () => {};
  $("modal-backdrop").hidden = true;
  document.querySelector(".main").inert=false;
  $("ai-panel").inert=false;
  $("sidebar").inert=phone.matches&&!document.body.classList.contains("drawer");
  if ($("modal-body").querySelector(".switch-results, .quick-sensitive") || $("modal-body").closest(".modal").classList.contains("reader-panel")) $("modal-body").replaceChildren();
  call("overlay", false);
  if(returnTo?.isConnected && returnTo.getClientRects().length && !returnTo.closest("[inert]"))returnTo.focus();
  else $("address").focus();
}
function modal(title) {
  discardCaptureReview();
  downloadRefresh=null;
  bookmarkRefresh = null;
  closeFind();
  if ($("modal-backdrop").hidden) returnTo = document.activeElement;
  $("modal-backdrop").hidden = false;
  drawer(false);
  document.querySelector(".main").inert=true;
  $("sidebar").inert=true;
  $("ai-panel").inert=true;
  call("overlay", true);
  const panel = $("modal-body").closest(".modal");
  panel.classList.remove("reader-panel");
  panel.scrollTop = 0;
  $("modal-title").textContent = title;
  $("modal-body").replaceChildren();
  $("modal-close").focus();
  return $("modal-body");
}
function updateProtectionStats() {
  const summary = $("protection-total"),
    p = state.protection;
  if (!summary || !p || $("modal-backdrop").hidden) return;
  if (summary.dataset.site !== p.site) {
    closeModal();
    return;
  }
  summary.textContent = p.site
    ? p.hits.toLocaleString() + " blocked on this page"
    : state.count.toLocaleString() + " blocked in this window";
  const list = $("blocked-domains");
  const status = $("filter-status");
  if (status && p.lists) {
    const last = p.lists.updated ? "Last updated " + new Date(p.lists.updated).toLocaleDateString() + "." : "Using bundled filters.";
    status.textContent = p.lists.refreshing ? "Updating EasyList and EasyPrivacy…" :
      (p.lists.failed ? "Update failed. " : "") + last;
    if ($("filter-update")) $("filter-update").disabled = p.lists.refreshing;
  }
  summary.parentElement.classList.toggle("empty", !p.domains.length);
  list.replaceChildren();
  for (const [domain, n] of [...p.domains].sort((a, b) => b[1] - a[1])) {
    const row = element("div", null, "row");
    row.append(element("span", domain), element("b", String(n)));
    list.append(row);
  }
  if (p.domains.length === 30)
    list.append(element("small", "Showing the first 30 domains."));
}
function privacy() {
  const body = modal("Ads & trackers");
  const p = state.protection;
  if (!p) {
    body.append(
      element("p", "Open the installed browser to manage ad blocking."),
    );
    return;
  }
  const site = p.site;
  const identity = element("div", null, "shield-site");
  identity.append(
    icon(state.blockEnabled ? "shield-check" : "shield-off"),
    element("strong", site || "Default protection"),
  );
  const stats = element("details", null, "shield-stats");
  const summary = element("summary");
  summary.id = "protection-total";
  summary.dataset.site = site;
  const list = element("div");
  list.id = "blocked-domains";
  stats.append(summary, list);
  body.append(identity, stats);
  updateProtectionStats();
  const choices = element("div", null, "shield-modes");
  const modes = [
    ["standard", "Standard", "Block known third-party ads and trackers."],
    [
      "aggressive",
      "Aggressive",
      "Also filter ads served by this site. Some pages may break.",
    ],
    [
      "off",
      "Off",
      site
        ? "Allow ads and trackers on this site."
        : "Allow ads and trackers by default.",
    ],
  ];
  if (site)
    modes.unshift([
      "default",
      "Use default",
      modes.find((m) => m[0] === p.defaultMode)[1],
    ]);
  let selected = site && !p.overridden ? "default" : p.mode;
  const initial = selected;
  const apply = button(
    site ? "Apply and reload" : "Save default",
    async () => {
      if (state.protection?.site !== site) return closeModal();
      closeModal();
      await call("blocking", { site, mode: selected });
      if (!site) toast("Default protection updated.");
    },
    "secondary",
  );
  apply.id = "apply-mode";
  apply.disabled = true;
  for (const [value, title, description] of modes) {
    const label = element("label");
    const radio = element("input");
    radio.type = "radio";
    radio.name = "protection";
    radio.value = value;
    radio.checked = selected === value;
    radio.onchange = () => {
      selected = value;
      apply.disabled = selected === initial;
    };
    const copy = element("span", title);
    copy.append(element("small", description));
    label.append(copy, radio);
    choices.append(label);
  }
  body.append(choices, apply);
  const caption = state.privateMode
    ? "Changes last until this private window closes."
    : site
      ? "This choice applies to this hostname. Change the default from a new tab."
      : "Sites with a saved choice keep their setting.";
  body.append(element("small", caption, "shield-note"));
  const sources = element("details", null, "shield-info");
  sources.append(
    element("summary", "About these filters"),
    element(
      "p",
      p.ruleCount.toLocaleString() +
          " built-in domain rules from HaGeZi Multi Light and Ordinal, plus filters for ad spaces. Embedded video ads may still appear.",
    ),
  );
  if (p.lists) {
    sources.append(element("p", "Standard and Aggressive filter cross-site cookie headers. Ordinal sends Global Privacy Control even with blocking off. Regular windows check easylist.to daily for EasyList and EasyPrivacy network rules."));
    const status = element("p");
    status.id = "filter-status";
    sources.append(status);
    if (!state.privateMode) {
      const refresh = button("Update filters", () => call("refresh-filters"), "secondary");
      refresh.id = "filter-update";
      sources.append(refresh);
    }
  }
  body.append(sources);
  updateProtectionStats();
  if ((isAndroid || window.loom) && site) body.append(button("Copy clean link", copyCleanLink, "side-link", "globe"));
  if (!state.privateMode)
    body.append(
      button("Open private window", openPrivate, "side-link", "glasses"),
    );
}
function openPrivate() {
  closeModal();
  drawer(false);
  call("private");
}
function companion(name, alt) {
  const img = element("img", null, "companion");
  img.src = name + ".svg";
  img.alt = alt;
  return img;
}
function about() {
  const body = modal(state.appLabel || "Ordinal");
  const group = element("div", null, "companions");
  group.append(
    companion("pip", "Pip the dog"),
    companion("miso", "Miso the cat reading"),
    companion("fig", "Fig the bird"),
  );
  body.append(
    group,
    element("p", state.workspacePreview
      ? "Version " + state.appVersion + " · Test build with separate browsing data."
      : "Version " + (state.appVersion || "0.6.0") + " · Preview for Windows and Android."),
    element(
      "p",
      window.loom || isAndroid ? "Choose your search provider in Settings. Web queries go to the selected engine; Substrate Search is local-only on supported Windows devices." : "This web preview uses DuckDuckGo.",
    ),
  );
}
function vpnSetup() {
  const body = modal("VPN setup");
  const platform = isAndroid ? "Android" : "Windows";
  const guide =
    "https://protonvpn.com/free-vpn/" + (isAndroid ? "android" : "windows");
  body.append(
    element(
      "p",
      isAndroid
        ? "Ordinal does not include a VPN. Proton VPN Free is a separate app; on Android you can continue as a guest."
        : "Ordinal does not include a VPN. Proton VPN Free is a separate app; on Windows it requires a free Proton account.",
    ),
    element(
      "p",
      "Install and connect in Proton VPN. If you already have a VPN, open your device’s settings to manage it. Ordinal cannot start a tunnel or verify it is active.",
    ),
    button(
      "Open Proton VPN Free setup for " + platform,
      () => {
        closeModal();
        call("new", guide);
      },
      "secondary",
    ),
  );
  if (isAndroid || window.loom) {
    body.append(button("Open device VPN settings", async () => {
      const result = await call("vpn-settings", null).catch(() => ({ opened: false }));
      if (!isAndroid && !result?.opened)
        toast("Open Windows Settings → Network & internet → VPN.");
    }, "secondary"));
  }
}
function settings() {
  const body = modal("Settings");
  const headline=element("div","","settings-overview");
  headline.append(element("strong",state.privateMode?"Private window":state.profile?.name||"Your browser"),element("small",searchEngineName()+" · "+(state.blockEnabled?"Protection on":"Protection off")));
  body.append(headline,element("div","Personalize","settings-section"));
  if (!state.privateMode)
    body.append(
      ...(state.profilesSupported?[button("Browser profiles",profilePicker,"side-link","panels-top-left")]:[]),
      button("Import from another browser", migrationHome, "side-link", "download"),
      button("Sidebar shortcuts", () => shortcutSettings(), "side-link", "panels-top-left"),
      button("Wallpaper", appearance, "side-link", "image"),
      ...(state.recovery ? [button("Session recovery", sessionSettings, "side-link", "clock-3")] : []),
      button("Model connection", aiSettings, "side-link", "settings-2"),
    );
  body.append(
    ...(window.loom || isAndroid ? [button("Search provider", searchSettings, "side-link", "search"), button("Search with another engine", () => searchOnce(), "side-link", "search")] : []),
    element("div","Privacy and tools","settings-section"),
    button("Privacy and blocking", privacy, "side-link", "shield-check"),
    button("VPN setup", vpnSetup, "side-link", "shield-check"),
    button("Search on this device", localSearchHelp, "side-link", "search"),
    button("Keyboard shortcuts", keyboardHelp, "side-link", "circle-help"),
    button("About Ordinal", about, "side-link", "circle-help"),
    element(
      "p",
      "Camera, microphone, location and notifications are disabled in this preview.",
    ),
  );
  const clear = button(
    state.recovery?.enabled ? "Clear site data and saved session" : "Clear cookies and cache",
    () => {
      clear.textContent = state.recovery?.enabled ? "Confirm clearing data and turning off recovery" : "Confirm clearing website data";
      clear.onclick = async () => {
          clear.disabled = true;
          try {
            await call("clear");
            closeModal();
            if (window.loom) toast("Website data cleared.");
          } catch {
            clear.textContent = "Couldn’t clear all website data. Try again";
            clear.disabled = false;
          }
      };
    },
    "secondary",
  );
  body.append(clear);
}
async function searchSettings(){
  const body=modal("Search provider");
  body.append(element("p", state.privateMode
    ? "Choose a web search engine for this private window. Changes are not saved. Web queries are sent to the selected engine."
    : "Choose the engine for both the address bar and the new-tab search. Only searches you submit go to that engine. Direct addresses open normally."));
  const choice=element("select","","config-input");
  choice.id="search-provider-choice";
  choice.setAttribute("aria-label","Default search engine");
  const local=!!window.loom && !!state.searchSupported && !state.privateMode;
  for (const [id,label] of Object.entries(searchEngines)) {
    if (id==="substrate"&&!local) continue;
    choice.append(new Option(label,id));
  }
  choice.value=[...choice.options].some(o=>o.value===state.searchProvider)?state.searchProvider:"duckduckgo";
  const status=element("p",searchEngineName(choice.value)+" selected.");
  status.id="search-provider-status";
  status.setAttribute("role","status");
  choice.onchange=async()=>{
    const requested=choice.value;
    choice.disabled=true;
    try {
      const result=await call("search-provider",requested);
      if(!choice.isConnected)return;
      if(result?.error){status.textContent=result.error;choice.value=state.searchProvider||"duckduckgo";}
      else if(window.loom){
        choice.value=result?.provider||requested;
        status.textContent=searchEngineName(choice.value)+" selected.";
        await refreshLocal();
      }
      // Android sends the saved selection asynchronously in its next snapshot.
    } catch {
      if(choice.isConnected){status.textContent="Couldn't change the engine. Try again.";choice.value=state.searchProvider||"duckduckgo";}
    } finally {if(choice.isConnected)choice.disabled=false;}
  };
  body.append(choice,status);
  const note=element("p");
  async function refreshLocal(){
    if(!local||!note.isConnected)return;
    try {
      const info=await call("search-status");
      if(!note.isConnected)return;
      note.textContent=info?.running?"Local companion running.":info?.bundled?"Local companion bundled; start it below.":"Choose the verified standalone Substrate Search 0.8 EXE to start.";
    } catch { if(note.isConnected)note.textContent="Couldn't check local Search. Web search engines remain available."; }
  }
  if(local){
    body.append(element("p","Substrate Search indexes a local collection, not the entire internet. If stopped, your search is not silently sent to the web."),note);
    const start=button("Start local Search",async()=>{
      start.disabled=true;note.textContent="Starting verified companion…";
      try{const r=await call("search-start","start");if(!note.isConnected)return;if(r?.error){note.textContent=r.error;return;}await refreshLocal();}
      catch{if(note.isConnected)note.textContent="Could not start local Search.";}
      finally{if(start.isConnected)start.disabled=false;}
    },"secondary");
    body.append(start,button("Stop local Search",async()=>{try{await call("search-stop");await refreshLocal();}catch{if(note.isConnected)note.textContent="Couldn't stop local Search.";}},"side-link"));
    await refreshLocal();
  }
}
function keyboardHelp(){
  const body=modal("Keyboard shortcuts");
  body.append(element("p",window.loom?"Use these from the browser or an open page.":"Use the corresponding controls on the toolbar or mobile menu."));
  const shortcuts=window.loom?[
    ["Address bar","Ctrl L"],["New tab","Ctrl T"],["Close tab","Ctrl W"],["Find or run","Ctrl K"],
    ["Tab switcher","Ctrl Shift E"],["Reopen closed tab","Ctrl Shift T"],["Find in page","Ctrl F"],
    ["Back","Alt ←"],["Forward","Alt →"],["History (this window)","Ctrl H"],["Downloads","Ctrl Shift J"],
    ["Bookmark page","Ctrl D"],["Reader view","Ctrl Shift R"],["Ask Ordinal","Ctrl J"],
  ]:[["New tab","+"],["Open tabs","Tabs"],["Settings and tools","More options"],["Search","Address bar"]];
  for(const [name,key] of shortcuts){
    const row=element("div","","shortcut-help-row");row.append(element("span",name),element("kbd",key));body.append(row);
  }
  body.append(button("Back to settings",settings,"side-link","arrow-left"));
}
function appearance() {
  const body = modal("Wallpaper");
  for (const [id, label] of Object.entries({
    reef: "Coral Reef",
    garden: "Wild Garden",
    tide: "High Tide",
    meadow: "Kite Hill",
    orchard: "Cypress Grove",
    paper: "Paper",
  })) {
    const b = button(
      label,
      () => {
        document.body.dataset.art = id;
        try {
          localStorage.setItem("ordinal-art", id);
        } catch {}
        closeModal();
      },
      "side-link art-option",
    );
    b.dataset.art = id;
    if (id === document.body.dataset.art) b.append(icon("check"));
    body.append(b);
  }
}
try {
  document.body.dataset.art = localStorage.getItem("ordinal-art") || "reef";
} catch {
  document.body.dataset.art = "reef";
}
let bookmarkRefresh = null;
function showBookmarks(initial) {
  if (state.privateMode) return;
  const body = modal("Bookmarks");
  const search = element("input", "", "config-input");
  search.type = "search";
  search.placeholder = "Search bookmark titles and addresses";
  search.setAttribute("aria-label", search.placeholder);
  if (typeof initial === "string") search.value = initial;
  const rows = element("div", "", "bookmark-results");
  const folder = folderMenu(state.bookmarks, draw);
  body.append(search, folder, button("Reading list", () => showReadingList(), "side-link", "book"),
    button("Import or export bookmarks",migrationHome,"side-link","download"), rows);
  let last;
  function draw() {
    rows.replaceChildren();
    last = JSON.stringify(state.bookmarks);
    if (!state.bookmarks.length) {
      rows.append(companion("miso", "Miso reading"), element("p", "Select the bookmark icon in the address bar to save a page here."));
      return;
    }
    const matches = ReadingList.matches(state.bookmarks, search.value, "all")
      .filter(i => !folder.value || folder.value === "f"+(i.folder || ""));
    let shown = 0;
    function batch() {
      for (const item of matches.slice(shown,shown+60)) {
        const row = element("div", "", "reading-row");
        const open = button(item.title || item.url, () => {
          closeModal();
          const tab = state.tabs.find(t => t.url === item.url);
          if (tab) call("select", tab.id);
          else call("new", item.url);
        }, "bookmark-link");
        open.append(element("small", [item.folder, item.url].filter(Boolean).join(" · ")));
        const edit = button("", () => editBookmark(item, search.value), "list-action", "ellipsis");
        edit.setAttribute("aria-label", "Edit bookmark " + item.title);
        row.append(open, edit);
        rows.append(row);
      }
      shown += 60;
      if (shown < matches.length) {
        const more = button("Show more bookmarks", () => { more.remove(); batch(); }, "secondary");
        rows.append(more);
      }
    }
    batch();
    if (!rows.children.length) rows.append(element("p", "No matching bookmarks."));
  }
  bookmarkRefresh = () => { if (last !== JSON.stringify(state.bookmarks)) draw(); };
  search.oninput = draw;
  search.onkeydown = e => {
    if (e.key === "Enter" && !e.isComposing && rows.querySelectorAll(".bookmark-link").length === 1)
      rows.querySelector(".bookmark-link").click();
  };
  draw();
  search.focus();
}

function editBookmark(item, query) {
  if (state.privateMode) return;
  const body = modal("Edit bookmark");
  const input = element("input", "", "config-input");
  input.setAttribute("aria-label", "Bookmark name");
  input.maxLength = 180;
  input.value = item.title;
  const note = element("p", item.url);
  const save = async remove => {
    const title = input.value.trim();
    if (!remove && !title) { note.textContent = "Enter a bookmark name."; return; }
    try {
      await call("edit-bookmark", { url: item.url, title, remove });
      if (input.isConnected && !$("modal-backdrop").hidden) showBookmarks(remove ? query : "");
    } catch { note.textContent = "Couldn't save the change. Check device storage."; }
  };
  const remove = button("Remove bookmark", () => {
    remove.textContent = "Confirm removal";
    remove.onclick = () => save(true);
  }, "side-link", "x");
  input.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) save(false); };
  body.append(input, note, button("Save name", () => save(false), "secondary"),
    button("Add to sidebar", () => shortcutSettings(item), "side-link", "panels-top-left"),
    remove, button("Cancel", () => showBookmarks(query), "side-link", "arrow-left"));
  input.focus();
  input.select();
}

function reviewLink(share) {
  const tab = activeTab();
  if (!isAndroid || !tab?.url) return;
  const body = modal(share ? "Share clean link" : "Copy clean link");
  const preview = element("p", "Checking address…");
  body.append(preview);
  window.ordinalLinkReady = result => {
    if (!preview.isConnected || $("modal-backdrop").hidden) return;
    if (!result.url || result.id !== state.active || tab.id !== result.id) {
      preview.textContent = "This page changed. Try again.";
      return;
    }
    preview.textContent = result.url;
    body.append(element("small", (result.changed ? "Removed known tracking tags. " : "Original address. ") +
      "Check for private information before continuing."),
      button(share ? "Choose an app" : "Copy to clipboard", () => {
        closeModal();
        call(share ? "share-clean" : "copy-clean", { id: tab.id, url: result.url });
      }, "secondary"));
  };
  call("review-link", tab.id);
}
function newTab() {
  if (aiOpen && phone.matches) closeAI();
  drawer(false);
  call("new");
}
for (const id of ["back", "forward", "minimize", "maximize", "close"])
  $(id).onclick = () => call(id);
for (const id of ["back", "forward"])
  $("mobile-" + id).onclick = () => call(id);
$("new").onclick = $("mobile-new").onclick = newTab;
$("restore-window").onclick = sessionSettings;
$("organize").onclick = () => organizeTabs();
$("profile-switch").onclick=profilePicker;
$("downloads-toolbar").onclick=downloadsPanel;
$("mobile-tools").onclick = () => {
  const m = modal("Ordinal");
  m.append(
    button("Find or run", palette, "side-link", "search"),
    ...(window.loom || isAndroid ? [button("Search with another engine", () => searchOnce(), "side-link", "search")] : []),
    ...(!state.privateMode && (window.loom || isAndroid) ? [button("Open a batch of links", linkBasket, "side-link", "globe")] : []),
    button("Tab switcher", () => showRecent(), "side-link", "clock-3"),
    ...(window.loom ? [button("History", showHistory, "side-link", "clock-3"),...(!state.privateMode?[button("Downloads",downloadsPanel,"side-link","download")]:[])] : []),
    button("Vertical tabs", () => organizeTabs(), "side-link", "panels-top-left"),
    button("Tab Library", showTabLibrary, "side-link", "globe"),
    ...(activeTab()?.url && (window.loom || isAndroid) ? [button("Find in page", openFind, "side-link", "search")] : []),
    ...(isAndroid && activeTab()?.url ? [button("Share clean link", () => reviewLink(true), "side-link", "arrow-right"), button("Copy clean link", copyCleanLink, "side-link", "copy")] : []),
    button("Tab options", () => tabActions(), "side-link", "ellipsis"),
    button("Split view", splitPicker, "side-link", "panel-left"),
    ...(window.loom&&activeTab()?.url?[button("Open link alongside this page",openLinkReview,"side-link","globe")]:[]),
    ...(window.loom&&activeTab()?.url&&!state.privateMode?[button("Capture visible page",capturePageReview,"side-link","image")]:[]),
  );
  if (!state.privateMode)
    m.append(
      button("Research desk", () => researchDesk(), "side-link", "reader"),
      ...(window.loom||isAndroid?[button("Evidence scan",evidenceDesk,"side-link","search")]:[]),
      ...(state.profilesSupported?[button("Browser profiles",profilePicker,"side-link","panels-top-left")]:[]),
      button("Task Desk",()=>taskDesk(),"side-link","panels-top-left"),
      button("Skills and prompts",prompts,"side-link","message-circle"),
      button("Bookmarks", showBookmarks, "side-link", "bookmark"),
      button("Reading list", () => showReadingList(), "side-link", "book"),
      button("Private window", openPrivate, "side-link", "glasses"),
    );
  m.append(
    button("Privacy", privacy, "side-link", "shield-check"),
    button("Settings", settings, "side-link", "settings"),
  );
};
$("retry-page").onclick = () => call("reload");
$("reload").onclick = () => call(activeTab()?.loading ? "stop" : "reload");
$("address-form").onsubmit = (e) => {
  e.preventDefault();
  const raw = $("address").value.trim();
  if (raw) call("navigate", raw);
  $("address").blur();
};
$("address").onkeydown=e=>{
  if(e.key==="Enter"&&!e.isComposing&&!e.repeat){e.preventDefault();$("address-form").requestSubmit();}
};
$("address").onfocus = () => $("address").select();
$("address").onblur = () => {
  $("address").value = activeTab()?.url || "";
  if ($("modal-backdrop").hidden && $("shade").hidden) call("overlay", false);
};
$("star").onclick = () => call("bookmark");
$("shield").onclick = privacy;
$("settings").onclick = settings;
$("bookmarks").onclick = showBookmarks;
$("appearance").onclick = appearance;
$("pip").onclick = about;
$("private").onclick = openPrivate;
$("modal-close").onclick = closeModal;
$("modal-backdrop").onclick = (e) => {
  if (e.target === $("modal-backdrop")) closeModal();
};
async function copyCleanLink() {
  if (isAndroid) return reviewLink(false);
  const result = await call("copy-clean", state.active);
  const body = modal(result?.copied ? "Link copied" : "Couldn’t copy link");
  body.append(element("p", result?.changed ? "Removed known tracking parameters from your copy." :
    result?.copied ? "Copied the original address." : "Choose a web page and try again."));
}
let findTab = "";
function openFind() {
  if ((!window.loom && !isAndroid) || !activeTab()?.url) return;
  if (activeTab().loading || activeTab().error) return toast("Wait for the page to finish loading.");
  closeModal();
  findTab = state.active;
  document.body.classList.add("finding");
  if (isAndroid) call("find-open", findTab);
  $("address-form").hidden = true;
  $("find-form").hidden = false;
  $("find-text").focus();
  $("find-text").select();
}
function closeFind() {
  if (!findTab) return;
  call("find", { id: findTab, text: "", close: true });
  findTab = "";
  document.body.classList.remove("finding");
  $("find-form").hidden = true;
  $("address-form").hidden = false;
  $("find-text").value = $("find-count").textContent = "";
}
function findMatch(next, reverse = false) {
  const text = $("find-text").value;
  if (!text) $("find-count").textContent = "";
  call("find", { id: findTab, text, next, reverse });
}
$("find-form").onsubmit = e => { e.preventDefault(); findMatch(true); };
$("find-text").oninput = () => findMatch(false);
$("find-text").onkeydown = e => {
  if (e.shiftKey && e.key === "Enter") { e.preventDefault(); findMatch(true, true); }
};
$("find-prev").onclick = () => findMatch(true, true);
$("find-close").onclick = closeFind;
function updateFind(result) {
  if (result.id === findTab) $("find-count").textContent = result.total ? result.nth + " / " + result.total : "No matches";
}
window.loom?.onFind(updateFind);
function shortcut(key) {
  if (!$("modal-backdrop").hidden) return;
  if (window.loom) {
    if (key === "history") return showHistory();
    if (key === "downloads") return downloadsPanel();
    if(key==="capture-page")return capturePageReview();
    if (key==="back"||key==="forward") return call(key);
    if (key === "reader") return showReader();
    if (key === "m") return call("mute", state.active);
    if (key === "d" && !state.privateMode) return call("bookmark");
    if (key === "read-later" && !state.privateMode) return showReadingList(activeTab());
    if (/^[1-9]$/.test(key)) {
      const tab = key === "9" ? state.tabs.at(-1) : state.tabs[Number(key) - 1];
      if (tab) call("select", tab.id);
      return;
    }
    if (key === "f") return openFind();
    if (key === "n") return openPrivate();
    if (key === "r") return call("reload");
    if (["+", "=", "-", "0"].includes(key))
      return call("zoom", key === "0" ? 0 : key === "-" ? -1 : 1);
    if (key === "tab" || key === "previous") {
      const tabs = state.tabs;
      const index = tabs.indexOf(activeTab());
      if (tabs.length) call("select", tabs[(index + (key === "tab" ? 1 : -1) + tabs.length) % tabs.length].id);
      return;
    }
    if (key === "l") closeFind();
  }
  if (key === "recent") return showRecent();
  if (key === "jump") return jumpBack();
  if (key === "k") palette();
  if (key === "tab-library") showTabLibrary();
  if (key === "reopen") reopen();
  if (key === "l") {
    $("address").focus();
    $("address").select();
  }
  if (key === "t") newTab();
  if (key === "w") call("closeTab", state.active);
  if (key === "j") aiOpen ? closeAI() : openAI();
  if (key === "s") rail(!document.body.classList.contains("collapsed"));
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (findTab) return closeFind();
    if (!$("modal-backdrop").hidden || !$("shade").hidden) closeModal();
    else if (document.activeElement === $("address")) $("address").blur();
    else if (aiOpen) closeAI();
    return;
  }
  if(window.loom && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && ["ArrowLeft","ArrowRight"].includes(e.key)){
    e.preventDefault();shortcut(e.key==="ArrowLeft"?"back":"forward");return;
  }
  if(window.loom && (e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==="h"){
    e.preventDefault();shortcut("history");return;
  }
  if(window.loom&&(e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&e.key.toLowerCase()==="j"){e.preventDefault();shortcut("downloads");return;}
  if (window.loom && (e.ctrlKey || e.metaKey) && !e.altKey) {
    const key = e.key.toLowerCase();
    if(e.shiftKey && (key==="e" || key===" ")) { e.preventDefault();shortcut(key==="e"?"recent":"jump");return; }
    if (/^[1-9md]$/.test(key) || (key === "r" && e.shiftKey)) {
      e.preventDefault();
      shortcut(key === "r" ? "reader" : key === "d" && e.shiftKey ? "read-later" : key);
      return;
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === "a") {
    e.preventDefault();
    shortcut("tab-library");
    return;
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    !e.altKey && (["l", "t", "w", "j", "s", "k"].includes(e.key.toLowerCase()) ||
      (window.loom && (["r", "f", "=", "+", "-", "0", "tab"].includes(e.key.toLowerCase()) ||
        (e.shiftKey && e.key.toLowerCase() === "n"))))
  ) {
    e.preventDefault();
    shortcut(
      e.shiftKey && e.key.toLowerCase() === "t"
        ? "reopen"
        : e.shiftKey && e.key === "Tab" ? "previous" : e.key.toLowerCase(),
    );
  }
  if (e.key === "Tab" && !$("modal-backdrop").hidden) {
    const els = [...$("modal-backdrop").querySelectorAll(
      "button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary,a[href],[tabindex]",
    )].filter(el=>el.tabIndex>=0&&el.getClientRects().length&&!el.closest("[hidden],[inert]"));
    const first = els[0],
      last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
function dateStamp() {
  $("date").textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
dateStamp();
setInterval(dateStamp, 60000);
setupWorkspace();
if (window.loom) {
  window.loom.subscribe(render);
  window.loom.onFocusAddress((key) => shortcut(key || "l"));
  window.loom.onPageDraft(askSelectionDraft);
  call("init");
} else if (isAndroid) call("init");
else call("new");
