import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseBrowserImport, parseBrowserImportFile, parseBrowserImportFiles } from "../electron/services/migration.mjs";

const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><A HREF="https://example.com" ADD_DATE="1700000000">Example &amp; Docs</A><DT><A HREF="javascript:alert(1)">Bad link</A></DL>`;
const htmlResult = parseBrowserImport(html, "bookmarks.htm");
assert.equal(htmlResult.bookmarks.length, 1);
assert.equal(htmlResult.bookmarks[0].title, "Example & Docs");
assert.equal(htmlResult.bookmarks[0].url, "https://example.com/");
const queryHtml = `<A HREF="https://example.com/?a=1&amp;b=2">Query</A>`;
assert.equal(parseBrowserImport(queryHtml, "query.html").bookmarks[0].url, "https://example.com/?a=1&b=2");

const chromiumEpoch = 11_644_473_600_000 + 1_700_000_000_000;
const jsonResult = parseBrowserImport(JSON.stringify({
  history: [{ url: "https://example.org", title: "History", lastVisitTime: chromiumEpoch * 1000 }],
  bookmarks: { roots: { bookmark_bar: { children: [{ type: "url", name: "Saved", url: "https://saved.example", dateAdded: String(chromiumEpoch * 1000) }] } } },
}), "Bookmarks");
assert.equal(jsonResult.history.length, 1);
assert.equal(jsonResult.bookmarks.length, 1);
assert.equal(jsonResult.bookmarks[0].title, "Saved");
assert.throws(() => parseBrowserImport(JSON.stringify([{ url: "file:///etc/passwd" }]), "history.json"), /No supported/);
assert.throws(() => parseBrowserImport("{bad", "history.json"), /Unsupported/);
assert.throws(() => parseBrowserImport("{}", "empty.json"), /No supported/);

const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ordinal-migration-"));
try {
  const chromePath = path.join(directory, "History");
  const chrome = new DatabaseSync(chromePath);
  chrome.exec("CREATE TABLE urls (id INTEGER PRIMARY KEY, url TEXT, title TEXT, last_visit_time INTEGER)");
  chrome.prepare("INSERT INTO urls (url,title,last_visit_time) VALUES (?,?,?)").run("https://chrome.example/", "Chrome history", BigInt(chromiumEpoch * 1000));
  chrome.close();
  const chromiumResult = await parseBrowserImportFile(chromePath);
  assert.equal(chromiumResult.history.length, 1);
  assert.equal(chromiumResult.history[0].title, "Chrome history");
  assert.ok(Math.abs(chromiumResult.history[0].ts - 1_700_000_000_000) < 5);

  const firefoxPath = path.join(directory, "places.sqlite");
  const firefox = new DatabaseSync(firefoxPath);
  firefox.exec("CREATE TABLE moz_places (id INTEGER PRIMARY KEY, url TEXT, title TEXT, last_visit_date INTEGER)");
  firefox.exec("CREATE TABLE moz_bookmarks (id INTEGER PRIMARY KEY, fk INTEGER, type INTEGER, title TEXT, dateAdded INTEGER)");
  firefox.prepare("INSERT INTO moz_places (id,url,title,last_visit_date) VALUES (?,?,?,?)").run(1, "https://firefox.example/", "Firefox page", 1_700_000_000_000_000);
  firefox.prepare("INSERT INTO moz_bookmarks (id,fk,type,title,dateAdded) VALUES (?,?,?,?,?)").run(1, 1, 1, "Firefox bookmark", 1_700_000_000_000_000n);
  firefox.close();
  const firefoxResult = await parseBrowserImportFile(firefoxPath);
  assert.equal(firefoxResult.history.length, 1);
  assert.equal(firefoxResult.bookmarks.length, 1);
  assert.equal(firefoxResult.bookmarks[0].title, "Firefox bookmark");
  assert.ok(Math.abs(firefoxResult.history[0].ts - 1_700_000_000_000) < 5);

  const htmlPath = path.join(directory, "bookmarks.html");
  await fs.promises.writeFile(htmlPath, html);
  const combined = await parseBrowserImportFiles([chromePath, firefoxPath, htmlPath]);
  assert.equal(combined.history.length, 2);
  assert.equal(combined.bookmarks.length, 2);
  await assert.rejects(() => parseBrowserImportFiles([]), /between 1 and/);
} finally {
  await fs.promises.rm(directory, { recursive: true, force: true });
}

console.log("BROWSER MIGRATION TESTS OK");
