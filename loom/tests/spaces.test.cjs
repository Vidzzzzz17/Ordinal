const assert = require("node:assert/strict");
const test = require("node:test");
const spaces = require("../ui/spaces-data.js");

test("Arc headings become separate collections; nested folder links retain their Space", () => {
  const input = [
    "# Arc Data Export",
    "## Work",
    "### Favorites",
    "- [Docs](https://example.test/docs)",
    "### Project folder",
    "  - [Nested](https://example.test/item_(2))",
    "  - [Duplicate](https://example.test/docs)",
    "## Personal",
    "- [Reference](<https://example.test/a%20b> \"title\")",
  ].join("\r\n");
  assert.deepEqual(spaces.arcMarkdown(input), {
    groups: [
      { name: "Work", links: [{ url: "https://example.test/docs", title: "Docs" }, { url: "https://example.test/item_(2)", title: "Nested" }] },
      { name: "Personal", links: [{ url: "https://example.test/a%20b", title: "Reference" }] },
    ],
    omitted: 0,
  });
});

test("only literal HTTP(S) destinations are allowed; fenced notes are ignored", () => {
  for (const source of [
    "javascript:alert(1)", "file:///Contact.md", "data:text/html,fake",
    "https://user:secret@example.test/", "https://good.test\\ambiguous.test", " https://example.test",
  ]) assert.equal(spaces.safePage(source), "");
  const notes = "~~~md\n- [Fake](https://code.test)\n~~~\n- [Bad](file:///Contact.md)\n- [Real](https://example.test)";
  assert.deepEqual(spaces.arcMarkdown(notes), {
    groups: [{name: "Arc links", links: [{title: "Real", url: "https://example.test/"}]}],
    omitted: 1,
  });
});

test("import limits and same-name imports do not replace existing data", () => {
  const original = [{name: "Work", links: []}];
  const plan = spaces.arcMarkdown("## work\n" + Array.from({length: 55}, (_, i) => `- [Item ${i}](https://example.test/${i})`).join("\n"));
  assert.equal(plan.omitted, 5);
  assert.equal(plan.groups[0].links.length, 50);
  const next = spaces.addGroups(original, plan.groups);
  assert.equal(next[1].name, "work (2)");
  assert.equal(original.length, 1);
  assert.throws(() => spaces.addGroups(Array.from({length: 24}, (_, i) => ({name: "Space " + i, links: []})), plan.groups), /full/);
  assert.throws(() => spaces.arcMarkdown("x".repeat(spaces.MAX_MARKDOWN + 1)), /under/);
});

test("device-local state can be reloaded without persisting unrelated values", () => {
  const data = new Map();
  const storage = {getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)};
  assert.deepEqual(spaces.read(storage), []);
  spaces.write(storage, [{name: "Work", links: [{title: "Docs", url: "https://example.test/docs", unrelated: "ignored"}]}]);
  assert.deepEqual(spaces.read(storage), [{name: "Work", links: [{url: "https://example.test/docs", title: "Docs"}]}]);
});

