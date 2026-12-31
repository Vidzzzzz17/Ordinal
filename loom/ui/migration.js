// Parse data only. Never render a supplied HTML document or resolve icons.
const Migration = (() => {
  const api = typeof module !== "undefined" ? require("./spaces-data.js") : window.OrdinalSpaces;
  const limit = 2000;
  const entities = { amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:" " };
  function decode(s) {
    return s.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (_,token) => {
      const key = token.toLowerCase();
      if (key[0] !== "#") return entities[key];
      const n = key[1] === "x" ? parseInt(key.slice(2),16) : Number(key.slice(1));
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
    });
  }
  function parse(text, existing = []) {
    if (typeof text !== "string" || text.length > 6000000) throw Error("Choose an export under 6 MB.");
    text = text.trim();
    const seen = new Set((Array.isArray(existing) ? existing : []).map(b => api.safePage(b?.url)));
    const items = [];
    let duplicate = 0, skipped = 0, overflow = 0, format;
    function add(raw, title, folder) {
      const url = api.safePage(raw);
      if (!url) { skipped++; return; }
      if (seen.has(url)) { duplicate++; return; }
      if (items.length >= limit) { overflow++; return; }
      seen.add(url);
      items.push({url, title:api.label(title,180) || new URL(url).hostname, folder:api.label(folder,180)});
    }
    if (text.startsWith("{")) {
      format = "Chromium bookmarks";
      let roots;
      try { roots = JSON.parse(text).roots; } catch {}
      if (!roots || typeof roots !== "object" || Array.isArray(roots)) throw Error("Choose a Chromium Bookmarks file or a bookmark HTML export.");
      const visit = (node, path, depth) => {
        if (!node || depth > 40) { skipped++; return; }
        if (node.type === "url") add(node.url, node.name, path);
        else if (Array.isArray(node.children)) {
          const folder = [path,api.label(node.name,80)].filter(Boolean).join(" / ").slice(0,180);
          for (const child of node.children) visit(child, folder, depth+1);
        }
      };
      for (const node of Object.values(roots)) visit(node,"",0);
    } else if (/^</.test(text) && /NETSCAPE-Bookmark-File-1|<dl\b|<dt\b/i.test(text)) {
      format = "Browser bookmarks";
      const stack = [];
      let next = "", item = null;
      // Tokenize bounded input in a single pass, including multiline Safari exports.
      const tokens = /<[^>]*>|[^<]+/g;
      for (const [token] of text.matchAll(tokens)) {
        if (token[0] !== "<") {
          if (item && item.title.length < 1024) item.title += token.slice(0,1024);
        } else if (/^<h3\b/i.test(token)) item = { heading:true, title:"" };
        else if (/^<\/h3\s*>/i.test(token) && item?.heading) {
          next = api.label(decode(item.title), 100); item = null;
        } else if (/^<dl\b/i.test(token)) { stack.push(next); next = ""; }
        else if (/^<\/dl\s*>/i.test(token)) stack.pop();
        else if (/^<a\s/i.test(token)) {
          const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(token);
          item = {url:decode(href?.[1] ?? href?.[2] ?? href?.[3] ?? ""), title:""};
        } else if (/^<\/a\s*>/i.test(token) && item && !item.heading) {
          add(item.url, decode(item.title), stack.slice(0,40).filter(Boolean).join(" / "));
          item = null;
        }
      }
    } else if (/^\s*(?:[-*+]\s+)?\[.+\]\(/m.test(text)) {
      format = "Arc or Markdown";
      const markdown = api.arcMarkdown(text);
      skipped += markdown.omitted;
      for (const group of markdown.groups) for (const link of group.links) add(link.url, link.title, group.name);
    } else {
      format = "Tab list";
      for (const line of text.split(/\r?\n/)) {
        const entry = line.trim();
        if (!entry) continue;
        const split = entry.indexOf(" | ");
        add(split < 0 ? entry : entry.slice(0,split), split < 0 ? "" : entry.slice(split+3), "");
      }
    }
    return { format, items, duplicate, skipped, overflow };
  }
  function exportHTML(items) {
    const escape = str => str.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
    const output = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', '<TITLE>Ordinal bookmarks</TITLE>', '<H1>Ordinal bookmarks</H1>', '<DL><p>'];
    const folders = new Map();
    for (const row of items) {
      const url = api.safePage(row.url);
      if (!url) continue;
      const folder = api.label(row.folder,180);
      if (!folders.has(folder)) folders.set(folder,[]);
      folders.get(folder).push('<DT><A HREF="' + escape(url) + '">' + escape(api.label(row.title,180) || url) + '</A>');
    }
    for (const [folder,links] of folders) {
      if (folder) output.push("<DT><H3>"+escape(folder)+"</H3>","<DL><p>");
      for (const link of links) output.push(link);
      if (folder) output.push("</DL><p>");
    }
    output.push("</DL><p>");
    return output.join("\n");
  }
  return { parse, exportHTML, limit };
})();
if (typeof module !== "undefined") module.exports = Migration;

