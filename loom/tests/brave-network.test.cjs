const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMatcher, loadExperimentalMatcher } = require("../desktop/brave-network.cjs");

const page = "https://publisher.example/story";
const requests = (url, resourceType = "script", method = "GET") => ({url, resourceType, method});

test("experimental engine stays out of packaged builds", () => {
  assert.equal(loadExperimentalMatcher({ packaged: true, directory: "/unused" }), null);
  assert.equal(loadExperimentalMatcher({ packaged: false }), null);
  assert.equal(loadExperimentalMatcher({ packaged: false, directory: "relative" }), null);
});

test("native engine honors resource types, method and exception rules", {
  skip: !process.env.ORDINAL_TEST_BRAVE_ENGINE,
}, () => {
  const binding = require("adblock-rs");
  const match = buildMatcher(binding, [[
    "[Adblock Plus 2.0]",
    "||adserver.example^$script",
    "@@||adserver.example/legitimate.js$script,domain=publisher.example",
    "||log.example^$xmlhttprequest,method=post",
    "||publisher.example/internal-ads/",
  ].join("\n")]);
  assert.equal(match(requests("https://adserver.example/ads.js"), page, "standard"), true);
  assert.equal(match(requests("https://adserver.example/legitimate.js"), page, "aggressive"), false);
  assert.equal(match(requests("https://adserver.example/ads.js", "image"), page, "standard"), false);
  assert.equal(match(requests("https://log.example/collect", "xhr", "POST"), page, "standard"), true);
  assert.equal(match(requests("https://log.example/collect", "xhr"), page, "standard"), false);
  assert.equal(match(requests("https://publisher.example/internal-ads/1"), page, "standard"), null);
  assert.equal(match(requests("https://publisher.example/internal-ads/1"), page, "aggressive"), true);
  assert.equal(match(requests("https://adserver.example/ads.js", "mainFrame"), page, "aggressive"), false);
  assert.equal(match(requests("https://adserver.example/ads.js"), page, "off"), false);
});

test("engine cosmetic rules can hide elements but cannot add CSS declarations", () => {
  const { cosmeticCSS } = require("../desktop/brave-network.cjs");
  assert.equal(cosmeticCSS([
    "ytd-ad-slot-renderer",
    ".sidebar > .sponsored",
    "ytd-ad-slot-renderer",
    ".ad{background:url(https://bad.example)}",
    ".item; background:red",
    "@import 'anything'",
    ".safe/* comment */",
  ]), "ytd-ad-slot-renderer{display:none!important}\n.sidebar > .sponsored{display:none!important}");
});

test("catalog uses only fixed sources and rejects an altered local list", (t) => {
  const { createHash } = require("node:crypto");
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { catalog, sources } = require("../shared/brave-list-sources.cjs");
  const { readVerifiedSnapshot } = require("../desktop/brave-network.cjs");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ordinal-filter-test-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const text = "||test-ads.example^\n";
  const sha256 = createHash("sha256").update(text).digest("hex");
  const items = sources.map(source => ({ ...source, sha256, bytes: Buffer.byteLength(text) }));
  for (const item of items) fs.writeFileSync(path.join(directory, item.name), text);
  const save = () => fs.writeFileSync(path.join(directory, "brave-snapshot.json"), JSON.stringify({ schema: 1, catalog, files: items }));
  save();
  const snapshot = readVerifiedSnapshot(directory);
  assert.equal(snapshot.lists.length + snapshot.firstParty.length, sources.length);
  assert.equal(snapshot.firstParty.length, 2);
  fs.writeFileSync(path.join(directory, items[0].name), text.replace("test-", "fake-"));
  assert.throws(() => readVerifiedSnapshot(directory), /checksum/);
  items[0].url = "https://wrong.example/filters";
  save();
  assert.throws(() => readVerifiedSnapshot(directory), /Unexpected filter source/);
});

test("the real engine honors first-party compatibility and site cosmetic exceptions", {
  skip: !process.env.ORDINAL_TEST_BRAVE_ENGINE,
}, () => {
  const match = buildMatcher(require("adblock-rs"), [
    "||publisher.example/default-ads/\n@@||publisher.example/paid/allow.js$script",
  ], [
    "||publisher.example/paid/\npublisher.example##.promotion\npublisher.example#@#.news\npublisher.example##.news",
  ]);
  assert.equal(match(requests("https://publisher.example/default-ads/x.js"), page, "standard"), false);
  assert.equal(match(requests("https://publisher.example/default-ads/x.js"), page, "aggressive"), true);
  assert.equal(match(requests("https://publisher.example/paid/x.js"), page, "standard"), true);
  assert.equal(match(requests("https://publisher.example/paid/allow.js"), page, "standard"), false);
  assert.equal(match.styles(page, "standard"), ".promotion{display:none!important}");
  assert.equal(match.styles(page, "off"), "");
  assert.equal(match.styles("https://elsewhere.example", "standard"), "");
});
