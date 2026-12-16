const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const {
  Preferences,
  deniedHost,
  siteKey,
  ruleCount,
} = require("../shared/protection.cjs");
test("bundled rules and suffix boundaries", () => {
  assert.ok(ruleCount > 90000);
  assert.equal(
    deniedHost("https://sub.telemetry.001-studio.com./pixel", "example.org"),
    "sub.telemetry.001-studio.com",
  );
  assert.equal(
    deniedHost("https://doubleclick.net", "blog.doubleclick.net"),
    "",
  );
  assert.equal(
    deniedHost("https://analytics.google.com", "mail.google.com", "aggressive"),
    "analytics.google.com",
  );
  assert.equal(deniedHost("https://doubleclick.net", "example.org", "off"), "");
  assert.equal(
    deniedHost("https://doubleclick.net.example.com/", "example.net"),
    "",
  );
  for (const [h, k] of [
    ["news.shop.co.uk", "shop.co.uk"],
    ["a.user.github.io", "user.github.io"],
    ["www.city.kawasaki.jp", "city.kawasaki.jp"],
    ["a.b.c.ck", "b.c.ck"],
    ["127.0.0.1", "127.0.0.1"],
  ])
    assert.equal(siteKey(h), k);
});
test("aggressive uses the request path, ignoring the query", () => {
  for (const path of [
    "/ads/banner.js",
    "/adserver/delivery",
    "/analytics/collect",
    "/AdS.js",
  ]) {
    assert.ok(
      deniedHost("https://news.example" + path, "news.example", "aggressive"),
    );
    assert.equal(deniedHost("https://news.example" + path, "news.example"), "");
  }
  for (const path of [
    "/news/ads-today",
    "/downloads/file",
    "/app.js?q=/ads/banner.js",
    "/ads/help",
  ])
    assert.equal(
      deniedHost("https://news.example" + path, "news.example", "aggressive"),
      "",
    );
});
test("remember only regular choices, and restore inheritance", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ordinal-test-"));
  const file = path.join(dir, "choices.json");
  t.after(() => {
    fs.unlinkSync(file);
    fs.rmdirSync(dir);
  });
  const regular = new Preferences(file);
  regular.change("", "aggressive");
  regular.change("one.example", "off");
  assert.equal(new Preferences(file).get("one.example"), "off");
  assert.equal(regular.get("two.example"), "aggressive");
  assert.equal(new Preferences().get("one.example"), "standard");
  assert.equal(regular.change("one.example", "__proto__"), false);
  regular.change("one.example", "default");
  assert.equal(new Preferences(file).get("one.example"), "aggressive");
  assert.ok(!fs.readFileSync(file, "utf8").includes("one.example"));
});
