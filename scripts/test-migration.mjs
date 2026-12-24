import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseBrowserImport, parseBrowserImportFile, parseBrowserImportFiles, IMPORT_LIMITS } from "../electron/services/migration.mjs";
import { buildSystemPrompt } from "../electron/services/ai-prompt.mjs";
import { discoverInstalledBrowserProfiles } from "../electron/services/browser-discovery.mjs";

// AI prompts must never receive stored browsing memory unless a future explicit
// opt-in flow is implemented. Only request-attached page context is included.
const aiServiceSource = await fs.promises.readFile(
  new URL("../electron/services/ai.mjs", import.meta.url),
  "utf8",
);
assert.doesNotMatch(aiServiceSource, /memoryContext|memoryBlock/);
const defaultPrompt = buildSystemPrompt({ agent: false });
assert.ok(!defaultPrompt.includes("Recently visited pages:"));
assert.ok(!defaultPrompt.includes("Saved notes:"));
assert.ok(!defaultPrompt.includes("Recent conversations:"));
const explicitPagePrompt = buildSystemPrompt({
  agent: false,
  context: [{ title: "User attached page", url: "https://example.com/", text: "Explicitly attached content." }],
});
assert.ok(explicitPagePrompt.includes("Explicitly attached content."));
assert.ok(!explicitPagePrompt.includes("Recently visited pages:"));
assert.ok(IMPORT_LIMITS.maxFileBytes <= 25 * 1024 * 1024);
assert.ok(IMPORT_LIMITS.maxTotalBytes <= 50 * 1024 * 1024);

