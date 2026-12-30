const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const Reading = require("../ui/reading-list.js");
const { Recovery, snapshot, validateSaved } = require("../desktop/recovery.cjs");
const { readPage } = require("../desktop/reader.cjs");

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ordinal-recover-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "session.bin");
  // A test double for the OS storage API. The Windows integration test uses the real store.
  const vault = {
    isEncryptionAvailable: () => true,
    encryptString: s => Buffer.from(s).reverse(),
    decryptString: b => b.reverse().toString("utf8"),
  };
  return { file, vault };
}
const pages = [0, 1, 2].map(id => ({
  id, url: "https://example.org/" + id, pinned: id === 0, muted: id === 1, title: "Page " + id,
}));

test("recovery is opt-in, survives a blank launch and restores the focused pane", t => {
  const { file, vault } = setup(t);
  const store = new Recovery(file, vault);
  store.capture(pages, 2, [2, 1]);
  store.flush();
  assert.equal(fs.existsSync(file), false);
  assert.ok(store.enable(pages, 2, [2, 1]));
  assert.equal(fs.readFileSync(file).includes("example.org"), false);
  const restart = new Recovery(file, vault);
  assert.deepEqual(restart.previous.panes, [2, 1]);
  assert.equal(restart.previous.active, 2);
  assert.equal(restart.previous.tabs[0].pinned, true);
  assert.equal(restart.previous.tabs[1].muted, true);
  restart.capture([{ id: 0, url: "" }], 0, []);
  restart.flush();
  assert.equal(new Recovery(file, vault).status().count, 3);
  restart.capture(pages, 1, []);
  restart.disable();
  restart.flush();
  assert.equal(fs.existsSync(file), false);
});

test("storage failure never writes unprotected session data or replaces unreadable files", t => {
  const { file, vault } = setup(t);
  const store = new Recovery(file, { ...vault, isEncryptionAvailable: () => false });
  assert.equal(store.enable(pages, 2, []), false);
  assert.equal(fs.existsSync(file), false);
  fs.writeFileSync(file, "unreadable");
  const locked = new Recovery(file, vault);
  assert.ok(locked.status().error);
  assert.equal(locked.enable(pages, 2, []), false);
  assert.equal(fs.readFileSync(file, "utf8"), "unreadable");
  locked.disable();
  assert.ok(!fs.existsSync(file));
});

test("bounded window snapshots preserve both panes without history, forms or invalid addresses", () => {
  const many = Array.from({ length: 70 }, (_, id) => ({ id, url: "https://example.com/" + id, form: "secret" }));
  const saved = snapshot(many, 69, [69, 68]);
  assert.equal(saved.tabs.length, 50);
  assert.equal(saved.tabs[saved.active].url, many[69].url);
  assert.deepEqual(saved.panes, [49, 48]);
  assert.ok(!JSON.stringify(saved).includes("secret"));
  assert.deepEqual(validateSaved(saved), saved);
  assert.equal(validateSaved({ tabs: many }), null);
  for (const url of ["file:///secret", "javascript:void(0)", "https://a:b@example.org/", ""]) {
    assert.equal(validateSaved({ tabs: [{ url }] }), null);
    assert.equal(snapshot([{url}], 1, []).tabs.length, 0);
  }
});

test("reading list stores local titles, supports multi-term search and rejects duplicate saves", () => {
  let value;
  const storage = { getItem: () => value, setItem: (_, raw) => { value = raw; } };
  const store = Reading.open(storage, false);
  store.update("save", pages[0]);
  store.update("save", pages[1]);
  store.update("save", pages[0]);
  store.update("toggle", pages[0]);
  const items = Reading.open(storage, false).list();
  assert.equal(items.length, 2);
  assert.equal(Reading.matches(items, "EXAMPLE page", "read")[0].url, pages[0].url);
  assert.equal(Reading.matches(items, "1", "unread").length, 1);
  store.update("remove", pages[1]);
  assert.equal(store.list().length, 1);
  assert.equal(Reading.page({url:"https://a:b@site.test/"}), null);
  assert.equal(Reading.page({url:"file:///secret"}), null);
  assert.equal(Reading.open(storage, true), null);
  assert.throws(() => Reading.open({getItem: () => "{"}, false).list());
});

test("reader rejects page changes while extracting the text", async () => {
  const wc = {
    getURL: () => "https://example.org/old", isDestroyed: () => false,
    executeJavaScriptInIsolatedWorld: async () => {
      wc.getURL = () => "https://example.org/new";
      return { blocks: [{ text: "old article" }] };
    },
  };
  const result = await readPage({ view: { webContents: wc } });
  assert.match(result.error, /changed/);
  assert.equal(result.blocks, undefined);
});
