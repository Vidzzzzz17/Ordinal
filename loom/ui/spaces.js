let receiveSpacesFile;
window.loomSpacesFile = (result) => receiveSpacesFile?.(result);

async function spacesFile(action, payload) {
  if (state.privateMode) return { error: "Spaces is unavailable in private browsing." };
  if (window.loom) return window.loom.call(action, payload);
  if (window.LoomAndroid) {
    if (receiveSpacesFile) return { error: "Finish the open file picker first." };
    return new Promise((resolve) => {
      receiveSpacesFile = (result) => {
        receiveSpacesFile = undefined;
        resolve(result);
      };
      try {
        window.LoomAndroid.call(action, JSON.stringify(payload ?? null));
      } catch {
        receiveSpacesFile = undefined;
        resolve({ error: "Could not open the file picker." });
      }
    });
  }
  return { error: "Use the installed Ordinal app to open or save files." };
}

function showSpaces() {
  if (state.privateMode) return;
  const api = window.OrdinalSpaces;
  const toolbar = (title, children) => {
    const body = modal(title);
    body.append(...children);
    return body;
  };
  const action = (text, run) => button(text, run, "secondary");
  const read = () => api.read(localStorage);
  function save(change, next) {
    if (state.privateMode) return;
    try {
      api.write(localStorage, change(read()));
      next();
    } catch (error) {
      toast(error instanceof Error && !(error instanceof DOMException) ? error.message : "Could not save Spaces on this device.");
    }
  }
  function openLink(url) {
    if (state.privateMode) return;
    const alreadyOpen = state.tabs.find((tab) => api.safePage(tab.url) === url);
    closeModal();
    if (alreadyOpen) call("select", alreadyOpen.id);
    else call("new", url);
  }
  async function exportBackup() {
    try {
      const groups = read();
      if (!groups.length) return toast("No Spaces to back up.");
      const result = await spacesFile("spaces-save", api.backupMarkdown(groups));
      if (result?.error) toast(result.error);
      if (result?.ok) toast("Spaces backup saved.");
    } catch { toast("Could not save Spaces backup."); }
  }
  function find() {
    const query = element("input", null, "config-input");
    query.type = "search";
    query.placeholder = "Search saved titles, addresses, or Space names";
    query.setAttribute("aria-label", "Search saved pages");
    const matches = element("div");
    matches.setAttribute("aria-live", "polite");
    const body = toolbar("Search saved pages", [query, action("Back to Spaces", list), matches]);
    query.oninput = () => {
      const value = query.value.trim();
      matches.replaceChildren();
      if (!value) return;
      let found;
      try { found = api.searchLinks(read(), value); }
      catch { return toast("Saved Spaces could not be opened."); }
      if (!found.length) matches.append(element("p", "No saved pages match."));
      for (const match of found.slice(0, 60)) {
        const row = button(match.title, () => openLink(match.url), "bookmark-link");
        row.append(element("small", match.space + " · " + match.url));
        matches.append(row);
      }
      if (found.length > 60) matches.append(element("p", "Showing 60 results. Narrow the search to see more."));
    };
    body.querySelector("input").focus();
  }
  function list() {
    if (state.privateMode) return;
    const body = toolbar("Spaces", [
      element("p", "Keep related pages together. Spaces stay on this device and share your regular browser session."),
    ]);
    let groups;
    try { groups = read(); }
    catch { body.append(element("p", "Saved Spaces could not be opened.")); return; }
    if (!groups.length) body.append(element("p", "Create a Space or import your Arc links to get started."));
    for (const group of groups) {
      const row = button(group.name, () => detail(group.name), "bookmark-link");
      row.append(element("small", group.links.length + (group.links.length === 1 ? " saved page" : " saved pages")));
      body.append(row);
    }
    body.append(action("New Space", create), action("Save open tabs", saveOpenTabs), action("Import Arc links", importArc));
    body.append(action("Import from another browser", migrationHome), action("Research desk", () => researchDesk()));
    if (groups.length) body.append(action("Search saved pages", find), action("Export Spaces", exportBackup));
  }
  function saveOpenTabs() {
    if (state.privateMode) return;
    const tabs = api.openTabPages(state.tabs);
    if (!tabs.length) return toast("There are no web pages to save.");
    const name = element("input", null, "config-input");
    name.maxLength = 64;
    name.placeholder = "Space name";
    name.setAttribute("aria-label", "Space name");
    let groups;
    try { groups = read(); }
    catch { return toast("Saved Spaces could not be opened."); }
    const destination = element("select", null, "config-input");
    destination.setAttribute("aria-label", "Save tabs to");
    const addOption = (text, value) => {
      const option = element("option", text);
      option.value = value;
      destination.append(option);
    };
    addOption("New Space", "");
    for (const group of groups) addOption(group.name, group.name);
    destination.onchange = () => {
      name.hidden = name.disabled = !!destination.value;
    };
    const body = toolbar("Save open tabs", [
      element("p", "Choose a new or existing Space, then select pages. Only links and titles are saved on this device."),
      destination,
      name,
    ]);
    const fields = tabs.map((tab) => {
      const row = element("label", null, "bookmark-link");
      const pick = element("input");
      pick.type = "checkbox";
      row.append(pick, document.createTextNode(" " + tab.title), element("small", tab.url));
      body.append(row);
      return pick;
    });
    body.append(
      action(tabs.length > api.MAX_LINKS ? "Select first 50 pages" : "Select all pages", () => {
        fields.forEach((field, i) => { field.checked = i < api.MAX_LINKS; });
      }),
      action("Save selected pages", () => {
        const picked = tabs.filter((_, i) => fields[i].checked);
        const target = destination.value;
        save((groups) => {
          const links = api.confirmOpenTabPages(picked, state.tabs);
          return target ? api.appendToSpace(groups, target, links)
            : api.addGroups(groups, [{ name: name.value, links }]);
        }, target ? () => detail(target) : list);
      }),
      action("Back to Spaces", list),
    );
    name.focus();
  }
  function create() {
    const name = element("input", null, "config-input");
    name.maxLength = 64;
    name.placeholder = "Space name";
    name.setAttribute("aria-label", "Space name");
    const submit = () => save((groups) => api.addGroups(groups, [{ name: name.value, links: [] }]), list);
    name.onkeydown = (event) => { if (event.key === "Enter") submit(); };
    toolbar("New Space", [name, action("Create Space", submit), action("Back to Spaces", list)]);
    name.focus();
  }
  function rename(name) {
    const field = element("input", null, "config-input");
    field.value = name;
    field.maxLength = 64;
    field.setAttribute("aria-label", "New Space name");
    const submit = () => {
      const next = api.label(field.value, 64);
      save((groups) => api.renameGroup(groups, name, next), () => detail(next));
    };
    field.onkeydown = (event) => { if (event.key === "Enter") submit(); };
    toolbar("Rename Space", [field, action("Save name", submit), action("Cancel rename", () => detail(name))]);
    field.select();
    field.focus();
  }
  function reviewOpen(name, links) {
    if (state.privateMode) return;
    const limit = api.MAX_OPEN_SELECTION;
    const currentUrls = new Set(api.openTabPages(state.tabs).map((t) => t.url));
    const body = toolbar("Open saved pages", [
      element("p", "Choose up to " + limit + " pages. Ordinal won’t duplicate tabs already open in this window."),
    ]);
    const status = element("p");
    status.setAttribute("role", "status");
    body.append(status);
    let submit;
    function update() {
      const count = fields.filter((field) => field.checked).length;
      status.textContent = count + " of " + limit + " selected";
      submit.disabled = !count || count > limit;
      for (const field of fields)
        field.disabled = !field.checked && count >= limit;
    }
    const fields = links.map((link) => {
      const row = element("label", null, "bookmark-link");
      const field = element("input");
      field.type = "checkbox";
      field.onchange = update;
      row.append(field, document.createTextNode(" " + link.title),
        element("small", link.url + (currentUrls.has(link.url) ? " · Already open" : "")));
      body.append(row);
      return field;
    });
    submit = action("Open selected pages", async () => {
      if (state.privateMode || submit.disabled) return;
      let plan;
      try {
        const current = read().find((group) => group.name === name);
        plan = api.planSpaceOpen(current, links.filter((_, i) => fields[i].checked).map((link) => link.url), state.tabs);
      } catch (error) { return toast(error.message); }
      submit.disabled = true;
      closeModal();
      try {
        if (plan.newUrls.length) {
          for (const url of plan.newUrls) await call("new", url);
        } else if (plan.existingIds.length) {
          await call("select", plan.existingIds[0]);
        }
      } catch {
        toast("Couldn’t open every selected page.");
      }
    });
    body.append(submit, action("Back to Space", () => detail(name)));
    update();
    fields[0]?.focus();
  }
  function copyPage(from, link) {
    if (state.privateMode) return;
    let groups;
    try { groups = read(); }
    catch { return toast("Saved Spaces could not be opened."); }
    const targets = groups.filter((group) => group.name !== from);
    if (!targets.length) return toast("Create another Space first.");
    const destination = element("select", null, "config-input");
    destination.setAttribute("aria-label", "Copy page to");
    for (const group of targets) {
      const option = element("option", group.name);
      option.value = group.name;
      destination.append(option);
    }
    toolbar("Copy saved page", [
      element("p", link.title + " · " + link.url),
      element("p", "Choose another Space. The original stays saved; no pages open or upload."),
      destination,
      action("Copy page", () => save((current) => api.copySavedPage(current, from, destination.value, link.url), () => detail(from))),
      action("Cancel copy", () => detail(from)),
    ]);
    destination.focus();
  }
  function detail(name) {
    const group = read().find((g) => g.name === name);
    if (!group) return list();
    const body = toolbar(group.name, [action("Back to Spaces", list), action("Rename Space", () => rename(name))]);
    function change(transform) {
      save((groups) => groups.map((entry) => entry.name === name ? { name, links: transform(entry.links) } : entry), () => detail(name));
    }
    const t = activeTab();
    const url = api.safePage(t?.url);
    if (url) {
      const capture = action("Save current page", () => {
        const current = activeTab();
        if (current?.id !== t.id || api.safePage(current.url) !== url)
          return toast("Your active page changed. Reopen this Space to save it.");
        change((links) => {
          if (links.some((link) => link.url === url)) throw new Error("This page is already saved here.");
          if (links.length >= api.MAX_LINKS) throw new Error("This Space already has 50 pages.");
          return api.cleanLinks([...links, { url, title: t.title }]);
        });
      });
      capture.title = "Save " + url;
      body.append(capture);
    }
    if (!group.links.length) body.append(element("p", "No saved pages yet."));
    else body.append(action("Open saved pages", () => reviewOpen(name, group.links)));
    for (const link of group.links) {
      const row = element("div", null, "prompt-row");
      const open = button(link.title, () => openLink(link.url), "bookmark-link");
      open.append(element("small", link.url));
      const remove = button("", () => change((links) => links.filter((l) => l.url !== link.url)), "", "x");
      remove.setAttribute("aria-label", "Remove " + link.title + " from Space");
      const copy = action("Copy", () => copyPage(name, link));
      copy.setAttribute("aria-label", "Copy " + link.title + " to another Space");
      row.append(open, copy, remove);
      body.append(row);
    }
    const removeSpace = action("Remove Space", () => {
      removeSpace.textContent = "Confirm removing Space and saved links";
      removeSpace.onclick = () => save((groups) => groups.filter((entry) => entry.name !== name), list);
    });
    body.append(removeSpace);
  }
  function importArc() {
    const text = element("textarea", null, "config-input");
    text.rows = 5;
    text.maxLength = api.MAX_BACKUP + 1;
    text.placeholder = "Paste your Arc Data Export.md";
    text.setAttribute("aria-label", text.placeholder);
    const importer = toolbar("Import Arc links", [
      element("p", "Choose an Arc export or Ordinal Spaces backup, or paste its contents. Only saved web links and their Spaces are imported. Nothing opens or uploads."),
      text,
      action("Choose Markdown file", async () => {
        try {
          const result = await spacesFile("spaces-open");
          if (!importer.contains(text)) return;
          if (result?.error) return toast(result.error);
          if (typeof result?.text === "string") text.value = result.text;
        } catch { toast("Could not open Markdown file."); }
      }),
      action("Preview import", () => {
        try {
          const parsed = api.arcMarkdown(text.value);
          if (!parsed.groups.length) return toast("No supported Markdown web links found.");
          const preview = toolbar("Review Arc import", [
            element("p", "Review your new Spaces before saving. No existing Spaces will be replaced."),
          ]);
          for (const group of parsed.groups) {
            const sample = element("p", group.name + " · " + group.links.length + (group.links.length === 1 ? " page" : " pages"));
            preview.append(sample);
          }
          if (parsed.omitted) preview.append(element("p", parsed.omitted + " entries skipped (unsupported, invalid, or over the import limit)."));
          preview.append(
            action("Save imported Spaces", () => save((groups) => api.addGroups(groups, parsed.groups), list)),
            action("Back to Spaces", list),
          );
        } catch (error) { toast(error.message); }
      }),
      action("Back to Spaces", list),
    ]);
    text.focus();
  }
  list();
}
