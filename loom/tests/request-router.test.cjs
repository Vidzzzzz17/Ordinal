const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { routeTabRequests } = require("../desktop/request-router.cjs");

test("a second window does not replace the shared session's request handling", () => {
  let listener, registrations = 0;
  const session = { webRequest: { onBeforeRequest: f => { listener = f; registrations++; } } };
  const a = Object.assign(new EventEmitter(), { id: 1 });
  const b = Object.assign(new EventEmitter(), { id: 2 });
  const seen = [];
  routeTabRequests(session, a, { onPage: u => seen.push(u), shouldBlock: () => true });
  routeTabRequests(session, b, { onPage: () => {}, shouldBlock: () => false });
  assert.equal(registrations, 1);
  const request = (id, resourceType = "script") => {
    let result;
    listener({ webContentsId: id, resourceType, url: "https://example.test/" }, x => { result = x; });
    return result;
  };
  assert.deepEqual(request(1, "mainFrame"), {});
  assert.deepEqual(seen, ["https://example.test/"]);
  assert.deepEqual(request(1), { cancel: true });
  assert.deepEqual(request(2), { cancel: false });
  assert.deepEqual(request(3), {});
  a.emit("destroyed");
  assert.deepEqual(request(1), {});
  assert.deepEqual(request(2), { cancel: false });
});
