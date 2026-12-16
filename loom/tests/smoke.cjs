const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 150; i++) {
    if (await fn()) return;
    await wait(100);
  }
  throw new Error("Timed out waiting for browser state");
}
module.exports = async ({ app, win, createWindow }) => {
  const report = [];
  let aiBody;
  const server = http.createServer(async (req, res) => {
    if (req.url === "/api/tags") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ models: [{ name: "fixture-model" }] }));
      return;
    }
    if (req.url === "/api/chat") {
      let body = "";
      for await (const chunk of req) body += chunk;
      aiBody = JSON.parse(body);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ message: { content: "Fixture reply" } }));
      return;
    }
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<title>Ordinal browser test</title><h1>A real website</h1><script src="https://doubleclick.net/loom-test.js"></script><a href="/second">Next</a>',
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  await until(async () => (await win.loomAction("init")).tabs.length === 1);
  const baseBookmarks = (await win.loomAction("init")).bookmarks.length;
  const shell = (script) => win.webContents.executeJavaScript(script);
  assert.equal(await shell("document.title"), "Ordinal");
  await shell(
    "$('appearance').click(); document.querySelector('button[data-art=orchard]').click()",
  );
  assert.equal(await shell("document.body.dataset.art"), "orchard");
  await shell(
    "$('appearance').click(); document.querySelector('button[data-art=meadow]').click()",
  );
  report.push("New tab wallpaper picker updates the Ordinal shell.");
  await win.loomAction(
    "navigate",
    `http://127.0.0.1:${server.address().port}/`,
  );
  await until(async () => {
    const s = await win.loomAction("init");
    return (
      s.tabs[0].title === "Ordinal browser test" &&
      !s.tabs[0].loading &&
      s.count > 0
    );
  });
  report.push(
    "Real website loads in a native tab; tracking request blocked before network.",
  );
  const content = win.contentView.children.find(
    (v) => v.webContents && v.webContents !== win.webContents,
  );
  await shell("$('collapse').click()");
  await until(() => content.getBounds().x === 8);
  await shell("$('expand').click()");
  await until(() => content.getBounds().x === 232);
  assert.equal(content.getBounds().y, 56);
  await shell("$('settings').click()");
  await until(() => !content.getVisible());
  await shell("$('modal-close').click()");
  await until(() => content.getVisible());
  report.push("Native page resizes with the sidebar and yields to settings.");
  assert.equal(
    await content.webContents.executeJavaScript("typeof require"),
    "undefined",
  );
  assert.equal(
    await content.webContents.executeJavaScript("typeof window.loom"),
    "undefined",
  );
  report.push(
    "Remote page has no Node.js access or Ordinal privileged bridge.",
  );
  await win.loomAction("bookmark");
  assert.equal(
    (await win.loomAction("init")).bookmarks.length,
    baseBookmarks + 1,
  );
  await win.loomAction("ai-config", {
    endpoint: `http://127.0.0.1:${server.address().port}`,
    model: "fixture-model",
  });
  assert.equal((await win.loomAction("ai-status")).models[0], "fixture-model");
  assert.equal(
    (
      await win.loomAction("ask", {
        messages: [{ role: "user", content: "Explain" }],
        includePage: false,
      })
    ).text,
    "Fixture reply",
  );
  assert.equal(aiBody.messages.length, 2);
  await win.loomAction("ask", {
    messages: [{ role: "user", content: "Explain" }],
    includePage: true,
  });
  assert.match(aiBody.messages[1].content, /A real website/);
  report.push(
    "AI panel discovers models and sends page text only when explicitly attached.",
  );
  const originalId = (await win.loomAction("init")).active;
  await win.loomAction(
    "new",
    `http://127.0.0.1:${server.address().port}/compare`,
  );
  const secondId = (await win.loomAction("init")).active;
  await until(
    async () =>
      !(await win.loomAction("init")).tabs.find((t) => t.id === secondId)
        .loading,
  );
  await win.loomAction("ask", {
    messages: [{ role: "user", content: "Compare" }],
    includePage: false,
    contextTabIds: [originalId, secondId, "unknown-tab"],
  });
  assert.match(aiBody.messages[1].content, /\/compare/);
  assert.equal((aiBody.messages[1].content.match(/PAGE:/g) || []).length, 2);
  await shell(
    "$('split').click();document.querySelector('#modal-body .bookmark-link').click()",
  );
  await until(() => content.getVisible() && content.getBounds().y === 94);
  assert.deepEqual((await win.loomAction("init")).panes, [
    secondId,
    originalId,
  ]);
  await shell("$('swap').click()");
  await until(() => content.getBounds().x === 232);
  assert.ok(content.getBounds().width < win.getContentSize()[0] / 2);
  await shell("$('pane-first').click()");
  await until(async () => (await win.loomAction("init")).active === originalId);
  await shell("$('unsplit').click()");
  await until(() => content.getBounds().y === 56);
  await shell(
    "shortcut('k');$('command-input').value='/compare';$('command-input').oninput();document.querySelector('.matches button').click()",
  );
  await until(async () => (await win.loomAction("init")).active === secondId);
  report.push(
    "Split, swap, focus, exit and command search pass with two native websites.",
  );
  await win.webContents.executeJavaScript(
    "document.querySelector('#mode-ask').click()",
  );
  assert.equal(
    await win.webContents.executeJavaScript(
      "document.querySelector('#mode-ask').classList.contains('selected')",
    ),
    true,
  );
  await win.webContents.executeJavaScript(
    "openAI().then(()=>askQuestion('Test the AI panel'))",
  );
  assert.match(
    await win.webContents.executeJavaScript(
      "document.querySelector('#ai-messages').innerText",
    ),
    /Fixture reply/,
  );
  await win.webContents.executeJavaScript("closeAI()");
  await shell(
    "prompts();document.querySelector('#modal-body .secondary').click();document.querySelector('#modal-body input').value='Test';document.querySelector('#modal-body textarea').value='A reusable draft';document.querySelector('#modal-body .secondary').click();document.querySelector('.prompt-row:last-of-type button').click()",
  );
  assert.equal(await shell("$('ai-question').value"), "A reusable draft");
  await shell(
    "closeAI(); localStorage.removeItem('ordinal-prompts');document.querySelector('.tab.active button').click()",
  );
  await until(async () => (await win.loomAction("init")).tabs.length === 1);
  await shell("shortcut('reopen')");
  await until(async () =>
    (await win.loomAction("init")).tabs.some(
      (t) => t.url.endsWith("/compare") && !t.loading,
    ),
  );
  await win.loomAction("closeTab", (await win.loomAction("init")).active);
  report.push(
    "Saved prompt creates an unsent draft and a closed page reopens.",
  );
  await win.loomAction("select", originalId);
  report.push(
    "Selected-tab comparison and the redesigned AI interface pass end to end.",
  );
  await content.webContents.session.cookies.set({
    url: "https://example.org",
    name: "loom-test",
    value: "normal",
  });
  const priv = createWindow(true);
  await until(async () => (await priv.loomAction("init")).tabs.length === 1);
  await priv.loomAction(
    "navigate",
    `http://127.0.0.1:${server.address().port}/private`,
  );
  await until(async () => !(await priv.loomAction("init")).tabs[0].loading);
  const pv = priv.contentView.children.find(
    (v) => v.webContents && v.webContents !== priv.webContents,
  );
  assert.equal(
    (await pv.webContents.session.cookies.get({ name: "loom-test" })).length,
    0,
  );
  assert.equal(pv.webContents.session.isPersistent(), false);
  await priv.loomAction("bookmark");
  assert.equal((await priv.loomAction("init")).bookmarks.length, 0);
  assert.match(
    (await priv.loomAction("ask", { messages: [] })).error,
    /disabled/,
  );
  report.push(
    "Private session uses separate nonpersistent storage and cannot save bookmarks.",
  );
  const regularSession = content.webContents.session;
  const first = (await win.loomAction("init")).active;
  await win.loomAction("new");
  assert.equal((await win.loomAction("init")).tabs.length, 2);
  await win.loomAction("select", first);
  await win.loomAction("closeTab", first);
  assert.equal((await win.loomAction("init")).tabs.length, 1);
  report.push("New, select, and close tab lifecycle passes.");
  await win.loomAction("blocking");
  assert.equal((await win.loomAction("init")).blockEnabled, false);
  await win.loomAction("clear");
  assert.equal(
    (await regularSession.cookies.get({ name: "loom-test" })).length,
    0,
  );
  report.push("Blocker toggle and clearing cookies/cache pass.");
  fs.writeFileSync(
    path.join(__dirname, "../test-results.json"),
    JSON.stringify({ status: "passed", checks: report }, null, 2),
  );
  console.log(report.join("\n"));
  priv.close();
  win.close();
  server.close();
  app.quit();
};
