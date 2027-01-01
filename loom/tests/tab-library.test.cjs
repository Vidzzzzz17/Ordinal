const test = require("node:test");
const assert = require("node:assert/strict");
const { tabLibraryGroups } = require("../ui/tab-library.js");

const tabs = [
  { id: "1", title: "Browser compatibility", url: "https://developer.example/compat" },
  { id: "2", title: "Reference", url: "https://developer.example/compat" },
  { id: "3", title: "New tab", url: "" },
  { id: "4", title: "Compatibility matrix", url: "https://developer.example/matrix" },
  { id: "5", title: "Missing address", url: "invalid" },
];

test("groups current-window tabs by hostname in original order", () => {
  const groups = tabLibraryGroups(tabs, "");
  assert.deepEqual([...groups.keys()], ["developer.example", "New tabs", "Other pages"]);
  assert.deepEqual(groups.get("developer.example").map(({ tab }) => tab.id), ["1", "2", "4"]);
  assert.equal(groups.get("New tabs")[0].copies, 0);
});

test("search matches all terms across title and address and counts exact duplicates", () => {
  const matches = tabLibraryGroups(tabs, "  BROWSER /compat ");
  assert.deepEqual(matches.get("developer.example"), [{ tab: tabs[0], copies: 2 }]);
  assert.equal(tabLibraryGroups(tabs, "matrix").get("developer.example")[0].copies, 1);
  assert.equal(tabLibraryGroups(tabs, "not found").size, 0);
});

test("duplicate-only mode keeps all exact-address copies, excludes new tabs and applies query", () => {
  const result = tabLibraryGroups(tabs, "", true);
  assert.deepEqual([...result.values()].flat().map(x=>x.tab.id), ["1","2"]);
  assert.deepEqual([...tabLibraryGroups(tabs, "reference", true).values()].flat().map(x=>x.tab.id), ["2"]);
  assert.equal(tabLibraryGroups(tabs, "matrix", true).size, 0);
  assert.equal(tabLibraryGroups([...tabs,{id:"6",url:"",title:"New tab"}], "", true).size,1);
});
