import { app } from "electron";
import path from "node:path";
import { decryptString, encryptString, readEncryptedJson, secureStorageStatus, writeEncryptedJson } from "./secure-json.mjs";

const file = () => path.join(app.getPath("userData"), "settings.json");
let cache = null;

const KEY_FIELDS = { gateway: "gatewayKeyEnc", openrouter: "openrouterKeyEnc" };
const PROVIDERS = new Set(["ollama", "openrouter", "gateway"]);
const THEMES = new Set(["light", "dark", "system"]);
const SEARCH_ENGINES = new Set(["duckduckgo", "google", "brave", "bing"]);
const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

export function normalizeOllamaUrl(value = DEFAULT_OLLAMA_URL) {
  let url;
  try { url = new URL(String(value).trim()); }
  catch { throw new Error("Enter a valid Ollama URL."); }
  const host = url.hostname.toLowerCase();
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  if (url.username || url.password || (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))) {
    throw new Error("Ollama must use HTTPS, or HTTP on this device's loopback address.");
  }
  return url.href.replace(/\/+$/, "");
}

export function readSettings() {
  if (cache) return cache;
  cache = readEncryptedJson(file(), {});
  cache.skills ??= [];
  return cache;
}

function persist() {
  writeEncryptedJson(file(), cache);
}

function decrypt(field) {
  const s = readSettings();
  if (!s[field]) return "";
  try {
    return decryptString(s[field]);
  } catch {
    return "";
  }
}

export function getProviderKey(provider) {
  const field = KEY_FIELDS[provider];
  return field ? decrypt(field) : "";
}

export function setKey(provider, key) {
  const field = KEY_FIELDS[provider];
  if (!field) throw new Error("This provider does not use an API key.");
  const s = readSettings();
  const trimmed = String(key ?? "").trim();
  if (!trimmed) return clearKey(provider);
  if (!secureStorageStatus().protected)
    throw new Error("Configure a secure OS credential store before saving hosted AI keys.");
  s[field] = encryptString(trimmed);
  persist();
  return publicSettings();
}

export function clearKey(provider) {
  const field = KEY_FIELDS[provider];
  if (!field) throw new Error("This provider does not use an API key.");
  const s = readSettings();
  delete s[field];
  persist();
  return publicSettings();
}

