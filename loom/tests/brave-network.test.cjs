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
