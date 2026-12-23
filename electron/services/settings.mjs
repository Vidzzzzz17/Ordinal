import { app, safeStorage } from "electron";
import fs from "node:fs";
import path from "node:path";

const file = () => path.join(app.getPath("userData"), "settings.json");
let cache = null;

const KEY_FIELDS = { gateway: "gatewayKeyEnc", openrouter: "openrouterKeyEnc" };
const PROVIDERS = new Set(["ollama", "openrouter", "gateway"]);
const THEMES = new Set(["light", "dark", "system"]);
const SEARCH_ENGINES = new Set(["duckduckgo", "google", "brave"]);
const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

export function readSettings() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(file(), "utf8"));
  } catch {
    cache = {};
  }
  cache.skills ??= [];
  return cache;
}

function persist() {
  const target = file();
  const temporary = `${target}.tmp-${process.pid}`;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    fs.writeFileSync(temporary, JSON.stringify(cache, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(temporary, target);
  } finally {
    try { fs.rmSync(temporary, { force: true }); } catch { /* best-effort temp cleanup */ }
  }
}

function decrypt(field) {
  const s = readSettings();
  if (!s[field]) return "";
  try {
    return safeStorage.decryptString(Buffer.from(s[field], "base64"));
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
  if (!safeStorage.isEncryptionAvailable())
    throw new Error("Credential encryption is unavailable on this machine.");
  s[field] = safeStorage.encryptString(trimmed).toString("base64");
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
  if (typeof patch.ollamaUrl === "string" && patch.ollamaUrl.trim())
    s.ollamaUrl = patch.ollamaUrl.trim().replace(/\/+$/, "");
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

export function publicSettings() {
  const s = readSettings();
  const provider = PROVIDERS.has(s.provider) ? s.provider : "ollama";
  return {
    provider,
    model: typeof s.model === "string" ? s.model : "",
    theme: THEMES.has(s.theme) ? s.theme : "system",
    searchEngine: SEARCH_ENGINES.has(s.searchEngine) ? s.searchEngine : "duckduckgo",
    ollamaUrl: typeof s.ollamaUrl === "string" && s.ollamaUrl ? s.ollamaUrl : DEFAULT_OLLAMA_URL,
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
  };
}