function cleanAllowlist(values) {
  if (!Array.isArray(values)) return [];
  const hosts = new Set();
  for (const value of values.slice(0, 500)) {
    const raw = String(value ?? "").trim().toLowerCase();
    if (!raw || raw.length > 253 || /[\s/@?#]/.test(raw)) continue;
    try {
      const parsed = new URL(`https://${raw}`);
      if (parsed.hostname === raw && parsed.pathname === "/" && !parsed.port && !parsed.username && !parsed.password) {
        hosts.add(parsed.hostname);
      }
    } catch {
      // Ignore invalid or non-host values.
    }
  }
  return [...hosts].sort();
}

function cleanSkill(skill) {
  const name = String(skill?.name ?? "").trim().slice(0, 60);
  const instruction = String(skill?.instruction ?? "").trim().slice(0, 600);
  if (!name || !instruction) return null;
  const id = String(skill?.id ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 40) || `skill-${Date.now()}`;
  return { id, name, instruction };
}

export function setPreference(patch = {}) {
  const s = readSettings();
  if (typeof patch.provider === "string" && PROVIDERS.has(patch.provider)) s.provider = patch.provider;
  if (typeof patch.model === "string") s.model = patch.model.trim();
  if (THEMES.has(patch.theme)) s.theme = patch.theme;
  if (SEARCH_ENGINES.has(patch.searchEngine)) s.searchEngine = patch.searchEngine;
  if (typeof patch.homepage === "string") {
    const value = patch.homepage.trim();
    if (!value) s.homepage = "";
    else {
      let url;
      try { url = new URL(value); } catch { throw new Error("Enter a valid homepage URL."); }
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Homepage must be an HTTP or HTTPS URL without credentials.");
      s.homepage = url.href;
    }
  }
  if (Array.isArray(patch.startupUrls)) {
    s.startupUrls = [...new Set(patch.startupUrls.map((value) => {
      let url;
      try { url = new URL(String(value)); } catch { return null; }
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    }).filter(Boolean))].slice(0, 10);
  }
  if (typeof patch.ollamaUrl === "string" && patch.ollamaUrl.trim())
    s.ollamaUrl = normalizeOllamaUrl(patch.ollamaUrl);
  if (typeof patch.sidebarOpen === "boolean") s.sidebarOpen = patch.sidebarOpen;
  if (Number.isFinite(patch.sidebarWidth))
    s.sidebarWidth = Math.min(520, Math.max(310, Math.round(patch.sidebarWidth)));
  if (typeof patch.bubbleEnabled === "boolean") s.bubbleEnabled = patch.bubbleEnabled;
  if (typeof patch.adBlockingEnabled === "boolean") s.adBlockingEnabled = patch.adBlockingEnabled;
  if (Array.isArray(patch.adBlockingAllowlist)) s.adBlockingAllowlist = cleanAllowlist(patch.adBlockingAllowlist);
  if (Array.isArray(patch.skills)) s.skills = patch.skills.map(cleanSkill).filter(Boolean).slice(0, 30);
  if (typeof patch.onboarded === "boolean") s.onboarded = patch.onboarded;
  persist();
  return publicSettings();
}

export function getInstalledExtensions() {
  const records = readSettings().extensions;
  if (!Array.isArray(records)) return [];
  return records.filter((item) =>
    item && typeof item.id === "string" && typeof item.name === "string" &&
    typeof item.version === "string" && typeof item.path === "string"
  ).slice(0, 30);
}

export function setInstalledExtensions(records) {
  const safe = Array.isArray(records) ? records.slice(0, 30).map((item) => ({
    id: String(item?.id ?? "").slice(0, 160),
    name: String(item?.name ?? "Extension").slice(0, 120),
    version: String(item?.version ?? "").slice(0, 40),
    path: path.resolve(String(item?.path ?? "")),
  })).filter((item) => item.id && item.path) : [];
  readSettings().extensions = safe;
  persist();
  return getInstalledExtensions();
}

export function publicSettings() {
  const s = readSettings();
  const provider = PROVIDERS.has(s.provider) ? s.provider : "ollama";
  return {
    provider,
    model: typeof s.model === "string" ? s.model : "",
    theme: THEMES.has(s.theme) ? s.theme : "system",
    searchEngine: SEARCH_ENGINES.has(s.searchEngine) ? s.searchEngine : "duckduckgo",
    homepage: typeof s.homepage === "string" ? s.homepage : "",
    startupUrls: Array.isArray(s.startupUrls) ? s.startupUrls.filter((value) => typeof value === "string").slice(0, 10) : [],
    ollamaUrl: (() => {
      try { return normalizeOllamaUrl(s.ollamaUrl || DEFAULT_OLLAMA_URL); }
      catch { return DEFAULT_OLLAMA_URL; }
    })(),
    sidebarOpen: s.sidebarOpen !== false,
    sidebarWidth: Number.isFinite(s.sidebarWidth) ? s.sidebarWidth : 360,
    bubbleEnabled: s.bubbleEnabled !== false,
    adBlockingEnabled: s.adBlockingEnabled !== false,
    adBlockingAllowlist: cleanAllowlist(s.adBlockingAllowlist),
    skills: Array.isArray(s.skills) ? s.skills : [],
    onboarded: Boolean(s.onboarded),
    openrouterKeySet: Boolean(s.openrouterKeyEnc),
    gatewayKeySet: Boolean(s.gatewayKeyEnc),
    version: app.getVersion(),
    ...{ secureStorageBackend: secureStorageStatus().backend, secureStorageProtected: secureStorageStatus().protected },
  };
}
