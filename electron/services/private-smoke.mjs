import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { session, webContents } from "electron";
import { WEB_PARTITION } from "./window-policy.mjs";
import { setPreference } from "./settings.mjs";
import { chat } from "./ai.mjs";

async function waitFor(check, label) {
  for (let i = 0; i < 130; i++) {
    const value = await check();
    if (value) return value;
    await delay(150);
  }
  throw new Error("Timed out waiting for " + label);
}

export async function verifyPrivateWindow(normal, createWindow) {
  let providerRequest = "";
  const server = createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/chat") {
      req.setEncoding("utf8");
      req.on("data", (chunk) => { providerRequest += chunk; });
      req.on("end", () => {
        res.setHeader("Content-Type", "application/x-ndjson");
        res.end(JSON.stringify({ message: { content: "Fixture response" }, done: true }) + "\n");
      });
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end('<!doctype html><title>Loom fixture</title><p>Local Loom test page</p>');
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  let first, second;
  try {
    const normalJs = (code) => normal.webContents.executeJavaScript(code);
    await waitFor(() => normalJs("Boolean(document.querySelector('.loom-shell') && window.__loomSmoke)"), "normal shell");
    await normalJs(`window.loom.history.add({url:${JSON.stringify(base + "/normal")},title:"Ordinary fixture"})`);
    await session.fromPartition(WEB_PARTITION).cookies.set({ url: base, name: "loom_fixture_ordinary", value: "1" });
    await normalJs(`window.__loomSmoke.navigate(${JSON.stringify(base + "/normal")})`);
    const normalGuest = await waitFor(() => webContents.getAllWebContents().find(wc =>
      wc.getType() === "webview" && wc.hostWebContents === normal.webContents && wc.getURL() === base + "/normal" &&
      !wc.isLoadingMainFrame()), "regular guest loading local page");
    const assertSitePermissions = async (guest) => {
      for (const permission of ["geolocation", "camera", "microphone", "notifications"]) {
        assert.equal(await guest.executeJavaScript(`navigator.permissions.query({name:${JSON.stringify(permission)}}).then(p => p.state)`),
          "denied", `${permission} permission should be denied`);
      }
    };
    await assertSitePermissions(normalGuest);

    first = createWindow({ private: true });
    const privateJs = (code) => first.webContents.executeJavaScript(code);
    await waitFor(() => privateJs("Boolean(document.querySelector('.private-input') && window.loom?.private)"), "private start page");
    assert.equal(first.webContents.session.isPersistent(), false);
    const count = await privateJs('document.querySelectorAll("[role=tab]").length');
    await privateJs('document.querySelector(\'.tab-new\').click()');
    await waitFor(() => privateJs('document.querySelectorAll("[role=tab]").length').then(n => n === count + 1), "new private tab");
    await privateJs(`window.__loomSmoke.navigate(${JSON.stringify(base + "/private")})`);
    const guest = await waitFor(async () => webContents.getAllWebContents().find((wc) =>
      wc.getType() === "webview" && wc.hostWebContents === first.webContents && wc.getURL() === base + "/private" &&
      !wc.isLoadingMainFrame()), "private guest loading local page");
    assert.equal(guest.session, first.webContents.session);
    await assertSitePermissions(guest);
    assert.equal((await guest.session.cookies.get({ url: base, name: "loom_fixture_ordinary" })).length, 0);
    await guest.session.cookies.set({ url: base, name: "loom_fixture_private", value: "1" });
    assert.equal((await session.fromPartition(WEB_PARTITION).cookies.get({ url: base, name: "loom_fixture_private" })).length, 0);

    const ordinary = await normalJs("window.loom.history.list(20)");
    assert(ordinary.some(row => row.url === base + "/normal"));
    assert(!ordinary.some(row => row.url === base + "/private"));

    // Use an isolated fixture profile and loopback provider; no model account or user data.
    await normalJs('window.loom.memory.add({ text: "Unrelated saved note fixture" })');
    await normalJs('window.loom.threads.save({ id: "privacy-fixture", title: "Unrelated old task fixture" })');
    setPreference({ ollamaUrl: base });
    const result = await chat({
      requestId: "privacy-fixture",
      provider: "ollama",
      model: "fixture-only",
      messages: [{ role: "user", content: "Explain this attached sample." }],
      context: [{ title: "Selected sample", url: base + "/selected", text: "Explicitly attached text fixture" }],
    });
    assert.equal(result.text, "Fixture response");
    const outbound = JSON.parse(providerRequest).messages;
    assert.equal(outbound[0].role, "system");
    assert(outbound[0].content.includes("Explicitly attached text fixture"));
    for (const excluded of ["Unrelated saved note fixture", "Unrelated old task fixture", base + "/normal"]) {
      assert(!outbound.some(message => message.content.includes(excluded)), "Unrelated data must not reach the model");
    }
    console.log("Loom AI request privacy fixture passed.");

    const oldSession = first.webContents.session;
    const closed = once(first, "closed");
    first.close();
    await closed;
    await waitFor(() => oldSession.cookies.get({ url: base, name: "loom_fixture_private" }).then(rows => !rows.length), "private session cleanup");
    second = createWindow({ private: true });
    assert.notEqual(second.webContents.session, oldSession);
    assert.equal((await second.webContents.session.cookies.get({ url: base, name: "loom_fixture_private" })).length, 0);
  } finally {
    if (first && !first.isDestroyed()) first.close();
    if (second && !second.isDestroyed()) second.close();
    server.closeAllConnections();
    server.close();
  }
}
