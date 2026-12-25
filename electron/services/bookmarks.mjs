import { randomUUID } from "node:crypto";

export function normalizeBookmarkUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > 8192) return "";
  try {
    const url = new URL(raw);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname || url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
}

export function createBookmarkStore({ getData, persist, normalizeUrl }) {
  if (typeof getData !== "function" || typeof persist !== "function" || typeof normalizeUrl !== "function") {
    throw new TypeError("Bookmark storage requires data, persistence, and URL normalization functions.");
  }

  return {
    list(limit = 5000) {
      const safeLimit = Math.max(1, Math.min(5000, Number(limit) || 5000));
      return getData().bookmarks.slice(0, safeLimit);
    },

    add({ url, title } = {}) {
      const cleanUrl = normalizeUrl(url);
      if (!cleanUrl) throw new Error("Only valid http(s) pages can be bookmarked.");
      const data = getData();
      const existing = data.bookmarks.find((item) => item.url === cleanUrl);
      if (existing) {
        existing.title = String(title ?? existing.title ?? cleanUrl).trim().slice(0, 300) || cleanUrl;
        persist();
        return existing;
      }
      const bookmark = {
        id: randomUUID(),
        url: cleanUrl,
        title: String(title ?? cleanUrl).trim().slice(0, 300) || cleanUrl,
        addedAt: Date.now(),
      };
      data.bookmarks.unshift(bookmark);
      data.bookmarks = data.bookmarks.slice(0, 5000);
      persist();
      return bookmark;
    },

    remove(id) {
      const data = getData();
      const before = data.bookmarks.length;
      data.bookmarks = data.bookmarks.filter((item) => item.id !== String(id));
      if (data.bookmarks.length === before) return false;
      persist();
      return true;
    },

    find(url) {
      const cleanUrl = normalizeUrl(url);
      if (!cleanUrl) return null;
      return getData().bookmarks.find((item) => item.url === cleanUrl) ?? null;
    },
  };
}
