import assert from "node:assert/strict";
import { parseBrowserImport } from "../electron/services/migration.mjs";

const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><A HREF="https://example.com" ADD_DATE="1700000000">Example &amp; Docs</A><DT><A HREF="javascript:alert(1)">Bad link</A></DL>`;
const htmlResult = parseBrowserImport(html, "bookmarks.htm");
assert.equal(htmlResult.bookmarks.length, 1);
assert.equal(htmlResult.bookmarks[0].title, "Example & Docs");
assert.equal(htmlResult.bookmarks[0].url, "https://example.com/");
const queryHtml = `<A HREF="https://example.com/?a=1&amp;b=2">Query</A>`;
assert.equal(parseBrowserImport(queryHtml, "query.html").bookmarks[0].url, "https://example.com/?a=1&b=2");

const jsonResult = parseBrowserImport(JSON.stringify({
  history: [{ url: "https://example.org", title: "History", lastVisitTime: 1700000000000 }],
  bookmarks: { roots: { bookmark_bar: { children: [{ type: "url", name: "Saved", url: "https://saved.example" }] } } },
}), "export.json");
assert.equal(jsonResult.history.length, 1);
assert.equal(jsonResult.bookmarks.length, 1);
assert.throws(() => parseBrowserImport(JSON.stringify([{ url: "file:///etc/passwd" }]), "history.json"), /No supported/);
assert.throws(() => parseBrowserImport("{bad", "history.json"), /Unsupported export/);
assert.throws(() => parseBrowserImport("{}", "empty.json"), /No supported/);
console.log("BROWSER MIGRATION TESTS OK");
