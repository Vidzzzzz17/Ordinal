import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedGuest, mayUseBridge, privatePreferences, WEB_PARTITION } from "../electron/services/window-policy.mjs";

test("only the top-level Loom page can use the desktop bridge", () => {
  assert.equal(mayUseBridge("history:list", { topFrame: true, trustedPage: true, privateMode: false }), true);
  assert.equal(mayUseBridge("history:list", { topFrame: false, trustedPage: true, privateMode: false }), false);
  assert.equal(mayUseBridge("history:list", { topFrame: true, trustedPage: false, privateMode: false }), false);
});

test("private windows can browse without AI, data access, or preference writes", () => {
  const frame = { topFrame: true, trustedPage: true, privateMode: true };
  assert.equal(mayUseBridge("window:close", frame), true);
  assert.equal(mayUseBridge("settings:get", frame), true);
  for (const channel of ["history:list", "history:add", "threads:list", "memory:list", "projects:list",
    "usage:add", "settings:setPreference", "settings:setKey", "ai:models", "ai:chat", "ai:test"]) {
    assert.equal(mayUseBridge(channel, frame), false, channel);
  }
});

test("only web URLs in the current window session are allowed", () => {
  for (const src of ["about:blank", "https://example.com", "http://127.0.0.1:8080"]) {
    assert.equal(isAllowedGuest("loom-private-a", { partition: "loom-private-a", src }), true, src);
  }
  for (const src of ["about:blank-suffix", "file:///tmp/file", "data:text/plain,test", "https://user@example.com"]) {
    assert.equal(isAllowedGuest("loom-private-a", { partition: "loom-private-a", src }), false, src);
  }
  assert.equal(isAllowedGuest("loom-private-a", { partition: WEB_PARTITION, src: "https://example.com" }), false);
});

test("private preferences expose appearance and search, not ordinary account configuration", () => {
  const result = privatePreferences({ theme: "dark", searchEngine: "brave", version: "0.2.0",
    model: "my own model", skills: ["private instructions"], openrouterKeySet: true, ollamaUrl: "custom endpoint" });
  assert.equal(result.theme, "dark");
  assert.equal(result.searchEngine, "brave");
  assert.equal(result.model, "");
  assert.deepEqual(result.skills, []);
  assert.equal(result.openrouterKeySet, false);
  assert.equal(result.ollamaUrl, "");
});