const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><A HREF="https://example.com" ADD_DATE="1700000000">Example &amp; Docs</A><DT><A HREF="javascript:alert(1)">Bad link</A></DL>`;
const htmlResult = parseBrowserImport(html, "bookmarks.htm");
assert.equal(htmlResult.bookmarks.length, 1);
assert.equal(htmlResult.bookmarks[0].title, "Example & Docs");
assert.equal(htmlResult.bookmarks[0].url, "https://example.com/");
const queryHtml = `<A HREF="https://example.com/?a=1&amp;b=2">Query</A>`;
assert.equal(parseBrowserImport(queryHtml, "query.html").bookmarks[0].url, "https://example.com/?a=1&b=2");
const nestedHtml = `<DL><DT><H3>Work</H3><DL><DT><A HREF="https://work.example">Project docs</A></DL></DL>`;
assert.equal(parseBrowserImport(nestedHtml, "nested.html").bookmarks[0].folder, "Work");

const chromiumEpoch = 11_644_473_600_000 + 1_700_000_000_000;
const jsonResult = parseBrowserImport(JSON.stringify({
  history: [{ url: "https://example.org", title: "History", lastVisitTime: chromiumEpoch * 1000, visit_count: 12 }],
  bookmarks: { roots: {
    bookmark_bar: { children: [{ type: "folder", name: "Engineering", children: [{ type: "url", name: "Saved", url: "https://saved.example", dateAdded: String(chromiumEpoch * 1000) }] }] },
    reading_list: { entries: [{ name: "Read this later", url: "https://reading.example", creationTime: String(chromiumEpoch * 1000), isRead: false }] }
  } },
}), "Bookmarks");
assert.equal(jsonResult.history.length, 1);
assert.equal(jsonResult.bookmarks.length, 1);
assert.equal(jsonResult.bookmarks[0].title, "Saved");
assert.equal(jsonResult.bookmarks[0].folder, "Engineering");
assert.equal(jsonResult.readingList.length, 1);
assert.equal(jsonResult.readingList[0].title, "Read this later");
assert.equal(jsonResult.readingList[0].isRead, false);
assert.equal(jsonResult.history[0].visitCount, 12);
const chromiumPreferences = parseBrowserImport(JSON.stringify({
  default_search_provider_data: { template_url_data: { short_name: "Google", url: "https://www.google.com/search?q={searchTerms}" } },
  homepage: "https://start.example/",
  session: { restore_on_startup: 4, startup_urls: ["https://one.example/", "https://two.example/"] },
}), "Preferences");
assert.equal(chromiumPreferences.bookmarks.length, 0, "Preferences must not be misread as bookmarks");
assert.equal(chromiumPreferences.browserSettings.searchEngine, "google");
const bingPreferences = parseBrowserImport(JSON.stringify({
  default_search_provider: { name: "Bing", search_url: "https://www.bing.com/search?q={searchTerms}" },
}), "Preferences");
assert.equal(bingPreferences.browserSettings.searchEngine, "bing");
assert.equal(chromiumPreferences.browserSettings.homepage, "https://start.example/");
assert.deepEqual(chromiumPreferences.browserSettings.startupUrls, ["https://one.example/", "https://two.example/"]);
const firefoxPreferences = parseBrowserImport([
  'user_pref("browser.search.defaultenginename", "DuckDuckGo");',
  'user_pref("browser.startup.homepage", "https://firefox-home.example|https://second.example");',
  'user_pref("browser.startup.page", 1);',
].join("\\n"), "prefs.js");
assert.equal(firefoxPreferences.browserSettings.searchEngine, "duckduckgo");
assert.equal(firefoxPreferences.browserSettings.homepage, "https://firefox-home.example/");
assert.deepEqual(firefoxPreferences.browserSettings.startupUrls, ["https://firefox-home.example/", "https://second.example/"]);
const unsupportedSearch = parseBrowserImport(JSON.stringify({
  default_search_provider_data: { template_url_data: { short_name: "Custom Search", url: "https://search.example/?q={searchTerms}" } },
  homepage: "https://fallback.example/",
}), "Preferences");
assert.equal(unsupportedSearch.browserSettings.searchEngine, undefined, "Unrecognized search providers must not overwrite Ordinal's engine");
const readingOnly = parseBrowserImport(JSON.stringify({ reading_list: [{ title: "Saved for later", url: "https://later.example", isRead: true }] }), "reading-list.json");
assert.equal(readingOnly.bookmarks.length, 0);
assert.equal(readingOnly.readingList.length, 1);
assert.equal(readingOnly.readingList[0].isRead, true);
assert.ok(Math.abs(jsonResult.bookmarks[0].addedAt - 1_700_000_000_000) < 5, "Chromium bookmark timestamps should normalize from string microseconds");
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

  const localAppData = path.join(directory, "LocalAppData");
  const roamingAppData = path.join(directory, "RoamingAppData");
  const chromeProfile = path.join(localAppData, "Google", "Chrome", "User Data", "Default");
  const edgeProfile = path.join(localAppData, "Microsoft", "Edge", "User Data", "Profile 1");
  const firefoxRoot = path.join(roamingAppData, "Mozilla", "Firefox");
  const firefoxProfile = path.join(firefoxRoot, "Profiles", "test.default-release");
  await fs.promises.mkdir(chromeProfile, { recursive: true });
  await fs.promises.mkdir(edgeProfile, { recursive: true });
  await fs.promises.mkdir(firefoxProfile, { recursive: true });
  await fs.promises.writeFile(path.join(chromeProfile, "Bookmarks"), JSON.stringify({ roots: { bookmark_bar: { children: [] } } }));
  await fs.promises.writeFile(path.join(chromeProfile, "History"), "not-a-real-db");
  await fs.promises.writeFile(path.join(chromeProfile, "Preferences"), JSON.stringify({ homepage: "https://chrome-home.example/" }));
  await fs.promises.writeFile(path.join(edgeProfile, "Bookmarks"), "{}");
  await fs.promises.writeFile(path.join(firefoxProfile, "places.sqlite"), "SQLite fixture");
  await fs.promises.writeFile(path.join(firefoxProfile, "prefs.js"), 'user_pref("browser.startup.homepage", "https://firefox-home.example");');
  await fs.promises.writeFile(path.join(firefoxRoot, "profiles.ini"), "[Profile0]\nName=Default\nIsRelative=1\nPath=Profiles/test.default-release\n");
  const discovered = await discoverInstalledBrowserProfiles("win32", directory, {
    LOCALAPPDATA: localAppData,
    APPDATA: roamingAppData,
  });
  assert.ok(discovered.some((profile) => profile.browser === "Chrome" && profile.profileName === "Default" && profile.files.some((file) => file.endsWith("Preferences"))));
  assert.ok(discovered.some((profile) => profile.browser === "Edge" && profile.profileName === "Profile 1"));
  assert.ok(discovered.some((profile) => profile.browser === "Firefox" && profile.files.some((file) => file.endsWith("places.sqlite")) && profile.files.some((file) => file.endsWith("prefs.js"))));

  const addChromiumFixture = async (root, profileName = "Default") => {
    const profile = path.join(root, profileName);
    await fs.promises.mkdir(profile, { recursive: true });
    await fs.promises.writeFile(path.join(profile, "Bookmarks"), "{}");
    await fs.promises.writeFile(path.join(profile, "History"), "SQLite fixture");
    await fs.promises.writeFile(path.join(profile, "Preferences"), JSON.stringify({ homepage: "https://fixture-home.example/" }));
  };
  const addFirefoxFixture = async (root, profileName = "test.default-release", relativePath = profileName) => {
    const profile = path.join(root, relativePath);
    await fs.promises.mkdir(profile, { recursive: true });
    await fs.promises.writeFile(path.join(profile, "places.sqlite"), "SQLite fixture");
    await fs.promises.writeFile(path.join(profile, "prefs.js"), 'user_pref("browser.search.defaultenginename", "Google");');
    await fs.promises.writeFile(path.join(root, "profiles.ini"), `[Profile0]\nName=${profileName}\nIsRelative=1\nPath=${relativePath}\n`);
  };

  // Windows: cover the remaining Chromium-family locations, including packaged Arc.
  await addChromiumFixture(path.join(localAppData, "BraveSoftware", "Brave-Browser", "User Data"));
  await addChromiumFixture(path.join(localAppData, "Vivaldi", "User Data"));
  const operaRoot = path.join(roamingAppData, "Opera Software", "Opera Stable");
  await fs.promises.mkdir(operaRoot, { recursive: true });
  await fs.promises.writeFile(path.join(operaRoot, "Bookmarks"), "{}");
  await fs.promises.writeFile(path.join(operaRoot, "History"), "SQLite fixture");
  await addChromiumFixture(path.join(localAppData, "Packages", "TheBrowserCompany.Arc_ttt1ap7aakyb4", "LocalCache", "Local", "Arc", "User Data"));
  const windowsProfiles = await discoverInstalledBrowserProfiles("win32", directory, {
    LOCALAPPDATA: localAppData,
    APPDATA: roamingAppData,
  });
  for (const browser of ["Chrome", "Edge", "Brave", "Arc", "Firefox", "Opera", "Vivaldi"]) {
    assert.ok(windowsProfiles.some((profile) => profile.browser === browser), `Windows discovery missed ${browser}`);
  }

  // macOS: exercise the standard Application Support locations.
  const macHome = path.join(directory, "mac-home");
  const macSupport = path.join(macHome, "Library", "Application Support");
  for (const [browser, root] of [
    ["Chrome", path.join(macSupport, "Google", "Chrome")],
    ["Edge", path.join(macSupport, "Microsoft Edge")],
    ["Brave", path.join(macSupport, "BraveSoftware", "Brave-Browser")],
    ["Arc", path.join(macSupport, "Arc", "User Data")],
    ["Vivaldi", path.join(macSupport, "Vivaldi")],
  ]) await addChromiumFixture(root);
  await addFirefoxFixture(path.join(macSupport, "Firefox"), "test.default-release", path.join("Profiles", "test.default-release"));
  const macOpera = path.join(macSupport, "com.operasoftware.Opera");
  await fs.promises.mkdir(macOpera, { recursive: true });
  await fs.promises.writeFile(path.join(macOpera, "Bookmarks"), "{}");
  const macProfiles = await discoverInstalledBrowserProfiles("darwin", macHome, {});
  for (const browser of ["Chrome", "Edge", "Brave", "Arc", "Firefox", "Opera", "Vivaldi"]) {
    assert.ok(macProfiles.some((profile) => profile.browser === browser), `macOS discovery missed ${browser}`);
  }

  // Linux: exercise XDG_CONFIG_HOME and the standard Firefox profile root.
  const linuxHome = path.join(directory, "linux-home");
  const linuxConfig = path.join(directory, "linux-config");
  for (const root of [
    path.join(linuxConfig, "google-chrome"),
    path.join(linuxConfig, "microsoft-edge"),
    path.join(linuxConfig, "BraveSoftware", "Brave-Browser"),
    path.join(linuxConfig, "Arc", "User Data"),
    path.join(linuxConfig, "vivaldi"),
  ]) await addChromiumFixture(root);
  await addFirefoxFixture(path.join(linuxHome, ".mozilla", "firefox"));
  const linuxOpera = path.join(linuxConfig, "opera");
  await fs.promises.mkdir(linuxOpera, { recursive: true });
  await fs.promises.writeFile(path.join(linuxOpera, "Bookmarks"), "{}");
  const linuxProfiles = await discoverInstalledBrowserProfiles("linux", linuxHome, { XDG_CONFIG_HOME: linuxConfig });
  for (const browser of ["Chrome", "Edge", "Brave", "Arc", "Firefox", "Opera", "Vivaldi"]) {
    assert.ok(linuxProfiles.some((profile) => profile.browser === browser), `Linux discovery missed ${browser}`);
  }
  const htmlPath = path.join(directory, "bookmarks.html");
  await fs.promises.writeFile(htmlPath, html);
  const combined = await parseBrowserImportFiles([chromePath, firefoxPath, htmlPath]);
  assert.equal(combined.history.length, 2);
  assert.equal(combined.bookmarks.length, 2);

  // Five Chromium/Firefox-family profiles can contribute nine files
  // (Bookmarks + History for four Chromium browsers, places.sqlite for Firefox).
  // This mirrors selecting Chrome, Edge, Brave, Arc and Firefox together.
  const fiveBrowserFiles = [
    chromePath, chromePath, // Chrome Bookmarks + History
    chromePath, chromePath, // Edge
    chromePath, chromePath, // Brave
    chromePath, chromePath, // Arc
    firefoxPath,            // Firefox places.sqlite
  ];
  const allFive = await parseBrowserImportFiles(fiveBrowserFiles);
  assert.equal(allFive.history.length, 2, "five-browser import should merge and deduplicate history");
  assert.equal(allFive.bookmarks.length, 1, "five-browser import should merge and deduplicate bookmarks");
  assert.equal(allFive.sources.length, 9);
  await assert.rejects(() => parseBrowserImportFiles([]), /between 1 and/);

  // Reject oversized individual files before reading/parsing them.
  const oversizedPath = path.join(directory, "oversized-import.json");
  await fs.promises.writeFile(oversizedPath, "");
  await fs.promises.truncate(oversizedPath, IMPORT_LIMITS.maxFileBytes + 1);
  await assert.rejects(() => parseBrowserImportFile(oversizedPath), /25 MB/);

  // Three individually valid 20 MB files must fail the 50 MB aggregate cap.
  const aggregatePaths = [];
  for (let i = 0; i < 3; i += 1) {
    const filePath = path.join(directory, `aggregate-${i}.json`);
    await fs.promises.writeFile(filePath, "");
    await fs.promises.truncate(filePath, 20 * 1024 * 1024);
    aggregatePaths.push(filePath);
  }
  await assert.rejects(() => parseBrowserImportFiles(aggregatePaths), /50 MB/);
} finally {
  await fs.promises.rm(directory, { recursive: true, force: true });
}

console.log("BROWSER MIGRATION TESTS OK");
