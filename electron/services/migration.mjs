import fs from "node:fs";
import path from "node:path";

const MAX_ENTRIES = 5000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const MAX_FILES = 16;

function decodeEntities(value) {
  return String(value ?? "")
    .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Math.min(0x10ffff, Number(n))))
    .replace(/&#x([\da-f]+);/gi, (_m, n) => String.fromCodePoint(Math.min(0x10ffff, parseInt(n, 16))));
}

function safeUrl(value) {
  try {
    const raw = String(value ?? "").trim();
    if (!raw || raw.length > 8192) return null;
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

function parseBookmarksHtml(source) {
  const bookmarks = [];
  const folders = [];
  let pendingFolder = "";
  const tokens = /<\/?dl\b[^>]*>|<h3\b[^>]*>[\s\S]*?<\/h3\s*>|<a\b[^>]*>[\s\S]*?<\/a\s*>/gi;
  let match;
  while ((match = tokens.exec(source)) && bookmarks.length < MAX_ENTRIES) {
    const token = match[0];
    if (/^<\/dl/i.test(token)) {
      if (folders.length) folders.pop();
      continue;
    }
    if (/^<dl/i.test(token)) {
      if (pendingFolder) folders.push(pendingFolder);
      pendingFolder = "";
      continue;
    }
    if (/^<h3/i.test(token)) {
      pendingFolder = decodeEntities(token.replace(/^<h3\b[^>]*>/i, "").replace(/<\/h3\s*>$/i, "").replace(/<[^>]*>/g, "").trim()).slice(0, 120);
      continue;
    }
    const attrs = token.match(/^<a\b([^>]*)>/i)?.[1] ?? "";
    const body = token.replace(/^<a\b[^>]*>/i, "").replace(/<\/a\s*>$/i, "");
    const href = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const url = safeUrl(decodeEntities(href?.[1] ?? href?.[2] ?? href?.[3]));
    if (!url) continue;
    const title = decodeEntities(body.replace(/<[^>]*>/g, "").trim()).slice(0, 300) || url;
    const added = attrs.match(/\badd_date\s*=\s*["']?(\d+)/i);
    bookmarks.push({ url, title, addedAt: added ? Number(added[1]) * 1000 : null, folder: folders.join(" / ").slice(0, 500) || undefined });
  }
  return bookmarks;
}
function flattenBookmarks(node, output, depth = 0, folders = []) {
  if (!node || output.length >= MAX_ENTRIES || depth > 40) return;
  if (Array.isArray(node)) {
    for (const item of node) flattenBookmarks(item, output, depth + 1, folders);
    return;
  }
  if (typeof node !== "object") return;
  const url = safeUrl(node.url ?? node.uri);
  if (url) {
    output.push({
      url,
      title: String(node.name ?? node.title ?? url).slice(0, 300),
      addedAt: normalizeTimestamp(node.dateAdded ?? node.date_added, true),
      folder: folders.join(" / ").slice(0, 500) || undefined,
    });
    return;
  }
  const name = String(node.name ?? node.title ?? "").trim().slice(0, 120);
  const nextFolders = Array.isArray(node.children) && name ? [...folders, name] : folders;
  for (const [key, value] of Object.entries(node)) {
    if (["children", "roots", "bookmark_bar", "other", "synced", "menu", "toolbar", "unfiled", "mobile"].includes(key)) {
      flattenBookmarks(value, output, depth + 1, nextFolders);
    }
  }
}

function flattenReadingList(node, output, depth = 0) {
  if (!node || output.length >= MAX_ENTRIES || depth > 40) return;
  if (Array.isArray(node)) {
    for (const item of node) flattenReadingList(item, output, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  const url = safeUrl(node.url ?? node.uri);
  if (url) {
    output.push({
      url,
      title: String(node.name ?? node.title ?? url).slice(0, 300),
      addedAt: normalizeTimestamp(node.creationTime ?? node.dateAdded ?? node.date_added ?? node.createdAt, true),
      readAt: normalizeTimestamp(node.lastUpdateTime ?? node.readAt ?? node.lastReadTime, true),
      isRead: Boolean(node.isRead ?? node.read ?? (node.readStatus === "read" || node.unread === false)),
    });
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    if (["children", "entries", "items", "reading_list", "readingList"].includes(key)) {
      flattenReadingList(value, output, depth + 1);
    }
  }
}
function normalizeTimestamp(value, chromium = false) {
  if (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim())) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  const raw = Number(value);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  if (chromium && raw > 1e14) return Math.round(raw / 1000 - 11_644_473_600_000);
  if (raw > 1e14) return Math.round(raw / 1000);
  if (raw > 1e12) return Math.round(raw);
  if (raw > 1e9) return Math.round(raw * 1000);
  return null;
}

function normalizeHistory(items, chromium = false) {
  if (!Array.isArray(items)) return [];
  const result = [];
  for (const item of items.slice(0, MAX_ENTRIES * 2)) {
    const url = safeUrl(typeof item === "string" ? item : item?.url ?? item?.uri);
    if (!url) continue;
    const rawTime = item && typeof item === "object"
      ? (item.ts ?? item.visitTime ?? item.lastVisitTime ?? item.time)
      : null;
    const ts = normalizeTimestamp(rawTime, chromium) ?? Date.now();
    result.push({ url, title: String(item?.title ?? item?.name ?? url).slice(0, 300), ts, visitCount: Math.max(1, Math.min(1_000_000, Number(item?.visitCount ?? item?.visit_count ?? item?.count) || 1)) });
    if (result.length >= MAX_ENTRIES) break;
  }
  return result;
}

function dedupe(bookmarks, history) {
  const historyMap = new Map();
  for (const item of history) {
    const previous = historyMap.get(item.url);
    if (!previous || Number(item.ts) > Number(previous.ts)) {
      historyMap.set(item.url, { ...item, visitCount: Math.max(Number(previous?.visitCount) || 1, Number(item.visitCount) || 1) });
    }
  }
  return {
    bookmarks: [...new Map(bookmarks.map((item) => [item.url, item])).values()].slice(0, MAX_ENTRIES),
    history: [...historyMap.values()].slice(0, MAX_ENTRIES),
  };
}

function normalizeBrowserPreferences(data) {
  const prefs = {};
  const provider = data?.default_search_provider_data?.template_url_data ?? data?.default_search_provider ?? {};
  const text = [provider.short_name, provider.name, provider.keyword, provider.url, provider.search_url].filter(Boolean).join(" ").toLowerCase();
  if (text.includes("google")) prefs.searchEngine = "google";
  else if (text.includes("duckduckgo")) prefs.searchEngine = "duckduckgo";
  else if (text.includes("brave")) prefs.searchEngine = "brave";
  else if (text.includes("bing")) prefs.searchEngine = "bing";
  const homepage = safeUrl(data?.homepage ?? data?.homepage_url);
  if (homepage) prefs.homepage = homepage;
  const startup = data?.session ?? data?.startup ?? {};
  const raw = Array.isArray(startup.startup_urls) ? startup.startup_urls : Array.isArray(data?.startup_urls) ? data.startup_urls : [];
  prefs.startupUrls = [...new Set(raw.map(safeUrl).filter(Boolean))].slice(0, 10);
  if (startup.restore_on_startup === 4 && !prefs.startupUrls.length && homepage) prefs.startupUrls = [homepage];
  return Object.fromEntries(Object.entries(prefs).filter(([k,v]) => k === "startupUrls" ? v.length > 0 : Boolean(v)));
}
function parseFirefoxPreferences(source) {
  const values = new Map();
  const re = /user_pref\("([^"]+)",\s*(.*?)\s*\);/g;
  for (const match of String(source ?? "").matchAll(re)) {
    try { values.set(match[1], JSON.parse(match[2])); } catch {}
  }
  const prefs = {};
  const engine = String(values.get("browser.search.defaultenginename") ?? "").toLowerCase();
  if (engine.includes("google")) prefs.searchEngine = "google";
  else if (engine.includes("duckduckgo")) prefs.searchEngine = "duckduckgo";
  else if (engine.includes("brave")) prefs.searchEngine = "brave";
  else if (engine.includes("bing")) prefs.searchEngine = "bing";
  const parts = String(values.get("browser.startup.homepage") ?? "").split("|").map(safeUrl).filter(Boolean);
  if (parts[0]) prefs.homepage = parts[0];
  if (Number(values.get("browser.startup.page")) === 1 && parts.length) prefs.startupUrls = parts.slice(0, 10);
  return prefs;
}

function parseJson(source, filename = "") {
  let data;
  try { data = JSON.parse(source); }
  catch { throw new Error("Unsupported file. Choose a browser Bookmarks JSON, history JSON, or HTML export."); }
  const bookmarks = [];
  const readingList = [];
  let history = [];
  if (Array.isArray(data)) {
    history = normalizeHistory(data, true);
  } else if (data && typeof data === "object") {
    history = normalizeHistory(data.history ?? data.visits ?? data.entries ?? [], true);
    const bookmarkRoot = data.bookmarks ?? data.roots ?? data;
    flattenBookmarks(bookmarkRoot, bookmarks);
    const readingRoot = data.readingList ?? data.reading_list ??
      bookmarkRoot?.reading_list ?? bookmarkRoot?.readingList ??
      bookmarkRoot?.roots?.reading_list ?? bookmarkRoot?.roots?.readingList;
    flattenReadingList(readingRoot, readingList);
  } else {
    throw new Error("The selected JSON file does not contain browser data.");
  }
  return { ...dedupe(bookmarks, history), readingList: [...new Map(readingList.map(item => [item.url, item])).values()].slice(0, MAX_ENTRIES), browserSettings: String(filename).toLowerCase() === "preferences" ? normalizeBrowserPreferences(data) : {} };
}
function tableExists(db, name) {
  return Boolean(db.prepare("SELECT 1 AS found FROM sqlite_master WHERE type='table' AND name=?").get(name));
}

function tableColumns(db, table) {
  return new Set(db.prepare(`PRAGMA table_info("${table}")`).all().map((row) => String(row.name)));
}

function allRows(db, sql) {
  const statement = db.prepare(sql);
  // Chromium stores timestamps as 64-bit microseconds. Read integers as BigInt
  // so node:sqlite does not throw when values exceed Number.MAX_SAFE_INTEGER.
  statement.setReadBigInts(true);
  return statement.all();
}

function parseSqliteDatabase(db, filename) {
  const bookmarks = [];
  const history = [];
  const isFirefox = tableExists(db, "moz_places");
  const isChromium = tableExists(db, "urls");

  if (isFirefox) {
    const places = tableColumns(db, "moz_places");
    const bookmarkTable = tableExists(db, "moz_bookmarks");
    if (bookmarkTable) {
      const rows = allRows(db, `
        SELECT p.url AS url, COALESCE(b.title, p.title, p.url) AS title, b.dateAdded AS addedAt
        FROM moz_bookmarks b
        JOIN moz_places p ON p.id = b.fk
        WHERE b.type = 1 AND p.url IS NOT NULL
        ORDER BY b.dateAdded DESC
        LIMIT ${MAX_ENTRIES}
      `);
      for (const row of rows) {
        const url = safeUrl(row.url);
        if (url) bookmarks.push({ url, title: String(row.title ?? url).slice(0, 300), addedAt: normalizeTimestamp(row.addedAt) });
      }
    }
    if (places.has("last_visit_date")) {
      const rows = allRows(db, `
        SELECT url, COALESCE(title, url) AS title, last_visit_date AS lastVisit, ${places.has("visit_count") ? "visit_count" : "1"} AS visitCount
        FROM moz_places
        WHERE last_visit_date > 0
        ORDER BY last_visit_date DESC
        LIMIT ${MAX_ENTRIES}
      `);
      for (const row of rows) {
        const url = safeUrl(row.url);
        if (url) history.push({ url, title: String(row.title ?? url).slice(0, 300), ts: normalizeTimestamp(row.lastVisit) ?? Date.now(), visitCount: Math.max(1, Number(row.visitCount) || 1) });
      }
    }
    return { ...dedupe(bookmarks, history), browser: "Firefox" };
  }

  if (isChromium) {
    const urlColumns = tableColumns(db, "urls");
    if (tableExists(db, "urls")) {
      const rows = allRows(db, `
        SELECT url, COALESCE(title, url) AS title, last_visit_time AS lastVisit, ${urlColumns.has("visit_count") ? "visit_count" : "1"} AS visitCount
        FROM urls
        WHERE last_visit_time > 0
        ORDER BY last_visit_time DESC
        LIMIT ${MAX_ENTRIES}
      `);
      for (const row of rows) {
        const url = safeUrl(row.url);
        if (url) history.push({ url, title: String(row.title ?? url).slice(0, 300), ts: normalizeTimestamp(row.lastVisit, true) ?? Date.now(), visitCount: Math.max(1, Number(row.visitCount) || 1) });
      }
    }
    return { ...dedupe(bookmarks, history), browser: "Chromium-based browser" };
  }

  throw new Error(`The selected database is not a supported Firefox or Chromium browser database: ${path.basename(filename)}.`);
}

export function parseBrowserImport(source, filename = "browser-export.json") {
  const text = String(source ?? "");
  if (Buffer.byteLength(text, "utf8") > MAX_FILE_BYTES) throw new Error("The selected file exceeds the 25 MB import limit.");
  const lower = String(filename).toLowerCase();
  let parsed;
  if (lower === "prefs.js") parsed = { bookmarks: [], history: [], readingList: [], browserSettings: parseFirefoxPreferences(text) };
  else if (lower === "preferences") {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error("The browser Preferences file is not valid JSON."); }
    parsed = { bookmarks: [], history: [], readingList: [], browserSettings: normalizeBrowserPreferences(data) };
  } else if (lower.endsWith(".html") || lower.endsWith(".htm") || /<!doctype netscape-bookmark-file|<title>bookmarks/i.test(text.slice(0, 4096))) parsed = { ...dedupe(parseBookmarksHtml(text), []), readingList: [], browserSettings: {} };
  else parsed = parseJson(text, lower);
  if (!parsed.bookmarks.length && !parsed.history.length && !(parsed.readingList?.length) && !Object.keys(parsed.browserSettings ?? {}).length) throw new Error("No supported browser data or preferences were found in this file.");
  return parsed;
}

export async function parseBrowserImportFile(filePath) {
  const stat = await fs.promises.stat(filePath);
  if (!stat.isFile() || stat.size > MAX_FILE_BYTES) throw new Error("Choose a regular browser data file no larger than 25 MB.");
  const handle = await fs.promises.open(filePath, "r");
  const header = Buffer.alloc(16);
  try { await handle.read(header, 0, 16, 0); } finally { await handle.close(); }
  if (header.toString("utf8", 0, 15) === "SQLite format 3") {
    let DatabaseSync;
    try { ({ DatabaseSync } = await import("node:sqlite")); }
    catch { throw new Error("This Ordinal build cannot read SQLite browser databases. Export bookmarks as HTML instead."); }
    const db = new DatabaseSync(filePath, { readOnly: true });
    try { return parseSqliteDatabase(db, filePath); }
    finally { db.close(); }
  }
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of fs.createReadStream(filePath)) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_FILE_BYTES) throw new Error("The selected file exceeded the 25 MB import limit while being read.");
    chunks.push(chunk);
  }
  return parseBrowserImport(Buffer.concat(chunks, totalBytes).toString("utf8"), path.basename(filePath));
}

