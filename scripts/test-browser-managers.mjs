import assert from "node:assert/strict";
import { createBookmarkStore } from "../electron/services/bookmarks.mjs";
import {
  SITE_PERMISSION_TYPES,
  listPermissionGrants,
  normalizePermissionOrigin,
  revokePermissionGrant,
} from "../electron/services/site-permissions.mjs";

function normalizeStoredUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > 8192) return "";
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
}

// Exercise the exact bookmark operations used by the encrypted app store.
const data = { bookmarks: [] };
let writes = 0;
const bookmarks = createBookmarkStore({
  getData: () => data,
  persist: () => { writes += 1; },
  normalizeUrl: normalizeStoredUrl,
});

assert.deepEqual(bookmarks.list(), []);
const first = bookmarks.add({ url: "https://example.com", title: "Example" });
assert.match(first.id, /^[0-9a-f-]{36}$/i);
assert.equal(first.url, "https://example.com/");
assert.equal(first.title, "Example");
assert.equal(bookmarks.list().length, 1);
assert.equal(bookmarks.find("https://example.com/")?.id, first.id);
assert.equal(bookmarks.find("not a URL"), null);

// Adding the same canonical URL updates its title without duplicating the item.
const updated = bookmarks.add({ url: "https://example.com/", title: "Updated title" });
assert.equal(updated.id, first.id);
assert.equal(bookmarks.list().length, 1);
assert.equal(bookmarks.find("https://example.com")?.title, "Updated title");

// URL validation rejects executable, file, credential-bearing and malformed URLs.
for (const url of ["javascript:alert(1)", "file:///etc/passwd", "data:text/plain,x", "https://user:pass@example.com", ""]) {
  assert.throws(() => bookmarks.add({ url }), /Only valid http\(s\)/);
}
assert.equal(bookmarks.remove("missing-id"), false);
assert.equal(bookmarks.remove(first.id), true);
assert.equal(bookmarks.remove(first.id), false);
assert.deepEqual(bookmarks.list(), []);
assert.ok(writes >= 3, "mutations should persist");

// Editing a bookmark address is represented by adding the new URL and removing
// the old record; both operations must preserve a single saved destination.
const beforeAddressEdit = bookmarks.add({ url: "https://old.example/", title: "Editable page" });
const afterAddressEdit = bookmarks.add({ url: "https://new.example/", title: "Editable page" });
assert.notEqual(afterAddressEdit.id, beforeAddressEdit.id);
assert.equal(bookmarks.remove(beforeAddressEdit.id), true);
assert.equal(bookmarks.find("https://old.example/"), null);
assert.equal(bookmarks.find("https://new.example/")?.id, afterAddressEdit.id);
assert.equal(bookmarks.add({ url: "https://new.example/", title: "x".repeat(350) }).title.length, 300);
bookmarks.remove(afterAddressEdit.id);

// Limits are clamped and additions keep the newest 5,000 entries.
for (let i = 0; i < 5005; i += 1) bookmarks.add({ url: `https://site-${i}.example/`, title: `Site ${i}` });
assert.equal(bookmarks.list(0).length, 5000);
assert.equal(bookmarks.list(9000).length, 5000);
assert.equal(bookmarks.list(3).length, 3);
assert.equal(bookmarks.list()[0].title, "Site 5004");
assert.equal(bookmarks.list().at(-1).title, "Site 5");

// Exercise the exact permission-origin and grant mutations used by IPC.
assert.deepEqual(SITE_PERMISSION_TYPES, ["media", "geolocation", "notifications"]);
assert.equal(normalizePermissionOrigin("https://example.com/path?q=1"), "https://example.com");
assert.equal(normalizePermissionOrigin("http://localhost:3000/path"), "http://localhost:3000");
assert.equal(normalizePermissionOrigin("http://127.0.0.1:8080"), "http://127.0.0.1:8080");
assert.throws(() => normalizePermissionOrigin("http://example.com"), /Invalid permission origin/);
assert.throws(() => normalizePermissionOrigin("file:///tmp/page"), /Invalid permission origin/);
assert.throws(() => normalizePermissionOrigin("https://user:pass@example.com"), /Invalid permission origin/);
assert.throws(() => normalizePermissionOrigin("not a URL"), /Invalid permission origin/);

const grants = new Map([
  ["https://z.example", new Set(["media", "notifications"])],
  ["https://a.example", new Set(["geolocation"])],
]);
assert.deepEqual(listPermissionGrants(grants), [
  { origin: "https://a.example", permission: "geolocation" },
  { origin: "https://z.example", permission: "media" },
  { origin: "https://z.example", permission: "notifications" },
]);
assert.equal(revokePermissionGrant(grants, "https://z.example/some-page", "media"), true);
assert.deepEqual([...grants.get("https://z.example")], ["notifications"]);
assert.equal(revokePermissionGrant(grants, "https://z.example", "notifications"), true);
assert.equal(grants.has("https://z.example"), false, "empty origin grant sets should be removed");
assert.equal(revokePermissionGrant(grants, "https://missing.example", "media"), false);
assert.throws(() => revokePermissionGrant(grants, "http://example.com", "media"), /Invalid permission origin/);
assert.throws(() => revokePermissionGrant(grants, "https://a.example", "camera"), /Unsupported site permission/);
assert.deepEqual(listPermissionGrants(null), []);

console.log("BOOKMARK AND WEBSITE PERMISSION REGRESSION TESTS OK");
