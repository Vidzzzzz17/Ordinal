const fs = require("node:fs");
const { webURL } = require("../shared/navigation.cjs");
const MAX_TABS = 50;

function snapshot(tabs, active, panes) {
  const pages = tabs.filter(t => typeof t.url === "string" && t.url.length <= 4096 && webURL(t.url));
  // Keep the focused page and its partner even when the window exceeds the cap.
  const priority = new Set([active, ...panes]);
  const keep = pages.filter(t => priority.has(t.id));
  for (const tab of pages) {
    if (keep.length >= MAX_TABS) break;
    if (!priority.has(tab.id)) keep.push(tab);
  }
  const selected = pages.filter(t => keep.includes(t));
  const index = id => selected.findIndex(t => t.id === id);
  const pair = panes.map(index);
  return {
    tabs: selected.map(t => ({
      url: webURL(t.url), title: String(t.title || "").slice(0, 180),
      group: !t.pinned && typeof t.group==="string" ? t.group.slice(0,40) : "",
      alias: typeof t.alias==="string" ? t.alias.slice(0,80) : "",
      pinned: t.pinned === true, muted: t.muted === true,
    })),
    active: Math.max(index(active), 0),
    panes: pair.length === 2 && pair.includes(index(active)) && pair.every(i => i >= 0) ? pair : [],
  };
}

function validateSaved(value) {
  if (!Array.isArray(value?.tabs) || value.tabs.length > MAX_TABS) return null;
  if (value.tabs.some(t => !t || typeof t.url !== "string" || !webURL(t.url) || t.url.length > 4096)) return null;
  const tabs = value.tabs.map((t, id) => ({ ...t, id }));
  const active = tabs[value.active] && Number.isInteger(value.active) ? value.active : 0;
  const pair = Array.isArray(value.panes) && new Set(value.panes).size === 2 ? value.panes : [];
  return snapshot(tabs, active, pair);
}

class Recovery {
  constructor(file, vault) {
    this.file = file;
    this.vault = vault;
    this.enabled = false;
    this.previous = null;
    this.error = "";
    this.current = null;
    this.last = "";
    if (!fs.existsSync(file)) return;
    try {
      if (fs.statSync(file).size > 2_000_000) throw Error();
      const data = JSON.parse(vault.decryptString(fs.readFileSync(file)));
      const saved = validateSaved(data);
      if (!saved) throw Error();
      this.enabled = true;
      if (saved.tabs.length) this.previous = saved;
    } catch {
      this.error = "Couldn’t open your saved session. Turn recovery off to remove it.";
    }
  }

  status() {
    return { enabled: this.enabled, count: this.previous?.tabs.length || 0, error: this.error };
  }

  enable(tabs, active, panes) {
    if (this.error || !this.vault.isEncryptionAvailable()) return false;
    this.enabled = true;
    this.capture(tabs, active, panes);
    this.flush();
    return !this.error;
  }

  capture(tabs, active, panes) {
    if (!this.enabled) return;
    const data = snapshot(tabs, active, panes);
    // Opening the empty start page must not overwrite the last window.
    if (!data.tabs.length && this.previous && !this.current) return;
    this.current = data;
    if (!this.timer) this.timer = setTimeout(() => this.flush(), 650);
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.enabled || !this.current) return;
    const text = JSON.stringify(this.current);
    if (text === this.last) return;
    const tmp = this.file + ".tmp";
    try {
      if (!this.vault.isEncryptionAvailable()) throw Error();
      fs.writeFileSync(tmp, this.vault.encryptString(text), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
      this.last = text;
      this.error = "";
    } catch {
      this.error = "Couldn’t save this session. Check your device storage.";
      try { fs.rmSync(tmp, { force: true }); } catch {}
    }
  }

  disable() {
    clearTimeout(this.timer);
    this.timer = null;
    this.enabled = false;
    this.current = this.previous = null;
    this.last = "";
    try {
      for (const file of [this.file, this.file + ".tmp"]) fs.rmSync(file, { force: true });
      this.error = "";
    } catch { this.error = "Couldn’t delete the saved session. Try again."; }
  }
}

module.exports = { Recovery, snapshot, validateSaved };
