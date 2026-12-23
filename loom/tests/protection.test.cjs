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
test("selected YouTube ad requests are blocked without filtering video playback", () => {
  const top = "www.youtube.com";
  for (const mode of ["standard", "aggressive"]) {
    for (const pathname of ["/api/stats/ads", "/pagead/ads", "/pagead/adview", "/pagead/paralleladview/"]) {
      assert.equal(deniedHost("https://m.youtube.com" + pathname + "?p=fixture", top, mode), "m.youtube.com");
    }
    for (const url of [
      "https://www.youtube.com/watch?v=fixture",
      "https://www.youtube.com/youtubei/v1/player",
      "https://www.youtube.com/api/stats/playback",
      "https://www.youtube.com/api/stats/ads-note",
      "https://r1.example.googlevideo.com/videoplayback?fixture=1",
    ]) assert.equal(deniedHost(url, top, mode), "", url);
  }
  const ad = "https://www.youtube.com/api/stats/ads";
  assert.equal(deniedHost(ad, top, "off"), "");
  assert.equal(deniedHost(ad, "", "standard"), "");
  assert.equal(deniedHost(ad, "youtube.com.example.net", "standard"), "");
  assert.equal(deniedHost("https://youtube.com.example.net/api/stats/ads", top), "");
  assert.equal(deniedHost("https://www.youtube.com/watch?q=/api/stats/ads", top), "");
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


test("sponsored card hiding is confined to YouTube and respects Off", () => {
  const { cosmeticStyles } = require("../shared/protection.cjs");
  assert.match(cosmeticStyles("standard", "www.youtube.com"), /ytd-ad-slot-renderer/);
  assert.match(cosmeticStyles("aggressive", "m.youtube.com"), /ytm-ad-slot-renderer/);
  assert.doesNotMatch(cosmeticStyles("standard", "www.youtube.com.example.net"), /ytd-ad-slot-renderer/);
  assert.equal(cosmeticStyles("off", "www.youtube.com"), "");
});
