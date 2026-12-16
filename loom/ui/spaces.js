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
    body.append(action("New Space", create), action("Import Arc links", importArc));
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
  function detail(name) {
    const group = read().find((g) => g.name === name);
    if (!group) return list();
    const body = toolbar(group.name, [action("Back to Spaces", list)]);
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
    for (const link of group.links) {
      const row = element("div", null, "prompt-row");
      const open = button(link.title, () => {
        if (state.privateMode) return;
        closeModal();
        call("new", link.url);
      }, "bookmark-link");
      open.append(element("small", link.url));
      const remove = button("", () => change((links) => links.filter((l) => l.url !== link.url)), "", "x");
      remove.setAttribute("aria-label", "Remove " + link.title + " from Space");
      row.append(open, remove);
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
    text.maxLength = api.MAX_MARKDOWN + 1;
    text.placeholder = "Paste your Arc Data Export.md";
    text.setAttribute("aria-label", text.placeholder);
    toolbar("Import Arc links", [
      element("p", "In Arc, open Settings → Advanced → Export Spaces and tabs. Open the Markdown file and paste its contents here. Only web links are imported; nothing opens or uploads."),
      text,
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
          if (parsed.omitted) preview.append(element("p", parsed.omitted + " links skipped (invalid or over the import limit)."));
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
