function renderPanes(s) {
  const ids = s.panes || [];
  $("pane-bar").hidden = ids.length !== 2;
  $("split").setAttribute("aria-pressed", String(ids.length === 2));
  if (ids.length !== 2) return;
  const fraction=s.splitSize || 50;
  $("split-size").textContent=fraction+"/"+(100-fraction);
  $("pane-first").style.flexGrow=String(fraction);
  $("pane-second").style.flexGrow=String(100-fraction);
  ids.forEach((id, i) => {
    const tab = s.tabs.find((t) => t.id === id),
      btn = $(i ? "pane-second" : "pane-first");
    if (!tab) return;
    let host;
    try {
      host = new URL(tab.url).host;
    } catch {
      host = "Page";
    }
    btn.textContent = i + 1 + "  ·  " + host;
    btn.title = tab.url;
    btn.setAttribute("aria-pressed", String(s.active === id));
    btn.onclick = () => call("select", id);
  });
}
function splitPicker() {
  const body = modal("Split view");
  if (state.panes?.length) {
    const ratios=element("div","","list-filters");
    for(const size of [35,50,65]) {
      const b=button(size+" / "+(100-size),()=>{closeModal();call("split-size",size);},"list-filter");
      b.setAttribute("aria-pressed", String(size===(state.splitSize||50)));
      ratios.append(b);
    }
    body.append(ratios);
    body.append(
      button(
        "Swap panes",
        () => {
          closeModal();
          call("swap");
        },
        "side-link",
        "arrow-right",
      ),
      button(
        "Exit split",
        () => {
          closeModal();
          call("split", "");
        },
        "side-link",
        "x",
      ),
    );
  }
  const others = state.tabs.filter((t) => t.url && t.id !== state.active);
  if (!activeTab()?.url || !others.length) {
    body.append(
      element(
        "p",
        "Open two websites in separate tabs, then choose Split view from either page.",
      ),
    );
    if (!activeTab()?.url && others.length)
      body.append(
        button(
          "Return to " + others.at(-1).title,
          () => {
            closeModal();
            call("select", others.at(-1).id);
          },
          "bookmark-link",
        ),
      );
    if (activeTab()?.url)
      body.append(
        button(
          "New tab",
          () => {
            closeModal();
            newTab();
          },
          "secondary",
        ),
      );
    return;
  }
  body.append(
    element(
      "p",
      phone.matches
        ? "Choose a page to show below the current tab."
        : "Choose a page to show on the right.",
    ),
  );
  for (const t of others) {
    const b = button(
      t.title,
      () => {
        closeModal();
        call("split", t.id);
      },
      "bookmark-link",
    );
    b.append(element("small", t.url));
    body.append(b);
  }
}
function palette() {
  const body = modal("Find or run");
  const input = element("input", null, "config-input"),
    results = element("div", null, "matches");
  input.type = "search";
  input.id = "command-input";
  input.placeholder = "Search tabs, bookmarks and commands";
  input.setAttribute("aria-label", input.placeholder);
  body.append(input, results);
  const items = [
    ...state.tabs.map((t) => [
      t.alias || t.title || t.url,
      () => call("select", t.id),
      "globe",
      "Tab",
      t.url,
    ]),
    ["New tab", newTab, "plus", "Ctrl T"],
    ...((window.loom || isAndroid) ? [["Search with another engine", () => searchOnce(), "search"]] : []),
    ...(!state.privateMode && (window.loom || isAndroid) ? [["Open a batch of links", linkBasket, "globe"]] : []),
    ["Search on this device", localSearchHelp, "search"],
    ["Find across tabs",()=>findAcross(),"search"],
    ["Tab switcher", () => showRecent(), "clock-3", isAndroid?"":"Ctrl Shift E"],
    ...(window.loom ? [["History",showHistory,"clock-3","Ctrl H"]] : []),
    ["Last used tab", jumpBack, "arrow-left", isAndroid?"":"Ctrl Shift Space"],
    ["Memory saver", () => reviewTabs("sleep"), "moon"],
    ["Review duplicate tabs", () => reviewTabs("duplicates"), "copy"],
    ["Organize vertical tabs", () => organizeTabs(), "panels-top-left"],
    ["Tab Library", showTabLibrary, "globe"],
    ["Tab options", () => tabActions(), "ellipsis"],
    [activeTab()?.pinned ? "Unpin tab" : "Pin tab", () => call("pin", state.active), "pin"],
    ...(activeTab()?.url ? [["Duplicate tab", () => call("new", activeTab().url), "copy"]] : []),
    ["Split view", splitPicker, "panel-left"],
    ...(window.loom&&activeTab()?.url?[["Open link alongside this page",openLinkReview,"globe"]]:[]),
    ...(window.loom&&activeTab()?.url&&!state.privateMode?[["Capture visible page",capturePageReview,"image"]]:[]),
    ...((isAndroid || window.loom) && activeTab()?.url ? [
      ["Find in page", openFind, "search", isAndroid ? "" : "Ctrl F"],
      ["Copy clean link", copyCleanLink, "copy"],
      ...(isAndroid ? [["Share clean link", () => reviewLink(true), "arrow-right"]] : []),
    ] : []),
    ...(window.loom && activeTab()?.url ? [
      ["Reader view", showReader, "reader", "Ctrl Shift R"],
      [activeTab()?.muted ? "Unmute tab" : "Mute tab", () => call("mute", state.active), "muted", "Ctrl M"],
      ["Zoom in", () => shortcut("+"), "plus", "Ctrl +"],
      ["Zoom out", () => shortcut("-"), "search", "Ctrl -"],
      ["Reset zoom", () => shortcut("0"), "rotate-cw", "Ctrl 0"],
    ] : []),
    ...(!state.privateMode
      ? [
          ["Ask Ordinal", () => openAI(), "message-circle", "Ctrl J"],
          ["Skills and saved prompts", prompts, "panels-top-left"],
          ["Today and focus timer",openDesk,"clock-3"],
          ["Build a tab brief",()=>buildBrief(),"reader"],
          ["Task Desk",()=>taskDesk(),"panels-top-left"],
          ...(window.loom?[["Downloads",downloadsPanel,"download","Ctrl Shift J"]]:[]),
          ["Spaces", showSpaces, "panels-top-left"],
          ["Research desk", () => researchDesk(), "reader"],
          ...(window.loom||isAndroid?[["Evidence scan",evidenceDesk,"search"]]:[]),
          ...(state.profilesSupported?[["Browser profiles",profilePicker,"panels-top-left"]]:[]),
          ["Page notes", () => pageNotes(), "book"],
          ["Import from another browser", migrationHome, "download"],
          ["Sidebar shortcuts", () => shortcutSettings(), "panels-top-left"],
          ["Bookmarks", () => showBookmarks(), "bookmark"],
          ["Reading list", () => showReadingList(), "book"],
          ...(activeTab()?.url ? [["Read later", () => showReadingList(activeTab()), "book", "Ctrl Shift D"]] : []),
          ...(state.recovery ? [["Session recovery", sessionSettings, "clock-3"]] : []),
          ["Recently closed", () => showRecent("closed"), "clock-3"],
          ["Reopen closed tab", reopen, "clock-3", "Ctrl Shift T"],
          ["Private window", openPrivate, "glasses"],
          ["Wallpaper", appearance, "image"],
          ...state.bookmarks.map((b) => [
            b.title,
            () => call("new", b.url),
            "bookmark",
            "Saved",
            b.url,
          ]),
        ]
      : []),
    ["Privacy and blocking", privacy, "shield-check"],
    ["Settings", settings, "settings"],
  ];
  let index = 0;
  function highlight() {
    Array.from(results.children).forEach((b, i) =>
      b.classList.toggle("chosen", i === index),
    );
    results.children[index]?.scrollIntoView({ block: "nearest" });
  }
  function filter() {
    const q = input.value.trim();
    const choices = items.filter(([title, , , , url]) =>
      (title + " " + (url || "")).toLowerCase().includes(q.toLowerCase()),
    );
    if (q && (window.loom || isAndroid)) choices.push(["Search once using another engine",()=>searchOnce(q),"search"]);
    if (q)
      choices.push([
        "Open or search “" + q + "”",
        () => call("new", q),
        "search",
      ]);
    results.replaceChildren();
    choices.forEach(([label, run, name, hint]) => {
      const b = button(
        "",
        () => {
          closeModal();
          run();
        },
        "side-link",
        name,
      );
      b.append(element("span", label));
      if (hint) b.append(element("kbd", hint));
      results.append(b);
    });
    index = 0;
    highlight();
  }
  input.oninput = filter;
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      results.children[index]?.click();
    }
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      const n = results.children.length;
      index = (index + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      highlight();
    }
  };
  filter();
  input.focus();
}
const recipes = [
  [
    "Make a brief",
    "Summarize the attached material in three points, then list decisions, owners and open questions. Flag anything missing.",
  ],
  [
    "Compare sources",
    "Compare the attached tabs. Where do they agree or conflict? Cite the page for each difference.",
  ],
  [
    "Draft a reply",
    "Draft a short, friendly reply to the attached text. Include one concrete next step.",
  ],
  [
    "Explain the terms",
    "List unfamiliar terms in the attached text and explain each in plain language with an example.",
  ],
  ["Study guide","Make a concise study guide from supplied material, with key concepts and practice questions plus a separate answer key."],
  ["Decision matrix","Compare the options in the supplied material in a table with criteria, evidence, limitations and unknowns."],
  ["Extract tasks","Find actions, suggested owners and deadlines in the supplied material. Do not invent missing dates or claim actions were completed."],
  ["Check understanding","Explain the main argument and assumptions in the supplied text, flag uncertainty, and ask three comprehension questions."],
  ["Rewrite clearly","Rewrite the supplied text for clarity, keeping facts and intent. Return a draft without sending it."],
  ["Code walkthrough","Explain the supplied code or error, identify likely causes, and suggest tests without claiming they have been run."],
];
function savedPrompts() {
  try {
    const saved = JSON.parse(localStorage.getItem("ordinal-prompts"));
    if (Array.isArray(saved))
      return saved.filter(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every((x) => typeof x === "string"),
      );
  } catch {}
  return [];
}
function prompts() {
  if (state.privateMode) return;
  const body = modal("Skills and saved prompts"),
    custom = savedPrompts();
  body.append(
    element(
      "p",
      "Choose a draft. Review it and attach any tabs before you send.",
    ),
  );
  const search=element("input","","config-input");search.id="skill-search";search.type="search";search.placeholder="Find a skill";search.setAttribute("aria-label","Find a skill");
  const rows=element("div");
  body.append(search);
  const picked=activeTab()?.url&&!activeTab()?.loading&&!activeTab()?.sleeping&&!activeTab()?.error&&window.loom?{id:activeTab().id,url:activeTab().url}:null;
  const attach=element("input");attach.type="checkbox";attach.id="skill-attach-current";
  if(picked){
    const option=element("label","","bookmark-link");
    option.append(attach,document.createTextNode(" Include current page when I send"));body.append(option);
  }
  body.append(rows);
  const skillStatus=element("p","");skillStatus.setAttribute("role","status");body.append(skillStatus);
  function save(items) {
    try {
      localStorage.setItem("ordinal-prompts", JSON.stringify(items));
      prompts();
    } catch {
      toast("Could not save prompts on this device.");
    }
  }
  function editPrompt(index = -1, draft = "") {
    const existing = index >= 0 ? custom[index] : null;
    const editor = modal(existing ? "Edit prompt" : "New prompt");
    const name = element("input", null, "config-input");
    const text = element("textarea", null, "config-input");
    name.placeholder = "Name";
    name.maxLength = 48;
    name.value = existing?.[0] || "";
    text.placeholder = "Write your prompt";
    text.rows = 5;
    text.maxLength = 3000;
    text.value = (existing?.[1] || draft).slice(0, 3000);
    for (const field of [name, text]) field.setAttribute("aria-label", field.placeholder);
    editor.append(
      name,
      text,
      button("Save prompt", () => {
        const label = name.value.trim().slice(0, 48);
        const content = text.value.trim().slice(0, 3000);
        if (!label || !content) return toast("Enter a name and a prompt.");
        const items = [...custom];
        if (index >= 0) items[index] = [label, content];
        else {if(items.length>=40)return toast("Remove a custom prompt before adding another.");items.push([label, content]);}
        save(items);
      }, "secondary"),
      button("Back to saved prompts", prompts, "secondary"),
    );
    name.focus();
  }
  [...recipes, ...custom].forEach(([name, text], i) => {
    const row = element("div", null, "prompt-row");
    const use = button(
      name,
      () => {
        prepareReviewedAsk(text,attach.checked&&picked?[picked]:[]);
      },
      "bookmark-link",
    );
    use.append(element("small", text));
    row.append(use);
    if (i >= recipes.length) {
      const remove = button(
        "",
        () => save(custom.filter((_, j) => j !== i - recipes.length)),
        "",
        "x",
      );
      remove.setAttribute("aria-label", "Remove " + name);
      const edit = button("Edit", () => editPrompt(i - recipes.length), "secondary");
      edit.setAttribute("aria-label", "Edit " + name);
      row.append(edit, remove);
    }
    row.dataset.skill=(name+" "+text).toLowerCase();
    rows.append(row);
  });
  search.oninput=()=>{
    const term=search.value.toLowerCase().trim();
    for(const row of rows.children)row.hidden=!row.dataset.skill.includes(term);
    const count=[...rows.children].filter(row=>!row.hidden).length;
    skillStatus.textContent=count?count+" matching skills":"No matching skills";
  };
  body.append(button("New prompt", () => editPrompt(), "secondary", "plus"));
  const draft = $("ai-question").value.trim();
  if (draft) {
    body.append(button("Save current draft as a prompt", () => editPrompt(-1, draft), "secondary"));
  }
}
function setupWorkspace() {
  $("commands").onclick = palette;
  $("spaces").onclick = showSpaces;
  $("split").onclick = splitPicker;
  $("swap").onclick = () => call("swap");
  $("split-size").onclick=()=>call("split-size",state.splitSize===65?35:state.splitSize===35?50:65);
  $("unsplit").onclick = () => call("split", "");
  $("skills").onclick = prompts;
}