function migrationHome() {
  if (state.privateMode) return;
  const body = modal("Import from another browser");
  const note = element("p", "Import bookmarks in a few clicks, then review exactly what will be saved.");
  note.setAttribute("role","status");
  function inspect(text) {
    try { reviewOrExplain(Migration.parse(text, state.bookmarks)); }
    catch (e) { note.textContent = e.message; }
  }
  function reviewOrExplain(plan, source) {
    if (plan?.items?.length) reviewMigration({...plan, source});
    else note.textContent = "No new web links. " + (plan?.duplicate || 0) + " duplicates and " +
      (plan?.skipped || 0) + " unsupported entries.";
  }
  if (window.loom) {
    const profiles = element("div");
    const scan = button("Find installed browsers", async () => {
      scan.disabled = true;
      profiles.replaceChildren();
      note.textContent = "Finding bookmark files on this device…";
      const result = await spacesFile("bookmarks-profiles").catch(() => ({error:"Couldn’t find browser profiles."}));
      scan.disabled = false;
      if (!scan.isConnected || $("modal-backdrop").hidden) return;
      if (result?.error) { note.textContent = result.error; return; }
      if (!result?.supported) {
        note.textContent = "Automatic browser discovery is available on Windows. Choose a bookmark export below.";
        return;
      }
      if (!result.profiles?.length) {
        note.textContent = "No supported Chrome, Edge, Brave, Vivaldi, Chromium or Opera profile was found. Choose an export below.";
        return;
      }
      note.textContent = result.profiles.length + " bookmark profile(s) found." +
        (result.limited ? " The first 128 are shown." : "") + " Choose one to preview. Nothing has been imported.";
      const source = element("select", "", "config-input");
      source.setAttribute("aria-label","Browser profile to import");
      for (const row of result.profiles) source.append(new Option(row.label +
        (row.size > 6000000 ? " (over 6 MB)" : ""), row.id));
      const preview = button("Preview bookmarks", async () => {
        if (!source.value) return;
        preview.disabled = true;
        scan.disabled = true;
        source.disabled = true;
        note.textContent = "Preparing a bookmark preview…";
        const selected = source.value;
        const result = await spacesFile("bookmarks-profile-preview",selected).catch(() => ({error:"Couldn’t open bookmarks."}));
        preview.disabled = false;
        scan.disabled = false;
        source.disabled = false;
        if (!preview.isConnected || $("modal-backdrop").hidden) return;
        if (result?.error) note.textContent = result.error;
        else reviewOrExplain(result.plan,result.source);
      }, "secondary");
      profiles.append(source, preview);
    }, "side-link", "download");
    body.append(note, scan, profiles);
  } else body.append(note);
  const pick = button("Choose export file", async () => {
    pick.disabled = true;
    const result = await spacesFile("bookmarks-open").catch(() => ({error:"Couldn’t read this file."}));
    pick.disabled = false;
    if (!pick.isConnected || $("modal-backdrop").hidden || result?.canceled) return;
    if (result?.error) note.textContent = result.error;
    else inspect(result?.text);
  }, "secondary");
  const paste = element("textarea", "", "config-input");
  paste.placeholder = "Paste links, one per line";
  paste.setAttribute("aria-label",paste.placeholder);
  paste.spellcheck = false;
  paste.maxLength = 256000;
  paste.rows = 4;
  body.append(element("p", "Or export bookmarks as HTML from Chrome, Edge, Brave, Firefox or Safari."),
    pick, element("p", "Also accepts Chromium Bookmarks JSON, Arc Markdown and OneTab text. Files and previews stay on this device. No cookies, passwords or history are read or transferred."),
    paste, button("Preview pasted links", () => inspect(paste.value), "side-link", "paperclip"));
  if (state.bookmarks.length) body.append(button("Export bookmarks to HTML", async () => {
    const result = await spacesFile("bookmarks-save",Migration.exportHTML(state.bookmarks)).catch(() => ({error:"Couldn’t save bookmarks."}));
    if (result?.ok) note.textContent = "Saved bookmark titles, links and folder names.";
    else if (result?.error) note.textContent = result.error;
  }, "side-link", "download"));
}

function folderMenu(items, redraw) {
  const folder = element("select", "", "config-input");
  folder.setAttribute("aria-label", "Bookmark folder");
  folder.append(new Option("All folders",""));
  const names = new Set(items.map(b => b.folder || ""));
  folder.hidden = names.size < 2 && names.has("");
  for (const name of names) folder.append(new Option(name || "Unfiled", "f"+name));
  folder.onchange = redraw;
  return folder;
}

