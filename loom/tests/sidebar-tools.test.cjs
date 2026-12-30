const test = require("node:test");
const assert = require("node:assert/strict");
const { shortcut, localQuery, load } = require("../ui/sidebar-tools.js");

test("shortcuts accept web pages and derive labels without loading a site", () => {
  assert.deepEqual(shortcut("", "example.org/path?q=a#ref"), {label:"example.org", url:"https://example.org/path?q=a#ref"});
  assert.equal(shortcut("  Local ", "http://localhost:5000").label, "Local");
  assert.equal(shortcut("X".repeat(100), "https://example.org").label.length, 32);
  for (const raw of ["file:///secret", "javascript:alert(1)", "javascript:foo.example.org", "https://a:b@example.org", "https://example.org/\nother", "", "//example.org", "search text"])
    assert.equal(shortcut("bad", raw), null);
});

test("private shortcuts do not access regular storage and invalid slots are never navigated", () => {
  const storage = { getItem: () => { throw Error("private storage read"); } };
  assert.deepEqual(load(storage,true),[]);
  const rows = load({getItem:()=>JSON.stringify([{url:"file:///secret",label:"bad"}, ...Array(10).fill({url:"https://example.org/",label:"OK"})])},false);
  assert.equal(rows.length,6);
  assert.equal(rows[0],null);
  assert.equal(rows[1].label,"OK");
});

test("local commands require exact prefixes and preserve search terms", () => {
  assert.deepEqual(localQuery(" @Tabs   Two Words "), {kind:"tabs",query:"Two Words"});
  assert.deepEqual(localQuery("@read"), {kind:"read",query:""});
  assert.deepEqual(localQuery("@saved résumé"), {kind:"saved",query:"résumé"});
  for (const raw of ["@tabs.com","https://site.org/@read", "hello @saved", "@reader", "person@tabs"]) assert.equal(localQuery(raw), null);
});
