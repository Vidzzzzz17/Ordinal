const MAX_ENTRIES = 5000;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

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
  const anchor = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  let match;
  while ((match = anchor.exec(source)) && bookmarks.length < MAX_ENTRIES) {
    const attrs = match[1];
    const href = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const url = safeUrl(decodeEntities(href?.[1] ?? href?.[2] ?? href?.[3]));
    if (!url) continue;
    const title = decodeEntities(match[2].replace(/<[^>]*>/g, "").trim()).slice(0, 300) || url;
    const added = attrs.match(/\badd_date\s*=\s*["']?(\d+)/i);
    bookmarks.push({ url, title, addedAt: added ? Number(added[1]) * 1000 : null });
  }
  return bookmarks;
}

function flattenBookmarks(node, output, depth = 0) {
  if (!node || output.length >= MAX_ENTRIES || depth > 40) return;
  if (Array.isArray(node)) {
    for (const item of node) flattenBookmarks(item, output, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  const url = safeUrl(node.url ?? node.uri);
  if (url) {
    output.push({ url, title: String(node.name ?? node.title ?? url).slice(0, 300), addedAt: Number(node.dateAdded) || null });
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    if (["children", "roots", "bookmark_bar", "other", "synced", "menu", "toolbar", "unfiled"].includes(key)) {
      flattenBookmarks(value, output, depth + 1);
    }
  }
}

function normalizeHistory(items) {
  if (!Array.isArray(items)) return [];
  const result = [];
  for (const item of items.slice(0, MAX_ENTRIES * 2)) {
    const url = safeUrl(typeof item === "string" ? item : item?.url ?? item?.uri);
    if (!url) continue;
    const rawTime = Number(item?.ts ?? item?.visitTime ?? item?.lastVisitTime ?? item?.time);
    const ts = Number.isFinite(rawTime) && rawTime > 0
      ? (rawTime > 1e12 ? rawTime : rawTime * 1000)
      : Date.now();
    result.push({ url, title: String(item?.title ?? item?.name ?? url).slice(0, 300), ts });
    if (result.length >= MAX_ENTRIES) break;
  }
  return result;
}

export function parseBrowserImport(source, filename = "browser-export.json") {
  const text = String(source ?? "");
  if (Buffer.byteLength(text, "utf8") > MAX_FILE_BYTES) throw new Error("The selected export is larger than 20 MB.");
  const lower = String(filename).toLowerCase();
  let bookmarks = [];
  let history = [];

  if (lower.endsWith(".html") || lower.endsWith(".htm") || /<!doctype netscape-bookmark-file|<title>bookmarks/i.test(text.slice(0, 4096))) {
    bookmarks = parseBookmarksHtml(text);
  } else {
    let data;
    try { data = JSON.parse(text); }
    catch { throw new Error("Unsupported export. Choose a browser bookmarks HTML file or a supported JSON export."); }
    if (Array.isArray(data)) {
      history = normalizeHistory(data);
    } else if (data && typeof data === "object") {
      history = normalizeHistory(data.history ?? data.visits ?? []);
      flattenBookmarks(data.bookmarks ?? data.roots ?? [], bookmarks);
    } else {
      throw new Error("The selected JSON file does not contain browser data.");
    }
  }

  const uniqueBookmarks = [...new Map(bookmarks.map((item) => [item.url, item])).values()].slice(0, MAX_ENTRIES);
  const uniqueHistory = [...new Map(history.map((item) => [item.url, item])).values()].slice(0, MAX_ENTRIES);
  if (!uniqueBookmarks.length && !uniqueHistory.length) {
    throw new Error("No supported bookmarks or history entries were found in this file.");
  }
  return { bookmarks: uniqueBookmarks, history: uniqueHistory };
}

export const IMPORT_LIMITS = Object.freeze({ maxEntries: MAX_ENTRIES, maxFileBytes: MAX_FILE_BYTES });
