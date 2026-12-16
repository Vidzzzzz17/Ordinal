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
function toast(text) {
  clearTimeout(toastTimer);
  $("toast").textContent = text;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), 3000);
}
async function call(action, payload) {
  if (action === "closeTab") rememberClosed(payload);
  if (action === "clear") closedTabs.length = 0;
  if (window.loom) {
    const result = await window.loom.call(action, payload);
    if (result?.tabs) render(result);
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
  if (action === "closeTab") {
    state.tabs = state.tabs.filter((t) => t.id !== payload);
    if (state.active === payload) state.active = state.tabs.at(-1)?.id;
    if (!state.tabs.length) return call("new");
  }
  if (action === "blocking") state.blockEnabled = !state.blockEnabled;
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
function render(s) {
  state = s;
  if (s.privateMode) document.body.dataset.art = "meadow";
  document.body.dataset.platform = s.platform || "preview";
  document.body.classList.toggle("private", s.privateMode);
  $("tab-count").textContent = s.tabs.length;
  $("mobile-tabs").textContent = s.tabs.length;
  $("shield").classList.toggle("paused", !s.blockEnabled);
  $("shield").title = s.blockEnabled
    ? s.count + " requests blocked"
    : "Blocking paused";
  updateIcon($("shield"), s.blockEnabled ? "shield-check" : "shield-off");
  renderPanes(s);
  const t = activeTab(),
    changed = lastActive !== s.active;
  if (changed) {
    $("ai-context").checked = false;
    $("search").value = "";
    $("search-form").classList.remove("has-text");
  }
  $("tabs").replaceChildren();
  for (const tab of s.tabs) {
    const row = element(
      "div",
      null,
      "tab" + (tab.id === s.active ? " active" : ""),
    );
    row.setAttribute("role", "button");
    row.tabIndex = 0;
    row.title = tab.title;
    if (s.panes?.includes(tab.id)) row.classList.add("paired");
    row.setAttribute("aria-current", String(tab.id === s.active));
    const glyph = tab.loading
      ? icon("loader-circle")
      : tab.url
        ? icon("globe")
        : element("img");
    if (tab.loading) glyph.classList.add("spin");
    else if (!tab.url) {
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
    row.append(
      glyph,
      element("span", tab.title || tab.url, "tab-title"),
      close,
    );
    row.onclick = () => {
      drawer(false);
      call("select", tab.id);
    };
    row.onkeydown = (e) => {
      if (e.target === row && ["Enter", " "].includes(e.key)) {
        e.preventDefault();
        row.click();
      }
    };
    $("tabs").append(row);
  }
  if (changed)
    $("tabs").querySelector(".active")?.scrollIntoView({ block: "nearest" });
  if (changed || document.activeElement !== $("address"))
    $("address").value = t?.url || "";
  updateIcon(
    $("address-icon"),
    t?.url?.startsWith("https://")
      ? "lock-keyhole"
      : t?.url
        ? "globe"
        : "search",
  );
  $("home").hidden = !!t?.url;
  $("website").hidden = !t?.url;
  $("loading-line").hidden = !t?.loading;
  $("mobile-back").disabled = $("back").disabled = !t?.canBack;
  $("mobile-forward").disabled = $("forward").disabled = !t?.canForward;
  updateIcon($("reload"), t?.loading ? "x" : "rotate-cw");
  $("reload").disabled = !t?.url;
  $("reload").title = t?.loading ? "Stop" : "Reload";
  $("star").disabled = !t?.url;
  $("star").classList.toggle(
    "saved",
    s.bookmarks.some((b) => b.url === t?.url),
  );
  $("star").setAttribute(
    "aria-pressed",
    String($("star").classList.contains("saved")),
  );
  $("quick-summary").hidden = $("ai-context").parentElement.hidden = !t?.url;
  if (window.loomContextTabs) {
    window.loomContextTabs = window.loomContextTabs.filter((id) =>
      s.tabs.some((tab) => tab.id === id),
    );
    $("context-count").textContent = window.loomContextTabs.length || "";
  }
  if (
    changed &&
    !t?.url &&
    !phone.matches &&
    $("modal-backdrop").hidden &&
    !document.body.classList.contains("with-ai")
  )
    $("search").focus();
  lastActive = s.active;
}
window.loomReceive = render;
function drawer(open) {
  document.body.classList.toggle("drawer", open);
  $("shade").hidden = !open;
  $("sidebar").inert = phone.matches && !open;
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
function closeModal() {
  if ($("modal-backdrop").hidden) {
    if (!$("shade").hidden) drawer(false);
    return;
  }
  $("modal-backdrop").hidden = true;
  call("overlay", false);
  returnTo?.focus();
}
function modal(title) {
  if ($("modal-backdrop").hidden) returnTo = document.activeElement;
  $("modal-backdrop").hidden = false;
  drawer(false);
  call("overlay", true);
  $("modal-title").textContent = title;
  $("modal-body").replaceChildren();
  $("modal-close").focus();
  return $("modal-body");
}
function privacy() {
  const body = modal("Privacy");
  const row = element("div", null, "row"),
    label = element("span", "Ad and tracker blocking");
  label.append(
    element("small", state.count + " requests blocked in this window"),
  );
  const toggle = button(
    state.blockEnabled ? "On" : "Paused",
    async () => {
      await call("blocking");
      if (isAndroid) setTimeout(privacy, 100);
      else privacy();
    },
    "pill" + (state.blockEnabled ? "" : " off"),
  );
  row.append(label, toggle);
  body.append(
    row,
    element(
      "p",
      "Ordinal blocks known ad and tracking domains. Some ads may still appear.",
    ),
    element(
      "p",
      "Private windows keep cookies separate and disable downloads, bookmarks and Ask. Websites and your network can still see your visits.",
    ),
  );
  if (!state.privateMode)
    body.append(
      button("Open private window", openPrivate, "secondary", "glasses"),
    );
}
function openPrivate() {
  closeModal();
  drawer(false);
  call("private");
}
function about() {
  const body = modal("Ordinal");
  const dog = element("img");
  dog.src = "pip.svg";
  dog.alt = "Pip";
  dog.width = 100;
  body.append(
    dog,
    element("p", "Version 0.4.0 · Preview for Windows and Android."),
    element(
      "p",
      "Search uses DuckDuckGo. Ask uses a model you connect through Ollama.",
    ),
  );
}
function settings() {
  const body = modal("Settings");
  if (!state.privateMode)
    body.append(
      button("Wallpaper", appearance, "side-link", "image"),
      button("Ollama connection", aiSettings, "side-link", "settings-2"),
    );
  body.append(
    button("Privacy and blocking", privacy, "side-link", "shield-check"),
    button("About Ordinal", about, "side-link", "circle-help"),
    element(
      "p",
      "Camera, microphone, location and notifications are disabled in this preview.",
    ),
  );
  const clear = button(
    "Clear cookies and cache",
    () => {
      clear.textContent = "Confirm clearing website data";
      clear.onclick = async () => {
        await call("clear");
        closeModal();
        toast("Website data cleared.");
      };
    },
    "secondary",
  );
  body.append(clear);
}
function appearance() {
  const body = modal("Wallpaper");
  for (const [id, label] of Object.entries({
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
  document.body.dataset.art = localStorage.getItem("ordinal-art") || "meadow";
} catch {
  document.body.dataset.art = "meadow";
}
function showBookmarks() {
  const body = modal("Bookmarks");
  if (!state.bookmarks.length)
    body.append(
      element(
        "p",
        "Select the bookmark icon in the address bar to save a page here.",
      ),
    );
  for (const b of state.bookmarks) {
    const btn = button(
      b.title,
      () => {
        closeModal();
        call("new", b.url);
      },
      "bookmark-link",
    );
    btn.append(element("small", b.url));
    body.append(btn);
  }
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
$("mobile-tools").onclick = () => {
  const m = modal("Ordinal");
  m.append(
    button("Find or run", palette, "side-link", "search"),
    button("Split view", splitPicker, "side-link", "panel-left"),
  );
  if (!state.privateMode)
    m.append(
      button("Bookmarks", showBookmarks, "side-link", "bookmark"),
      button("Private window", openPrivate, "side-link", "glasses"),
    );
  m.append(
    button("Privacy", privacy, "side-link", "shield-check"),
    button("Settings", settings, "side-link", "settings"),
  );
};
$("reload").onclick = () => call(activeTab()?.loading ? "stop" : "reload");
$("address-form").onsubmit = (e) => {
  e.preventDefault();
  const raw = $("address").value.trim();
  if (raw) call("navigate", raw);
  $("address").blur();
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
document.querySelectorAll("[data-url]").forEach((b) => {
  b.removeAttribute("title");
  b.onclick = () => {
    drawer(false);
    call("new", b.dataset.url);
  };
});
function shortcut(key) {
  if (!$("modal-backdrop").hidden) return;
  if (key === "k") palette();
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
    if (!$("modal-backdrop").hidden || !$("shade").hidden) closeModal();
    else if (document.activeElement === $("address")) $("address").blur();
    else if (aiOpen) closeAI();
    return;
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    ["l", "t", "w", "j", "s", "k"].includes(e.key.toLowerCase())
  ) {
    e.preventDefault();
    shortcut(
      e.shiftKey && e.key.toLowerCase() === "t"
        ? "reopen"
        : e.key.toLowerCase(),
    );
  }
  if (e.key === "Tab" && !$("modal-backdrop").hidden) {
    const els = $("modal-backdrop").querySelectorAll(
      "button:not(:disabled),input",
    );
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
  call("init");
} else if (isAndroid) call("init");
else call("new");
