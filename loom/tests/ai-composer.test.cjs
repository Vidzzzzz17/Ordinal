const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function composer() {
  const node = () => ({
    children: [], checked: false, hidden: true, value: "",
    append(item) { this.children.push(item); },
    replaceChildren() { this.children = []; },
    setAttribute() {}, focus() {}, remove() {}, scrollIntoView() {},
  });
  const nodes = new Map();
  const $ = (id) => {
    if (!nodes.has(id)) nodes.set(id, node());
    return nodes.get(id);
  };
  const requests = [];
  const state = { privateMode: false, active: "a", tabs: [
    { id: "a", url: "https://example.test/a", title: "A" },
    { id: "b", url: "https://example.test/b", title: "B" },
  ] };
  const ctx = vm.createContext({
    $, state, activeTab: () => state.tabs.find((t) => t.id === state.active),
    document: { createElement: node },
    window: { loomContextTabs: [], loom: {
      call: async (action, input) => {
        requests.push({ action, input: JSON.parse(JSON.stringify(input)) });
        return { text: "Fixture answer" };
      },
    } },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/ai.js"), "utf8"), ctx);
  function current() {
    $("ai-context").checked = true;
    $("ai-context").onchange();
  }
  return { $, state, ctx, requests, current };
}

test("composer sends explicitly attached IDs once and the next question omits them", async () => {
  const { $, ctx, requests, current } = composer();
  current();
  assert.equal($("ai-attachments").children[0].textContent, "A ×");
  await ctx.askQuestion("First");
  assert.deepEqual(requests[0].input.contextTabIds, ["a"]);
  assert.equal(requests[0].input.includePage, false);
  assert.equal($("ai-attachments").hidden, true);
  await ctx.askQuestion("Second");
  assert.deepEqual(requests[1].input.contextTabIds, []);
});

test("composer drops attachments after navigation and blocks private-window questions", async () => {
  const { $, ctx, state, requests, current } = composer();
  current();
  state.tabs[0].url = "https://example.test/changed";
  await ctx.askQuestion("After navigating");
  assert.deepEqual(requests[0].input.contextTabIds, []);
  assert.equal($("ai-attachments").hidden, true);
  state.privateMode = true;
  await ctx.askQuestion("Do not send");
  assert.equal(requests.length, 1);
});

test("comparison prefills but cannot send without an explicit submission; address bar sends no context", async () => {
  const { $, ctx, requests, current } = composer();
  current();
  vm.runInContext('window.loomContextTabs = ["b"]; aiAttachmentUrls.set("b", state.tabs[1].url); updateAIContext();', ctx);
  $("compare-tabs").onclick();
  assert.match($("ai-question").value, /Compare these pages/);
  assert.equal(requests.length, 0);
  await ctx.askQuestion("Address bar question", false);
  assert.deepEqual(requests[0].input.contextTabIds, []);
  await ctx.askQuestion($("ai-question").value || "Compare these pages");
  assert.deepEqual(requests[1].input.contextTabIds, ["b", "a"]);
});
