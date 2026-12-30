// No remote icon or suggestion requests. Only explicit web links can be saved.
const SidebarTools = (() => {
  const key = "ordinal-shortcuts-v1";
  function shortcut(label, address) {
    if (typeof address !== "string" || typeof label !== "string") return null;
    const raw = address.trim();
    if (!raw || raw.length > 4096 || /[\u0000-\u0020\\]/.test(raw)) return null;
    if (!/^https?:\/\//i.test(raw) && !/^[^:/?#@]+\.[^:/?#@]+(?:[/?#]|:\d+|$)/.test(raw)) return null;
    try {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
      if (url.username || url.password || url.href.length > 4096) return null;
      const name = label.trim().replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "") || url.hostname;
      return { label: Array.from(name).slice(0, 32).join(""), url: url.href };
    } catch { return null; }
  }
  function load(storage, privateMode) {
    if (privateMode) return [];
    const data = JSON.parse(storage.getItem(key) || "[]");
    if (!Array.isArray(data)) throw Error("Invalid shortcuts");
    return data.slice(0, 6).map(entry => shortcut(entry?.label, entry?.url));
  }
  function localQuery(text) {
    const match = /^@(tabs|saved|read|notes|recent|closed|find)(?:\s+([\s\S]*))?$/i.exec(text.trim());
    return match ? { kind: match[1].toLowerCase(), query: (match[2] || "").trim() } : null;
  }
  return { key, shortcut, load, localQuery };
})();
if (typeof module !== "undefined") module.exports = SidebarTools;

let shortcutMode;
let overrides = [];
const originalPins = typeof document === "undefined" ? [] :
  Array.from(document.querySelectorAll(".pins [data-url]"), node => ({
    node, url: node.dataset.url, label: node.title, glyph: node.dataset.icon,
  }));

function paintShortcuts(privateMode) {
  if (shortcutMode === privateMode) return;
  shortcutMode = privateMode;
  try { overrides = privateMode ? [] : SidebarTools.load(localStorage, false); }
  catch { overrides = []; }
  originalPins.forEach((pin, i) => {
    const { node } = pin;
    const chosen = overrides[i] || pin;
    node.removeAttribute("title");
    node.dataset.url = chosen.url;
    node.setAttribute("aria-label", chosen.label);
    const known = originalPins.find(p => new URL(p.url).href === chosen.url);
    const glyph = chosen.glyph || known?.glyph;
    node.replaceChildren(glyph ? icon(glyph) : element("span", Array.from(chosen.label)[0].toUpperCase(), "shortcut-letter"));
    node.onclick = () => { drawer(false); call("new", chosen.url); };
    node.oncontextmenu = privateMode ? null : e => { e.preventDefault(); editShortcut(i); };
  });
}

function persistShortcuts(next) {
  if (state.privateMode) return false;
  try {
    if (next.some(Boolean)) localStorage.setItem(SidebarTools.key, JSON.stringify(next));
    else localStorage.removeItem(SidebarTools.key);
  } catch { return false; }
  shortcutMode = undefined;
  paintShortcuts(false);
  return true;
}

function shortcutSettings(page) {
  if (state.privateMode) return;
  const body = modal("Sidebar shortcuts");
  const note = element("p", page?.url ? "Choose a shortcut to replace with this page." :
    "Choose a slot to edit. Custom links stay on this device and are hidden in private windows.");
  body.append(note);
  originalPins.forEach((pin, i) => {
    const chosen = overrides[i] || pin;
    const row = button(chosen.label, () => editShortcut(i, page), "bookmark-link");
    row.append(element("small", new URL(chosen.url).host));
    body.append(row);
  });
  if (!page?.url && overrides.some(Boolean)) {
    const reset = button("Restore all defaults", () => {
      reset.textContent = "Confirm reset of all six shortcuts";
      reset.onclick = () => {
        if (persistShortcuts([])) shortcutSettings();
        else note.textContent = "Couldn't reset shortcuts. Check device storage.";
      };
    }, "secondary");
    body.append(reset);
  }
}

function editShortcut(index, page) {
  if (state.privateMode) return;
  const chosen = overrides[index] || originalPins[index];
  const body = modal("Edit shortcut");
  const label = element("input", "", "config-input");
  const address = element("input", "", "config-input");
  label.maxLength = 32;
  address.maxLength = 4096;
  address.type = "url";
  for (const [field, name] of [[label, "Name"], [address, "Web address"]]) {
    field.placeholder = name;
    field.setAttribute("aria-label", name);
    field.autocomplete = "off";
    field.spellcheck = false;
  }
  const fill = entry => {
    label.value = Array.from(entry.label || entry.title || "").slice(0, 32).join("");
    address.value = entry.url;
  };
  fill(page?.url ? page : chosen);
  const note = element("p", "Check the address before saving. Private links can contain access codes.");
  note.setAttribute("role", "status");
  function save(entry) {
    const next = overrides.slice();
    next[index] = entry;
    if (persistShortcuts(next)) shortcutSettings();
    else note.textContent = "Couldn't save. Check device storage.";
  }
  const submit = button("Save shortcut", () => {
    const entry = SidebarTools.shortcut(label.value, address.value);
    if (entry) save(entry);
    else { note.textContent = "Enter an HTTP or HTTPS address without login details."; address.focus(); }
  }, "secondary");
  for (const input of [label,address]) input.onkeydown = e => {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); submit.click(); }
  };
  body.append(label, address, note, submit);
  if (activeTab()?.url) body.append(button("Use current page", () => fill(activeTab()), "side-link", "globe"));
  if (overrides[index]) body.append(button("Restore " + originalPins[index].label, () => save(null), "side-link", "rotate-cw"));
  body.append(button("Cancel", () => shortcutSettings(), "side-link", "x"));
  label.focus();
  label.select();
}

// Handle explicit local searches before invoking either native search provider.
function searchLocal(raw) {
  const parsed = SidebarTools.localQuery(raw);
  if (!parsed) return false;
  if (parsed.kind === "tabs") showTabLibrary(parsed.query);
  else if (parsed.kind === "find") findAcross(parsed.query);
  else if (parsed.kind === "recent") showRecent("recent",parsed.query);
  else if (state.privateMode) modal("Private window").append(element("p", "That collection is unavailable here. Your search stayed on this device."));
  else if (parsed.kind === "closed") showRecent("closed",parsed.query);
  else if (parsed.kind === "notes") pageNotes(parsed.query);
  else if (parsed.kind === "saved") showBookmarks(parsed.query);
  else showReadingList(null, parsed.query);
  return true;
}

function localSearchHelp() {
  const body = modal("Search on this device");
  body.append(element("p", "Type a shortcut followed by keywords in the address bar or the new tab search box. These searches stay in Ordinal."));
  body.append(button("@tabs   Open tabs", () => showTabLibrary(), "side-link", "globe"));
  body.append(button("@find   Text in open pages", () => findAcross(), "side-link", "search"));
  body.append(button("@recent   Recently used tabs", () => showRecent(), "side-link", "clock-3"));
  if (!state.privateMode) body.append(
    button("@closed   Recently closed", () => showRecent("closed"), "side-link", "clock-3"),
    button("@notes   Page notes", () => pageNotes(), "side-link", "book"),
    button("@saved   Bookmarks", () => showBookmarks(), "side-link", "bookmark"),
    button("@read   Reading list", () => showReadingList(), "side-link", "book"));
}
