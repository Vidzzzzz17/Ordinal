function tabActions(id = state.active) {
  const tab = state.tabs.find(t => t.id === id);
  if (!tab) return;
  const body = modal("Tab options");
  const name = element("div", tab.title || "New tab", "page-identity");
  if (ReadingList.page(tab)) name.append(element("small", new URL(tab.url).hostname));
  body.append(name);
  const command = (label, action, iconName) =>
    button(label, () => { closeModal(); call(action, id); }, "side-link", iconName);
  body.append(command(tab.pinned ? "Unpin tab" : "Pin tab", "pin", "pin"));
  body.append(button("Rename, group or move", () => organizeTabs(id), "side-link", "panels-top-left"));
  if (tab.url) {
    if (!state.privateMode && Desk.ready(tab)) body.append(button("Peek at page text", () => peekTab(tab), "side-link", "reader"));
    if (window.loom) body.append(command(tab.muted ? "Unmute tab" : "Mute tab", "mute", tab.muted ? "volume" : "muted"));
    if (TabTools.candidates(state,"sleep").some(t=>t.id===id)) body.append(button("Sleep tab",()=>reviewTabs("sleep",id),"side-link","moon"));
    body.append(button("Duplicate tab", () => { closeModal(); call("new", tab.url); }, "side-link", "copy"));
    if (!state.privateMode) body.append(button("Page note", () => editNote(tab), "side-link", "book"));
    if (!state.privateMode) body.append(button("Research this page", () => researchDesk([id]), "side-link", "reader"));
    if (!state.privateMode) body.append(button("Add to sidebar", () => shortcutSettings(tab), "side-link", "panels-top-left"));
    if (!state.privateMode) body.append(button("Read later", () => showReadingList(tab), "side-link", "book"));
    if (window.loom && id === state.active) body.append(button("Reader view", showReader, "side-link", "reader"));
    if (id !== state.active && activeTab()?.url) body.append(command("Split with current tab", "split", "panel-left"));
  }
  body.append(command("Close tab", "closeTab", "x"));
}

function showReadingList(saveTab, initial = "") {
  if (state.privateMode) return;
  const body = modal("Reading list");
  const status = element("small", "", "list-note");
  status.setAttribute("role", "status");
  const query = element("input", "", "config-input");
  query.placeholder = "Search saved titles and addresses";
  query.setAttribute("aria-label", query.placeholder);
  query.type = "search";
  query.value = initial;
  const controls = element("div", "", "list-filters");
  const rows = element("div", "", "reading-rows");
  const current = ReadingList.page(activeTab());
  let filter = "all";
  let store;
  const trouble = () => { status.textContent = "Couldn’t access your reading list. Check available storage."; };
  const save = button("Save this page", () => {
    try {
      status.textContent = store.update("save", current);
      query.value = "";
      filter = "all";
      redraw();
    } catch { trouble(); }
  }, "side-link", "plus");
  save.hidden = true;
  for (const [key, label] of [["all", "All"], ["unread", "Unread"], ["read", "Read"]]) {
    const option = button(label, () => { filter = key; redraw(); }, "list-filter");
    option.dataset.filter = key;
    controls.append(option);
  }
  body.append(query, controls, save, status, rows);
  function redraw() {
    try {
      const items = store.list();
      save.hidden = !current || items.some(item => item.url === current.url);
      for (const option of controls.children)
        option.setAttribute("aria-pressed", String(option.dataset.filter === filter));
      rows.replaceChildren();
      const matches = ReadingList.matches(items, query.value, filter);
      if (!items.length) {
        rows.append(companion("miso", "Miso reading"), element("p", "Save a page to pick it up later. Titles and links stay on this device."));
      } else if (!matches.length) rows.append(element("p", "No pages match this view."));
      for (const item of matches) {
        const row = element("div", "", "reading-row");
        const open = button(item.title, () => {
          closeModal();
          const existing = state.tabs.find(t => t.url === item.url);
          if (existing) call("select", existing.id);
          else call("new", item.url);
        }, "bookmark-link");
        open.title = item.url;
        open.append(element("small", new URL(item.url).hostname));
        function control(label, action, glyph) {
          const b = button("", () => {
            try { status.textContent = store.update(action, item); redraw(); }
            catch { trouble(); }
          }, "list-action", glyph);
          b.title = label;
          b.setAttribute("aria-label", label + " · " + item.title);
          return b;
        }
        const toggle = control(item.read ? "Mark unread" : "Mark read", "toggle", "check");
        toggle.setAttribute("aria-pressed", String(item.read));
        row.append(open, toggle, control("Remove", "remove", "x"));
        rows.append(row);
      }
    } catch { trouble(); }
  }
  try {
    store = ReadingList.open(localStorage, state.privateMode);
    if (saveTab?.url) status.textContent = store.update("save", saveTab);
    else status.textContent = "Links only · Saved on this device";
    redraw();
  } catch { trouble(); }
  query.oninput = redraw;
  query.focus();
}

