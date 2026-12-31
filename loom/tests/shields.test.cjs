const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { NetworkFilters, compile, download } = require("../desktop/filter-engine.cjs");
const { incoming, outgoing } = require("../desktop/request-policy.cjs");
const { destination, webURL, cleanLink } = require("../shared/browser.cjs");

test("address bar preserves query-only URLs, fragments and international names", () => {
  assert.equal(destination("news.example?private=one"), "https://news.example/?private=one");
  assert.equal(destination("docs.example#page"), "https://docs.example/#page");
  assert.equal(destination("bücher.example/a b"), "https://xn--bcher-kva.example/a%20b");
  assert.equal(destination("localhost?key=x"), "https://localhost/?key=x");
  for (const bad of ["https://user:pass@host.example/", "user:pass@host.example", "example.com:bad",
      "javascript:alert(1)", "file://localhost/a", "https://bad name", "http://localhost:99999/"])
    assert.equal(destination(bad), "", bad);
  assert.equal(webURL("a search term"), "");
  assert.match(destination("a search term"), /duckduckgo/);
});

test("copy strips known tracking keys, preserving encoding, order and signed links", () => {
  assert.equal(cleanLink("https://blog.example/p?x=one%20two&utm_source=foo&x=%2f&FBCLID=z#part?x=1"),
    "https://blog.example/p?x=one%20two&x=%2f#part?x=1");
  assert.equal(cleanLink("https://site.example/?gclid=123"), "https://site.example/");
  for (const key of ["code", "sig", "X-Amz-Signature", "state"]) {
    const signed = "https://example.org/path?utm_source=x&" + key + "=y";
    assert.equal(cleanLink(signed), signed);
  }
  assert.equal(cleanLink("javascript:test"), "");
});

test("strip cross-site cookies and reduce referrers, retaining first-party sessions", () => {
  const details = {
    url: "https://b.github.io/script.js", resourceType: "script",
    requestHeaders: { COOKIE: "id=1", referer: "https://a.github.io/private?query", Accept: "*/*", "sec-gpc": "0" },
    responseHeaders: { "set-Cookie": ["id=1"], "Content-Type": ["text/javascript"] },
  };
  const site = "a.github.io";
  assert.deepEqual(outgoing(details, site, "standard"), {
    Accept: "*/*", Referer: "https://a.github.io/", "Sec-GPC": "1",
  });
  assert.deepEqual(incoming(details, site, "standard"), { "Content-Type": ["text/javascript"] });
  assert.equal(outgoing(details, site, "aggressive").Referer, undefined);
  for (const [context, mode, type] of [[site,"off","script"], [site,"standard","mainFrame"],
    ["www.b.github.io","standard","xhr"]]) {
    const req = { ...details, resourceType: type };
    assert.equal(outgoing(req, context, mode).COOKIE, "id=1");
    assert.equal(incoming(req, context, mode)["set-Cookie"][0], "id=1");
  }
});

test("real network engine honors resource types, exceptions, per-site modes and fallback", () => {
  const rules = new NetworkFilters(".", () => {});
  const decision = (url, mode = "standard", type = "script") =>
    rules.blocked(url, "https://news.example/", "news.example", mode, type);
  assert.ok(decision("https://ad.doubleclick.net/track"));
  assert.equal(decision("https://cdn.other.org/ads/banner.js"), "cdn.other.org");
  assert.equal(decision("https://cdn.news.example/ads/banner.js"), "");
  rules.engine = compile([
    "||stats.example^$script,third-party", "@@||stats.example/good.js$domain=news.example",
    "||news.example/sponsor.js$script", "||meter.example^$xmlhttprequest",
  ].join("\n"));
  assert.equal(decision("https://stats.example/bad.js"), "stats.example");
  assert.equal(decision("https://stats.example/good.js"), "");
  assert.equal(decision("https://stats.example/bad.js", "standard", "image"), "");
  assert.equal(decision("https://stats.example/bad.js", "off"), "");
  assert.equal(decision("https://stats.example/bad.js", "standard", "mainFrame"), "");
  assert.equal(decision("https://meter.example/a", "standard", "xhr"), "meter.example");
  assert.equal(decision("https://news.example/sponsor.js"), "");
  assert.equal(decision("https://news.example/sponsor.js", "aggressive"), "news.example");
  assert.ok(decision("https://ad.doubleclick.net/track"));
});

test("YouTube first-party ad network rules apply in Standard without blanket media blocking",()=>{
  const rules=new NetworkFilters(".",()=>{});
  rules.engine=compile("||youtube.com/fixture-ad.js$script\n@@||youtube.com/fixture-ad.js?allowed=1$script");
  const check=(url,mode="standard",type="script")=>rules.blocked(url,"https://www.youtube.com/watch?v=fixture","www.youtube.com",mode,type);
  assert.equal(check("https://www.youtube.com/fixture-ad.js"),"www.youtube.com");
  assert.equal(check("https://www.youtube.com/fixture-ad.js?allowed=1"),"");
  assert.equal(check("https://www.youtube.com/fixture-ad.js","off"),"");
  assert.equal(check("https://www.youtube.com/fixture-ad.js","standard","mainFrame"),"");
  assert.equal(check("https://www.youtube.com/youtubei/v1/player","standard","xhr"),"");
  assert.equal(check("https://r1.example.googlevideo.com/videoplayback?fixture=1","standard","media"),"");
});

test("reject truncated or incorrect list responses and do not send cookies", async () => {
  const fake = async (url, options) => {
    assert.equal(url, "https://easylist.to/easylist/easylist.txt");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    return new Response("[Adblock Plus 2.0]\n! Title: EasyList\n");
  };
  await assert.rejects(download("easylist", fake), /format/);
  await assert.rejects(download("easylist", async () => new Response("x".repeat(100001))), /format/);
  await assert.rejects(download("easylist", async () => new Response("unavailable", { status: 503 })), /unavailable/);
});

test("offline restart retains working rules after refresh fails and skips fresh auto updates", async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ordinal-list-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const engine = new NetworkFilters(dir, () => {}, async () => compile("||metrics.example^").serialize());
  await engine.refresh();
  assert.ok(engine.status.updated);
  const restart = new NetworkFilters(dir, () => {}, async () => { throw Error("offline"); });
  await restart.restore();
  await restart.refresh(true);
  assert.equal(restart.status.failed, false);
  await restart.refresh();
  assert.equal(restart.status.failed, true);
  assert.equal(restart.blocked("https://metrics.example/", "https://news.example/", "news.example", "standard", "image"), "metrics.example");
});
