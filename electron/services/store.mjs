import { app } from "electron";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { readEncryptedJson, writeEncryptedJson } from "./secure-json.mjs";

const file = () => path.join(app.getPath("userData"), "loom-data.json");
let cache = null;

function load() {
  if (cache) return cache;
  cache = readEncryptedJson(file(), {});
  cache.history ??= [];
  cache.bookmarks ??= [];
  cache.threads ??= [];
  cache.memory ??= [];
  cache.projects ??= [];
  cache.usage ??= [];
  cache.memory = cache.memory.map((note, index) => ({
    ...note,
    id: note.id || `m-${Number(note.ts) || Date.now()}-${index}`,
  }));
  return cache;
}

function persist() {
  writeEncryptedJson(file(), cache);
}

function safeStoredUrl(value) {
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

export function addVisit({ url, title }) {
  const cleanUrl = safeStoredUrl(url);
  if (!cleanUrl) return;
  const data = load();
  const cleanTitle = String(title ?? "").trim().slice(0, 300) || cleanUrl;
  const last = data.history[0];
  if (last && last.url === cleanUrl) {
    last.title = cleanTitle;
    last.ts = Date.now();
  } else {
    data.history.unshift({ url: cleanUrl, title: cleanTitle, ts: Date.now() });
  }
  data.history = data.history.slice(0, 400);
  persist();
}

export function listHistory(limit = 100) {
  return load().history.slice(0, Math.max(1, Number(limit) || 100));
}

export function clearHistory() {
  load().history = [];
  persist();
  return true;
}

export function listThreads() {
  return load().threads.map((thread) => ({
    id: thread.id,
    title: thread.title,
    updatedAt: thread.updatedAt,
    preview: String(thread.messages?.at(-1)?.content ?? "").slice(0, 140),
    projectId: thread.projectId || undefined,
  }));
}

export function saveThread(thread) {
  const id = String(thread?.id ?? "").trim();
  if (!id) throw new Error("A thread needs an id.");
  const data = load();
  const entry = {
    id,
    title: String(thread.title ?? "Untitled").slice(0, 120),
    messages: Array.isArray(thread.messages)
      ? thread.messages.slice(-80).map((message) => ({
          id: String(message.id ?? ""),
          role: message.role === "user" ? "user" : "assistant",
          content: String(message.content ?? "").slice(0, 40_000),
          skill: message.skill ? String(message.skill).slice(0, 60) : undefined,
          event: message.event ? true : undefined,
          action: message.action
            ? {
                id: String(message.action.id ?? ""),
                type: message.action.type === "read" ? "read" : "open",
                url: String(message.action.url ?? "").slice(0, 2000) || undefined,
                label: String(message.action.label ?? "").slice(0, 160),
                status: ["pending", "running", "done", "skipped", "error"].includes(message.action.status)
                  ? message.action.status
                  : "pending",
                detail: String(message.action.detail ?? "").slice(0, 500) || undefined,
              }
            : undefined,
          ts: Number(message.ts) || Date.now(),
        }))
      : [],
    projectId: thread.projectId ? String(thread.projectId).slice(0, 80) : undefined,
    autonomy: thread.autonomy === "auto" ? "auto" : "ask",
    createdAt: Number(thread.createdAt) || Date.now(),
    updatedAt: Number(thread.updatedAt) || Date.now(),
  };
  const index = data.threads.findIndex((item) => item.id === id);
  if (index >= 0) data.threads[index] = entry;
  else data.threads.unshift(entry);
  data.threads.sort((a, b) => b.updatedAt - a.updatedAt);
  data.threads = data.threads.slice(0, 40);
  persist();
  return true;
}

export function getThread(id) {
  return load().threads.find((thread) => thread.id === id) ?? null;
}

export function deleteThread(id) {
  const data = load();
  data.threads = data.threads.filter((thread) => thread.id !== String(id));
  persist();
  return true;
}

export function addMemory(note) {
  const text = String(note?.text ?? "").trim().slice(0, 600);
  if (!text) return false;
  const data = load();
  data.memory.unshift({
    id: randomUUID(),
    text,
    url: safeStoredUrl(note?.url).slice(0, 2000) || undefined,
    title: String(note?.title ?? "").slice(0, 300) || undefined,
    ts: Date.now(),
  });
  data.memory = data.memory.slice(0, 100);
  persist();
  return true;
}

export function listMemory() {
  return load().memory;
}

export function updateMemory(id, text) {
  const clean = String(text ?? "").trim().slice(0, 600);
  const data = load();
  const note = data.memory.find((entry) => entry.id === String(id));
  if (!note || !clean) return false;
  note.text = clean;
  persist();
  return true;
}

export function removeMemory(id) {
  const data = load();
  const next = data.memory.filter((entry) => entry.id !== String(id));
  if (next.length === data.memory.length) return false;
  data.memory = next;
  persist();
  return true;
}

export function clearMemory() {
  load().memory = [];
  persist();
  return true;
}

export function listProjects() {
  return load().projects;
}

export function saveProject(project) {
  const name = String(project?.name ?? "").trim().slice(0, 60);
  if (!name) throw new Error("A project needs a name.");
  const data = load();
  const id = String(project?.id ?? "").trim();
  const now = Date.now();
  const entry = {
    id: id || randomUUID(),
    name,
    instruction: String(project?.instruction ?? "").trim().slice(0, 2000),
    createdAt: now,
    updatedAt: now,
  };
  const index = data.projects.findIndex((item) => item.id === entry.id);
  if (index >= 0) {
    entry.createdAt = data.projects[index].createdAt;
    data.projects[index] = entry;
  } else {
    data.projects.unshift(entry);
  }
  data.projects.sort((a, b) => b.updatedAt - a.updatedAt);
  persist();
  return { project: entry, projects: data.projects };
}

export function deleteProject(id) {
  const data = load();
  data.projects = data.projects.filter((project) => project.id !== String(id));
  for (const thread of data.threads) {
    if (thread.projectId === String(id)) delete thread.projectId;
  }
  persist();
  return data.projects;
}

export function addUsage(entry) {
  const kind = entry?.kind === "action" ? "action" : "chat";
  const tokens = Math.max(0, Math.min(500_000, Math.round(Number(entry?.tokens) || 0)));
  const data = load();
  data.usage.unshift({ ts: Date.now(), kind, tokens: kind === "chat" ? tokens : 0 });
  data.usage = data.usage.slice(0, 2000);
  persist();
  return true;
}

export function listUsage(limit = 500) {
  return load().usage.slice(0, Math.max(1, Number(limit) || 500));
}

export function memoryContext() {
  const data = load();
  const pages = [];
  for (const visit of data.history) {
    if (pages.some((page) => page.url === visit.url)) continue;
    pages.push(visit);
    if (pages.length >= 12) break;
  }
  return {
    pages: pages.map((page) => ({ title: page.title, url: page.url })),
    notes: data.memory.slice(0, 12).map((note) => ({ text: note.text, title: note.title })),
    threads: data.threads.slice(0, 5).map((thread) => thread.title),
  };
}

export function importBrowserData({ bookmarks = [], history = [] } = {}) {
  const data = load();
  const bookmarkMap = new Map(data.bookmarks.map((item) => [item.url, item]));
  let importedBookmarks = 0;
  for (const item of bookmarks.slice(0, 5000)) {
    const url = safeStoredUrl(item?.url);
    if (!url || bookmarkMap.has(url)) continue;
    bookmarkMap.set(url, {
      id: randomUUID(),
      url,
      title: String(item?.title ?? url).slice(0, 300),
      addedAt: Number(item?.addedAt) || Date.now(),
      importedAt: Date.now(),
    });
    importedBookmarks += 1;
  }
  data.bookmarks = [...bookmarkMap.values()].slice(-5000);

  const historyMap = new Map(data.history.map((item) => [item.url, item]));
  let importedHistory = 0;
  for (const item of history.slice(0, 5000)) {
    const url = safeStoredUrl(item?.url);
    if (!url) continue;
    if (!historyMap.has(url)) importedHistory += 1;
    historyMap.set(url, {
      url,
      title: String(item?.title ?? url).slice(0, 300),
      ts: Number(item?.ts) || Date.now(),
    });
  }
  data.history = [...historyMap.values()].sort((a, b) => b.ts - a.ts).slice(0, 400);
  persist();
  return { importedBookmarks, importedHistory, totalBookmarks: data.bookmarks.length };
}

export function listBookmarks(limit = 5000) {
  return load().bookmarks.slice(0, Math.max(1, Math.min(5000, Number(limit) || 5000)));
}


export function addBookmark({ url, title }) {
  const cleanUrl = safeStoredUrl(url);
  if (!cleanUrl) throw new Error("Only valid http(s) pages can be bookmarked.");
  const data = load();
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
}

export function removeBookmark(id) {
  const data = load();
  const before = data.bookmarks.length;
  data.bookmarks = data.bookmarks.filter((item) => item.id !== String(id));
  if (data.bookmarks.length === before) return false;
  persist();
  return true;
}

export function findBookmark(url) {
  const cleanUrl = safeStoredUrl(url);
  if (!cleanUrl) return null;
  return load().bookmarks.find((item) => item.url === cleanUrl) ?? null;
}