async function sessionSettings() {
  if (!window.loom || state.privateMode || !state.recovery) return;
  const body = modal("Session recovery");
  const info = state.recovery;
  const note = element("p", info.error || (info.enabled ?
    "On · Your last window is stored on this PC. Turning recovery off deletes it." :
    "Off · Save up to 50 open tab titles and full addresses with Windows protected storage. Private windows are excluded."));
  body.append(note);
  const enabled = info.enabled || !!info.error;
  const toggle = button(enabled ? "Turn off and delete session" : "Remember open tabs", async () => {
    toggle.disabled = true;
    try {
      const result = await call(enabled ? "session-disable" : "session-enable", true);
      if (!toggle.isConnected || $("modal-backdrop").hidden) return;
      if (result?.error) { note.textContent = result.error; toggle.disabled = false; return; }
      sessionSettings();
    } catch { note.textContent = "Couldn’t change recovery settings."; toggle.disabled = false; }
  }, "side-link", enabled ? "x" : "clock-3");
  body.append(toggle);
  if (info.count) {
    const previous = await call("session-preview");
    if (!toggle.isConnected || !previous?.tabs?.length) return;
    body.append(element("h3", "Previous window"), element("p", "Only the active page and its split partner load immediately. Other pages load when selected."));
    const review = element("details", "", "session-review");
    review.append(element("summary", "Review " + previous.tabs.length + " saved tabs"));
    previous.tabs.forEach((tab, i) => {
      const item = element("div", tab.title || tab.url, "page-identity");
      item.append(element("small", [i === previous.active && "Active", tab.pinned && "Pinned", tab.muted && "Muted", tab.url].filter(Boolean).join(" · ")));
      review.append(item);
    });
    body.append(review,
      button("Restore previous window", () => { closeModal(); call("session-restore"); }, "secondary"),
      button("Discard previous window", async () => { await call("session-discard"); if (toggle.isConnected && !$("modal-backdrop").hidden) sessionSettings(); }, "side-link", "x"));
  }
}

async function showReader() {
  const tab = activeTab();
  if (!window.loom || !tab?.url) return;
  const body = modal("Reader view");
  const placeholder = element("p", "Looking for article text…");
  body.append(placeholder);
  let result;
  try { result = await call("reader", tab.id); } catch {}
  if (!placeholder.isConnected || $("modal-backdrop").hidden) return;
  if (state.active !== tab.id || activeTab()?.url !== tab.url) {
    placeholder.textContent = "The page changed. Open Reader view again.";
    return;
  }
  if (!result?.blocks) {
    placeholder.textContent = result?.error || "This page couldn’t be read.";
    return;
  }
  const panel = body.closest(".modal");
  panel.classList.add("reader-panel");
  const bar = element("div", "", "reader-bar");
  const article = element("article", "", "reader-text");
  const source = element("small", result.origin + " · " + result.minutes + " min read");
  const smaller = button("A−", () => resize(-1), "reader-size");
  const larger = button("A+", () => resize(1), "reader-size");
  smaller.setAttribute("aria-label", "Smaller text");
  larger.setAttribute("aria-label", "Larger text");
  let size = 1;
  function resize(step) {
    size = Math.min(3, Math.max(0, size + step));
    article.dataset.size = String(size);
    smaller.disabled = size === 0;
    larger.disabled = size === 3;
  }
  resize(0);
  bar.append(source, smaller, larger);
  article.append(element("h1", result.title || tab.title));
  for (const block of result.blocks) article.append(element(block.heading ? "h2" : "p", block.text));
  if (result.clipped) article.append(element("small", "Continue reading on the original page."));
  body.replaceChildren(bar, article);
  panel.scrollTop = 0;
}