function reviewMigration(plan, selected = new Set(plan.items)) {
  if (state.privateMode) return;
  const body = modal("Review import");
  const query = element("input", "", "config-input");
  query.type = "search";
  query.placeholder = "Filter titles, folders and addresses";
  query.setAttribute("aria-label",query.placeholder);
  let page = 0, visible = [], saving = false;
  const size = 32;
  const folder = folderMenu(plan.items, reset);
  const summary = element("small", (plan.source ? plan.source + " · " : "") + plan.format + " · " + plan.duplicate + " duplicates · " + plan.skipped + " unsupported" +
    (plan.overflow ? " · " + plan.overflow + " over the limit. Import again after saving this batch." : ""));
  const status = element("p");
  status.setAttribute("role","status");
  const rows = element("div", "", "transfer-rows");
  const actions = element("div","","transfer-actions");
  const pages = element("div","","transfer-actions");
  const back = button("Previous", () => { page--; draw(); }, "list-filter");
  const more = button("Next", () => { page++; draw(); }, "list-filter");
  const progress = element("small");
  pages.append(back,progress,more);
  actions.append(button("Select matches", () => { for (const item of visible) selected.add(item); draw(); }, "list-filter"),
    button("Clear all", () => { selected.clear(); draw(); }, "list-filter"));
  const add = button("Import bookmarks", async () => {
    if (state.privateMode || saving || !selected.size) return;
    saving = true;
    const controls = [...body.querySelectorAll("button,input,select")];
    const disabled = controls.map(control=>control.disabled);
    for (const control of controls) control.disabled = true;
    status.textContent = "Saving " + selected.size + " selected bookmarks…";
    const result = await spacesFile("bookmarks-import",plan.items.filter(i => selected.has(i)))
      .catch(() => ({error:"Couldn’t save bookmarks."}));
    if (!add.isConnected || $("modal-backdrop").hidden) return;
    if (!Number.isInteger(result?.count)) {
      saving = false;
      for (let i=0;i<controls.length;i++) controls[i].disabled = disabled[i];
      status.textContent = result?.error || "Couldn’t import bookmarks.";
      add.disabled = !selected.size;
      return;
    }
    const done = modal("Import complete");
    done.append(element("p", result.count + " new bookmarks saved. No pages were opened."),
      button("View bookmarks", () => showBookmarks(), "secondary"),
      button("Import another file", migrationHome, "side-link", "plus"));
  }, "secondary");
  const space = button("Save as a Space", () => {
    const links = plan.items.filter(item => selected.has(item));
    if (!links.length || links.length > 50) return;
    const panel = modal("Save as a Space");
    const field = element("input", "", "config-input");
    field.value = links[0].folder?.slice(0,64) || "Imported pages";
    field.maxLength = 64;
    field.setAttribute("aria-label","Space name");
    const info = element("p", "Save " + links.length + " links together. Bookmarks remain unchanged.");
    panel.append(field, info, button("Create Space", () => {
      if (state.privateMode) return;
      try {
        const api = window.OrdinalSpaces;
        api.write(localStorage,api.addGroups(api.read(localStorage),[{name:field.value,links}]));
        showSpaces();
      } catch (e) { info.textContent = e.message; }
    }, "secondary"), button("Back to review", () => reviewMigration(plan, selected), "side-link", "arrow-left"));
  }, "side-link", "panels-top-left");
  function update() {
    status.textContent = selected.size + " selected in all folders · " + visible.length + " matching";
    add.disabled = saving || !selected.size;
    space.disabled = saving || !selected.size || selected.size > 50;
    space.title = "Save up to 50 pages together";
  }
  function draw() {
    rows.replaceChildren();
    const num = Math.ceil(visible.length / size);
    pages.hidden = num < 2;
    progress.textContent = num ? (page+1) + " / " + num : "No matching bookmarks";
    back.disabled = !page; more.disabled = page >= num-1;
    for (const item of visible.slice(page*size, (page+1)*size)) {
      const row = element("label", "", "bookmark-link");
      const checkbox = element("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(item);
      checkbox.onchange = () => { if (checkbox.checked) selected.add(item); else selected.delete(item); update(); };
      row.append(checkbox, document.createTextNode(" " + item.title),
        element("small", [item.folder,item.url].filter(Boolean).join(" · ")));
      rows.append(row);
    }
    rows.scrollTop = 0;
    update();
  }
  function reset() {
    page = 0;
    visible = ReadingList.matches(plan.items,query.value,"all").filter(i => !folder.value || folder.value === "f"+i.folder);
    draw();
  }
  query.oninput = reset;
  body.append(summary, query, folder, actions, status, rows, pages, add, space, button("Cancel",migrationHome,"side-link","x"));
  reset();
}