test("Ordinal Markdown round-trips escaped names, URL punctuation, and empty Spaces", () => {
  const original = [
    { name: "Work [Plan] #", links: [
      { title: "日本語 [a] * _ # \\ <x> !", url: "https://example.test/chapter_(a)?doc=a%20b#next" },
    ] },
    { name: "Empty space", links: [] },
  ];
  const markdown = spaces.backupMarkdown(original);
  assert.match(markdown, /^# Ordinal Spaces Backup v1\n/);
  assert.deepEqual(spaces.arcMarkdown("\uFEFF" + markdown.replace(/\n/g, "\r\n")), { groups: original, omitted: 0 });
});

test("round-trip handles backups larger than the Arc importer limit", () => {
  const groups = Array.from({length: 3}, (_, i) => ({
    name: "Space " + i,
    links: Array.from({length: 50}, (_, n) => ({
      url: "https://example.test/" + n + "x".repeat(2300),
      title: "Link " + n,
    })),
  }));
  const backup = spaces.backupMarkdown(groups);
  assert.ok(backup.length > spaces.MAX_MARKDOWN);
  assert.deepEqual(spaces.arcMarkdown(backup).groups, groups);
});

test("search finds links by name, address, or Space; rename is non-destructive", () => {
  const entries = [
    { name: "Work", links: [{url: "https://tools.test/editor", title: "Guide"}] },
    { name: "Study", links: [] },
  ];
  assert.deepEqual(spaces.searchLinks(entries, "  TOOLS "), [{space: "Work", url: "https://tools.test/editor", title: "Guide"}]);
  assert.equal(spaces.searchLinks(entries, "guide").length, 1);
  assert.equal(spaces.searchLinks(entries, "Work").length, 1);
  assert.equal(spaces.searchLinks(entries, "").length, 0);
  assert.throws(() => spaces.renameGroup(entries, "Work", "study"), /already exists/);
  assert.deepEqual(spaces.renameGroup(entries, "Work", "Projects")[0], {...entries[0], name:"Projects"});
  assert.equal(entries[0].name, "Work");
});

test("Space capture previews unique safe web URLs without storing tab IDs", () => {
  const active = [
    { id: "a", title: "Project\nDocs", url: "https://example.test" },
    { id: "b", title: "Duplicate", url: "https://example.test/" },
    { id: "c", title: "Credential URL", url: "https://user:secret@example.test/" },
    { id: "d", title: "Local file", url: "file:///local" },
  ];
  const review = spaces.openTabPages(active);
  assert.deepEqual(review, [{ id: "a", url: "https://example.test/", title: "Project Docs" }]);
  assert.deepEqual(spaces.confirmOpenTabPages(review, active), [{ url: "https://example.test/", title: "Project Docs" }]);
});

test("Space capture rejects stale pages, no selections, and oversized selections", () => {
  const active = [{ id: "a", title: "Docs", url: "https://example.test/a" }];
  const review = spaces.openTabPages(active);
  assert.throws(() => spaces.confirmOpenTabPages(review, []), /changed or closed/);
  assert.throws(() => spaces.confirmOpenTabPages(review, [{ ...active[0], url: "https://example.test/b" }]), /changed or closed/);
  assert.throws(() => spaces.confirmOpenTabPages([], active), /at least one/);
  assert.throws(() => spaces.confirmOpenTabPages(Array(51).fill(review[0]), active), /up to 50/);
});

test("append to an existing Space skips duplicate links without renaming or overwriting", () => {
  const prior = { name: "Work", links: [{ url: "https://example.test/a", title: "Original title" }] };
  const other = { name: "Other", links: [] };
  const result = spaces.appendToSpace([prior, other], "Work", [
    { url: "https://example.test/a", title: "Changed title" },
    { url: "https://example.test/b", title: "New page" },
  ]);
  assert.deepEqual(result, [
    { name: "Work", links: [...prior.links, { url: "https://example.test/b", title: "New page" }] },
    other,
  ]);
  assert.equal(prior.links.length, 1);
  assert.throws(() => spaces.appendToSpace([prior], "Missing", []), /no longer exists/);
  const full = { name: "Full", links: Array.from({length: 50}, (_, i) => ({url: "https://example.test/" + i, title: "Page " + i})) };
  assert.throws(() => spaces.appendToSpace([full], "Full", [{url: "https://example.test/extra"}]), /50 pages/);
});

test("opening saved pages reuses open tabs and never opens stale or unsupported links", () => {
  const collection = { name: "Work", links: [
    { url: "https://example.test/new", title: "New" },
    { url: "https://example.test/", title: "Open" },
    { url: "file:///local", title: "Private" },
  ] };
  assert.deepEqual(spaces.planSpaceOpen(collection, ["https://example.test", "https://example.test/new"], [
    { id: "open", url: "https://example.test" },
    { id: "duplicate", url: "https://example.test/" },
  ]), { newUrls: ["https://example.test/new"], existingIds: ["open"] });
  assert.throws(() => spaces.planSpaceOpen(collection, ["https://example.test/stale"], []), /changed/);
  assert.throws(() => spaces.planSpaceOpen(collection, ["file:///local"], []), /changed/);
  assert.throws(() => spaces.planSpaceOpen(collection, Array(9).fill("https://example.test"), []), /Choose 1 to 8/);
});

test("copy saved page preserves source and other pages, rejects duplicate, stale and full destinations", () => {
  const page = {url: "https://example.test/a", title: "Original"};
  const from = {name: "Work", links: [page]};
  const to = {name: "Research", links: [{url: "https://example.test/b", title: "Existing"}]};
  const original = [from, to];
  const next = spaces.copySavedPage(original, "Work", "Research", page.url);
  assert.deepEqual(next, [from, {name: "Research", links: [...to.links, page]}]);
  assert.equal(original[1].links.length, 1);
  assert.throws(() => spaces.copySavedPage(next, "Work", "Research", page.url), /already saved/);
  assert.throws(() => spaces.copySavedPage(original, "Work", "Work", page.url), /another Space/);
  assert.throws(() => spaces.copySavedPage(original, "Work", "Research", "https://stale.test"), /changed/);
  assert.throws(() => spaces.copySavedPage(original, "Work", "Missing", page.url), /changed/);
  assert.throws(() => spaces.copySavedPage(original, "Work", "Research", "file:///private"), /changed/);
  const full = {name: "Full", links: Array.from({length: 50}, (_, i) => ({url: "https://full.test/" + i, title: "Page " + i}))};
  assert.throws(() => spaces.copySavedPage([from,full], "Work", "Full", page.url), /50 pages/);
});