export async function parseBrowserImportFiles(filePaths) {
  if (!Array.isArray(filePaths) || filePaths.length < 1 || filePaths.length > MAX_FILES) {
    throw new Error(`Choose between 1 and ${MAX_FILES} browser data files.`);
  }
  let totalBytes = 0;
  for (const filePath of filePaths) {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) throw new Error("Every selected item must be a regular file.");
    if (stat.size > MAX_FILE_BYTES) throw new Error("Each browser data file must be no larger than 25 MB.");
    totalBytes += stat.size;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error("The combined browser data exceeds the 50 MB import limit.");
  }

  // Parse sequentially to avoid multiplying peak memory by the number of files.
  const bookmarks = new Map();
  const history = new Map();
  const readingList = new Map();
  let browserSettings = {};
  const sources = [];
  for (const filePath of filePaths) {
    const parsed = await parseBrowserImportFile(filePath);
    for (const item of parsed.bookmarks) {
      if (!bookmarks.has(item.url) && bookmarks.size < MAX_ENTRIES) bookmarks.set(item.url, item);
    }
    for (const item of parsed.history) {
      const previous = history.get(item.url);
      history.set(item.url, {
        ...(previous && Number(previous.ts) > Number(item.ts) ? previous : item),
        visitCount: Math.max(Number(previous?.visitCount) || 1, Number(item.visitCount) || 1),
      });
    }
    for (const item of parsed.readingList ?? []) {
      if (!readingList.has(item.url) && readingList.size < MAX_ENTRIES) readingList.set(item.url, item);
    }
    browserSettings = { ...browserSettings, ...(parsed.browserSettings ?? {}) };
    if (parsed.browser) sources.push(parsed.browser);
  }
  const merged = { bookmarks: [...bookmarks.values()], history: [...history.values()] };
  if (!merged.bookmarks.length && !merged.history.length && !readingList.size && !Object.keys(browserSettings).length) {
    throw new Error("No supported browser data was found in the selected files.");
  }
  return { ...merged, readingList: [...readingList.values()], browserSettings, sources };
}
export const IMPORT_LIMITS = Object.freeze({
  maxEntries: MAX_ENTRIES,
  maxFileBytes: MAX_FILE_BYTES,
  maxTotalBytes: MAX_TOTAL_BYTES,
  maxFiles: MAX_FILES,
  maxReadingListEntries: MAX_ENTRIES,
});
